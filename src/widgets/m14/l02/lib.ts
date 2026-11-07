/*
  Utilidades de los interactivos de m14-l02 (redes bayesianas).
  Un DAG se describe con `parents[i]`: los índices de los padres de i, que son siempre menores que i (los nodos
  vienen en orden topológico). Incluye la red Asia con sus tablas (bnlearn; Lauritzen y Spiegelhalter, 1988), el
  algoritmo de alcanzabilidad de la bola de Bayes con su traza, la información mutua condicional exacta por
  enumeración y el recuento de independencias de un grafo. Todo en JS ligero: solo alimenta las visualizaciones.
*/

/* ------------------------------------------------------------------ */
/* Grafos                                                              */
/* ------------------------------------------------------------------ */

export type Parents = number[][];

export const childrenOf = (parents: Parents): number[][] => {
  const ch: number[][] = parents.map(() => []);
  parents.forEach((ps, i) => ps.forEach((p) => ch[p].push(i)));
  return ch;
};

/** Z y todos sus ancestros. */
export function ancestorsOf(parents: Parents, Z: Iterable<number>): Set<number> {
  const A = new Set<number>();
  const stack = [...Z];
  while (stack.length) {
    const v = stack.pop()!;
    if (A.has(v)) continue;
    A.add(v);
    stack.push(...parents[v]);
  }
  return A;
}

export type Dir = 'up' | 'down';
export interface BallEvent {
  node: number;
  /** "up": la bola llega desde un hijo; "down": llega desde un padre; null en el nodo de partida */
  dir: Dir;
  from: number | null;
  /** nodos a los que se envía la bola desde este estado */
  next: number[];
  /** regla aplicada */
  rule: 'start' | 'chain-open' | 'blocked-up' | 'down-pass' | 'down-bounce' | 'down-pass-bounce' | 'down-blocked';
}

/**
 * Alcanzabilidad de la bola de Bayes (Koller y Friedman, algoritmo 3.1) con cola FIFO.
 * Devuelve la traza de estados (nodo, sentido) visitados por primera vez y el conjunto de nodos activamente
 * conectados con x (alcanzables y no observados).
 */
