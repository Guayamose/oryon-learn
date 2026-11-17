"""Ejecuta un comando sin limitar sus recursos.

Se conserva este punto de entrada para los comandos existentes:

    .venv\\Scripts\\python.exe scripts/qa/gpu_run.py [--who nombre] -- comando args...

Las opciones históricas --ram y --timeout se aceptan por compatibilidad, pero
ya no imponen límites. La salida y el código de salida son los del comando.
"""

import argparse
import os
import shutil
import subprocess
import sys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--who", help="nombre descriptivo del trabajo")
    ap.add_argument("--ram", type=float, help="opción antigua, se ignora")
    ap.add_argument("--timeout", type=float, help="opción antigua, se ignora")
    ap.add_argument("cmd", nargs=argparse.REMAINDER)
    args = ap.parse_args()
    cmd = args.cmd[1:] if args.cmd[:1] == ["--"] else args.cmd
    if not cmd:
        ap.error("falta el comando después de --")
    if args.ram is not None or args.timeout is not None:
        print("[gpu_run] --ram y --timeout son opciones antiguas y se ignoran", file=sys.stderr, flush=True)
    # En Windows, CreateProcess necesita resolver algunas rutas relativas.
    exe = shutil.which(cmd[0])
    if exe:
        cmd[0] = os.path.abspath(exe)
    return subprocess.run(cmd).returncode


if __name__ == "__main__":
    sys.exit(main())
