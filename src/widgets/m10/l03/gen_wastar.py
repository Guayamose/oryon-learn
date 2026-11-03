"""Genera wastarData.ts, los datos de la figura «El precio de la prisa: A* ponderado» (lección m10-l03).

Protocolo (el mismo que describe la lección):
  1. 200 instancias del 15-puzzle obtenidas con paseos aleatorios desde la meta (semilla 2024), de longitud
     uniforme entre 40 y 70 movimientos y sin deshacer el movimiento anterior. Son más fáciles que las
     permutaciones aleatorias de Korf (coste óptimo medio 52.6): con ellas A* con Manhattan cabe en memoria.
  2. Coste óptimo C* de cada una con IDA* y la PDB aditiva 5-5-5 de la lección.
  3. A* ponderado, f = g + w·h con h = Manhattan, sin reabrir nodos cerrados (h es consistente) y desempates
     a favor de la g mayor, para cada w de WEIGHTS. Se guardan los nodos expandidos y el coste encontrado.

Uso: python gen_wastar.py   (unos minutos; escribe wastarData.ts junto a este fichero)
"""
import heapq
import random
import time
from pathlib import Path

import numpy as np

WEIGHTS = [1.0, 1.1, 1.2, 1.35, 1.5, 1.75, 2.0, 2.5, 3.0, 4.0, 5.0]
GROUPS = [(1, 2, 3, 5, 6), (4, 8, 12, 9, 13), (7, 10, 11, 14, 15)]
GOAL = tuple(range(16))  # hueco (0) en la esquina superior izquierda
NBRS = [[q for q, ok in ((p - 4, p >= 4), (p + 4, p < 12), (p - 1, p % 4 > 0), (p + 1, p % 4 < 3)) if ok] for p in range(16)]
MD = [[abs(p // 4 - t // 4) + abs(p % 4 - t % 4) for t in range(16)] for p in range(16)]


# ---------------------------------------------------------------- PDB aditiva (igual que en la lección)
def build_pdb(pattern):
    k = len(pattern)
    SH = 4 * k
    dist = np.full(16 << SH, -1, dtype=np.int8)
    start = sum(t << (4 * i) for i, t in enumerate(pattern))
    dist[start] = 0
    frontier = np.array([start], dtype=np.int64)
    L = 0
    while frontier.size:
        level, cur = [frontier], frontier
        while cur.size:
            b = cur >> SH
            occ = np.zeros((cur.size, 16), bool)
            rows = np.arange(cur.size)
            for i in range(k):
                occ[rows, (cur >> (4 * i)) & 15] = True
            nxt = []
            for d, ok in ((-4, b >= 4), (4, b < 12), (-1, (b & 3) > 0), (1, (b & 3) < 3)):
                m = ok.copy()
                m[m] = ~occ[rows[m], b[m] + d]
                new = cur[m] + (d << SH)
                new = new[dist[new] < 0]
                dist[new] = L
                nxt.append(new)
            cur = np.concatenate(nxt)
            level.append(cur)
        allL = np.concatenate(level)
        b = allL >> SH
        out = []
        for i in range(k):
            p = (allL >> (4 * i)) & 15
            for d in (-4, 4, -1, 1):
                m = p == b + d
                if d == -1:
                    m &= (b & 3) > 0
                if d == 1:
                    m &= (b & 3) < 3
                new = allL[m] + (d << SH) - (d << (4 * i))
                out.append(new[dist[new] < 0])
        f = np.unique(np.concatenate(out))
        dist[f] = L + 1
        frontier, L = f, L + 1
    d2 = dist.reshape(16, -1)
    return np.where(d2 < 0, 127, d2).min(axis=0)  # índice disperso: sum(p_i * 16^i)


PDB = [build_pdb(g) for g in GROUPS]
GROUP_OF, SLOT = [0] * 16, [0] * 16
for gi, g in enumerate(GROUPS):
    for s, t in enumerate(g):
        GROUP_OF[t], SLOT[t] = gi, s


def ida_pdb(board):
    board = list(board)
    pos = [0] * 16
    for p, t in enumerate(board):
        pos[t] = p
    key = [sum(pos[t] << (4 * s) for s, t in enumerate(g)) for g in GROUPS]
    hs = [int(PDB[i][key[i]]) for i in range(3)]

    def dfs(blank, g, bound, prev):
        h = hs[0] + hs[1] + hs[2]
        if g + h > bound:
            return g + h
        if h == 0:
            return -1
        best = 1 << 30
        for q in NBRS[blank]:
            if q == prev:
                continue
            t = board[q]
            gi, s = GROUP_OF[t], SLOT[t]
            board[blank], board[q] = t, 0
            old_k, old_h = key[gi], hs[gi]
            key[gi] += (blank - q) << (4 * s)
            hs[gi] = int(PDB[gi][key[gi]])
            r = dfs(q, g + 1, bound, blank)
            board[blank], board[q] = 0, t
            key[gi], hs[gi] = old_k, old_h
            if r == -1:
                return -1
            best = min(best, r)
        return best

    bound = sum(hs)
    while True:
        r = dfs(board.index(0), 0, bound, -1)
        if r == -1:
            return bound
        bound = r


def wastar(board, w):
    """A* ponderado sin reapertura. Devuelve (coste, nodos expandidos)."""
    s0 = bytes(board)
    h0 = sum(MD[p][t] for p, t in enumerate(board) if t)
    g = {s0: 0}
    closed = set()
    heap = [(w * h0, 0, 0, s0, h0)]
    cnt = 0
    expanded = 0
    while heap:
        f, ng, _, s, h = heapq.heappop(heap)
        if s in closed:
            continue
        gs = -ng
        if h == 0:
            return gs, expanded
        closed.add(s)
        expanded += 1
        blank = s.index(0)
        for q in NBRS[blank]:
            t = s[q]
            b = bytearray(s)
            b[blank], b[q] = t, 0
            c = bytes(b)
            if c in closed:
                continue
            gc = gs + 1
            if gc < g.get(c, 1 << 30):
                g[c] = gc
                hc = h - MD[q][t] + MD[blank][t]
                cnt += 1
                heapq.heappush(heap, (gc + w * hc, -gc, cnt, c, hc))
    raise RuntimeError("sin solución")


def walk(n, rng):
    b, blank, prev = list(GOAL), 0, -1
    for _ in range(n):
        q = rng.choice([q for q in NBRS[blank] if q != prev])
        b[blank], b[q] = b[q], 0
        prev, blank = blank, q
    return b


def main():
    rng = random.Random(2024)
    rows = []
    t0 = time.time()
    for i in range(200):
        board = walk(rng.randint(40, 70), rng)
        opt = ida_pdb(board)
        res = [wastar(board, w) for w in WEIGHTS]
        assert res[0][0] == opt, (board, res[0], opt)
        rows.append((board, opt, res))
        if i % 20 == 0:
            print(i, opt, res[0][1], round(time.time() - t0))
    lines = [
        "// Generado por gen_wastar.py (no editar a mano): 200 instancias del 15-puzzle por paseos aleatorios,",
        "// coste óptimo con IDA* + PDB 5-5-5 y A* ponderado con Manhattan, sin reapertura, para cada w.",
        f"export const WEIGHTS = {WEIGHTS};",
        "/** por instancia: [coste óptimo, [coste, expandidos] para cada w de WEIGHTS] */",
        "export const RUNS: [number, [number, number][]][] = [",
    ]
    for board, opt, res in rows:
        lines.append(f"  [{opt}, [{', '.join(f'[{c}, {n}]' for c, n in res)}]],")
    lines.append("];")
    Path(__file__).with_name("wastarData.ts").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("hecho", round(time.time() - t0), "s")


if __name__ == "__main__":
    main()