export function bayesBall(parents: Parents, x: number, Z: Set<number>) {
  const ch = childrenOf(parents);
  const A = ancestorsOf(parents, Z);
  const queue: { v: number; d: Dir; from: number | null }[] = [{ v: x, d: 'up', from: null }];
  const seen = new Set<string>();
  const events: BallEvent[] = [];
  const reach = new Set<number>();
  let head = 0;
  while (head < queue.length) {
    const { v, d, from } = queue[head++];
    const key = `${v}${d}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!Z.has(v)) reach.add(v);
    const next: number[] = [];
    let rule: BallEvent['rule'];
    if (d === 'up') {
      if (!Z.has(v)) {
        rule = from === null ? 'start' : 'chain-open';
        for (const p of parents[v]) {
          queue.push({ v: p, d: 'up', from: v });
          next.push(p);
        }
        for (const c of ch[v]) {
          queue.push({ v: c, d: 'down', from: v });
          next.push(c);
        }
      } else rule = 'blocked-up';
    } else {
      const pass = !Z.has(v);
      const bounce = A.has(v);
      if (pass) {
        for (const c of ch[v]) {
          queue.push({ v: c, d: 'down', from: v });
          next.push(c);
        }
      }
      if (bounce) {
        for (const p of parents[v]) {
          queue.push({ v: p, d: 'up', from: v });
          next.push(p);
        }
      }
      rule = pass && bounce ? 'down-pass-bounce' : pass ? 'down-pass' : bounce ? 'down-bounce' : 'down-blocked';
    }
    events.push({ node: v, dir: d, from, next, rule });
  }
  return { events, reach };
}

/** x e y están d-separados dado Z (disjuntos). */
export const dSeparated = (parents: Parents, x: number, y: number, Z: Set<number>) => !bayesBall(parents, x, Z).reach.has(y);

/** Parámetros libres de una red de variables binarias: suma de 2^{|pa|}. */
export const countParams = (parents: Parents) => parents.reduce((s, ps) => s + 2 ** ps.length, 0);

/**
 * Independencias implicadas por el grafo: ternas (x, y | Z) con x < y, Z subconjunto de los demás nodos, que están
 * d-separadas. Devuelve el conjunto como claves "x,y,máscara" y el total posible, C(n, 2) · 2^{n-2}.
 */
export function independenceSet(parents: Parents): { set: Set<string>; total: number } {
  const n = parents.length;
  const set = new Set<string>();
  let total = 0;
  for (let x = 0; x < n; x++) {
    for (let y = x + 1; y < n; y++) {
      const rest = [...Array(n).keys()].filter((v) => v !== x && v !== y);
      for (let m = 0; m < 1 << rest.length; m++) {
        const Z = new Set<number>();
        rest.forEach((v, k) => {
          if (m & (1 << k)) Z.add(v);
        });
        total++;
        if (dSeparated(parents, x, y, Z)) set.add(`${x},${y},${[...Z].sort((a, b) => a - b).join('.')}`);
      }
    }
  }
  return { set, total };
}

/* ------------------------------------------------------------------ */
/* La red Asia                                                         */
/* ------------------------------------------------------------------ */

export const ASIA = {
  names: ['asia', 'smoke', 'tub', 'lung', 'bronc', 'either', 'xray', 'dysp'],
  /** etiquetas cortas para los nodos */
  labels: ['Viaje', 'Fumar', 'TB', 'Cáncer', 'Bronq.', 'TB o C', 'Rayos X', 'Disnea'],
  parents: [[], [], [0], [1], [1], [2, 3], [5], [4, 5]] as Parents,
  /** posiciones normalizadas en [0, 1]² */
  pos: [
    [0.1, 0.07],
    [0.74, 0.07],
    [0.1, 0.38],
    [0.5, 0.38],
    [0.94, 0.38],
    [0.3, 0.66],
    [0.1, 0.94],
    [0.66, 0.94],
  ] as [number, number][],
};

/** P(nodo i = 1 | valores de sus padres), con las tablas de bnlearn. */
export function asiaPOne(i: number, pa: number[]): number {
  switch (i) {
    case 0:
      return 0.01;
    case 1:
      return 0.5;
    case 2:
      return pa[0] ? 0.05 : 0.01;
    case 3:
      return pa[0] ? 0.1 : 0.01;
    case 4:
      return pa[0] ? 0.6 : 0.3;
    case 5:
      return pa[0] || pa[1] ? 1 : 0;
    case 6:
      return pa[0] ? 0.98 : 0.05;
    default: {
      // dysp | bronc, either
      const t = [0.1, 0.7, 0.8, 0.9];
      return t[pa[0] * 2 + pa[1]];
    }
  }
}

/** Conjunta de Asia: 256 entradas; el bit i del índice es el valor del nodo i. */
export const ASIA_JOINT: Float64Array = (() => {
  const J = new Float64Array(256);
  for (let s = 0; s < 256; s++) {
    let p = 1;
    for (let i = 0; i < 8; i++) {
      const pa = ASIA.parents[i].map((q) => (s >> q) & 1);
      const p1 = asiaPOne(i, pa);
      p *= (s >> i) & 1 ? p1 : 1 - p1;
    }
    J[s] = p;
  }
  return J;
})();

/** I(x; y | Z) exacta, en nats, de una conjunta binaria (bit i = nodo i). */
export function condMI(J: ArrayLike<number>, n: number, x: number, y: number, Z: number[]): number {
  const nz = 1 << Z.length;
  const c = new Float64Array(nz * 4);
  for (let s = 0; s < 1 << n; s++) {
    let z = 0;
    Z.forEach((v, k) => {
      z |= ((s >> v) & 1) << k;
    });
    c[z * 4 + ((s >> x) & 1) * 2 + ((s >> y) & 1)] += J[s];
  }
  let mi = 0;
  for (let z = 0; z < nz; z++) {
    const [a, b, d, e] = [c[z * 4], c[z * 4 + 1], c[z * 4 + 2], c[z * 4 + 3]];
    const pz = a + b + d + e;
    if (pz <= 0) continue;
    const px = [a + b, d + e];
    const py = [a + d, b + e];
    [a, b, d, e].forEach((p, k) => {
      if (p > 0) mi += p * Math.log((p * pz) / (px[k >> 1] * py[k & 1]));
    });
  }
  return mi;
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Notación científica compacta con punto decimal: 1.5e-4. */
export function sci(x: number, digits = 1): string {
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  const m = x / 10 ** e;
  return `${m.toFixed(digits)}e${e < 0 ? '−' : ''}${Math.abs(e)}`;
}

export const sub = (i: number) => String(i).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);
