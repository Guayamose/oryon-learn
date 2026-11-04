"""Ejecuta un comando con el turno de la GPU y un límite de RAM.

    .venv\\Scripts\\python.exe scripts/qa/gpu_run.py [--who nombre] [--ram 5] [--timeout 45] -- comando args...

Solo un proceso a la vez tiene el turno (.reports/gpu.lock); los demás esperan a que se libere. Con el turno, si la
GPU está a 80 °C o más, espera a que se enfríe (como mucho 10 minutos) antes de empezar, para que los trabajos no
se encadenen con la GPU caliente. Si el comando (con todos sus procesos hijos) pasa de --ram GB, tarda más de
--timeout minutos o la RAM libre del equipo baja de 1,5 GB, se corta entero. Sale con el código del comando, o 137
si se cortó. Los avisos van a stderr; la salida del comando pasa tal cual.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

import psutil

ROOT = Path(__file__).resolve().parents[2]
LOCK = ROOT / ".reports" / "gpu.lock"
GB = 1024**3
MIN_FREE = 1.5 * GB
COOL_TEMP = 80  # °C: por encima, se espera antes de empezar
COOL_MAX_WAIT = 10 * 60  # s


def log(msg):
    print(f"[gpu_run] {msg}", file=sys.stderr, flush=True)


def acquire(who):
    LOCK.parent.mkdir(parents=True, exist_ok=True)
    waiting = False
    while True:
        try:
            fd = os.open(LOCK, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        except FileExistsError:
            try:
                age = time.time() - LOCK.stat().st_mtime
                holder = json.loads(LOCK.read_text(encoding="utf-8") or "null")
            except (OSError, ValueError):
                holder, age = None, 0
            alive = bool(holder) and psutil.pid_exists(holder.get("pid", -1))
            # un turno cuyo proceso ya no existe está abandonado (se da 30 s al que acaba de crearlo)
            if not alive and age > 30:
                LOCK.unlink(missing_ok=True)
                continue
            if not waiting:
                who_has = holder.get("who") if holder else "otro proceso"
                log(f"la GPU la está usando {who_has}: espero mi turno")
                waiting = True
            time.sleep(10)
            continue
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump({"who": who, "pid": os.getpid(), "since": time.strftime("%Y-%m-%d %H:%M:%S")}, f)
        return


def gpu_temp():
    try:
        out = subprocess.run(
            ["nvidia-smi", "--query-gpu=temperature.gpu", "--format=csv,noheader,nounits"],
            capture_output=True, text=True, timeout=10,
        ).stdout
        return int(out.split()[0])
    except (OSError, subprocess.SubprocessError, ValueError, IndexError):
        return None


def cool_down():
    t0, temp = time.time(), gpu_temp()
    if temp is None or temp < COOL_TEMP:
        return
    log(f"la GPU está a {temp} °C: espero a que baje de {COOL_TEMP} °C antes de empezar")
    while temp is not None and temp >= COOL_TEMP and time.time() - t0 < COOL_MAX_WAIT:
        time.sleep(15)
        temp = gpu_temp()
    if temp is not None and temp >= COOL_TEMP:
        log(f"sigue a {temp} °C tras {COOL_MAX_WAIT // 60} minutos: empiezo igualmente")
    else:
        log(f"GPU a {temp} °C tras {(time.time() - t0) / 60:.1f} min de espera")


def release():
    try:
        if json.loads(LOCK.read_text(encoding="utf-8")).get("pid") == os.getpid():
            LOCK.unlink()
    except (OSError, ValueError):
        pass


def tree(p):
    try:
        return [p, *p.children(recursive=True)]
    except psutil.Error:
        return [p]


def tree_rss(p):
    total = 0
    for q in tree(p):
        try:
            total += q.memory_info().rss
        except psutil.Error:
            pass
    return total


def kill_tree(p):
    for q in reversed(tree(p)):
        try:
            q.kill()
        except psutil.Error:
            pass


def main():
    sys.stderr.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--who", default=f"pid {os.getpid()}")
    ap.add_argument("--ram", type=float, default=5.0, help="GB como máximo para el comando y sus hijos")
    ap.add_argument("--timeout", type=float, default=45.0, help="minutos como máximo")
    ap.add_argument("cmd", nargs=argparse.REMAINDER)
    a = ap.parse_args()
    cmd = a.cmd[1:] if a.cmd[:1] == ["--"] else a.cmd
    if not cmd:
        ap.error("falta el comando después de --")
    # en Windows, CreateProcess no acepta rutas relativas con barras normales (.venv/Scripts/python.exe)
    exe = shutil.which(cmd[0])
    if exe:
        cmd[0] = os.path.abspath(exe)

    acquire(a.who)
    try:
        cool_down()
        t0 = time.time()
        proc = subprocess.Popen(cmd)
        p = psutil.Process(proc.pid)
        peak, reason = 0, None
        while proc.poll() is None:
            rss = tree_rss(p)
            peak = max(peak, rss)
            if rss > a.ram * GB:
                reason = f"pasó de {a.ram:g} GB de RAM"
            elif psutil.virtual_memory().available < MIN_FREE:
                reason = "al equipo le quedaba menos de 1,5 GB de RAM libre"
            elif time.time() - t0 > a.timeout * 60:
                reason = f"pasó de {a.timeout:g} minutos"
            if reason:
                kill_tree(p)
                proc.wait()
                break
            time.sleep(1)
        mins = (time.time() - t0) / 60
        if reason:
            log(f"cortado: {reason} (pico {peak / GB:.1f} GB, {mins:.1f} min)")
            return 137
        log(f"terminado (pico {peak / GB:.1f} GB, {mins:.1f} min)")
        return proc.returncode
    finally:
        release()


if __name__ == "__main__":
    sys.exit(main())
