// Utilidades compartidas por los interactivos de m01-l21 (computabilidad).
// Tres bloques: (1) máquinas de Turing con simulador rápido sobre cinta de bytes; (2) el modelo de la tabla
// diagonal (programas de juguete, decisores candidatos y el programa D que los contradice); (3) un lenguaje
// mínimo con datos contaminados, su intérprete y tres familias de analizadores estáticos.

export const r2 = (x: number) => Math.round(x * 100) / 100;
const SUB = '₀₁₂₃₄₅₆₇₈₉';
export const sub = (n: number | string) => String(n).replace(/\d/g, (d) => SUB[Number(d)]);
/** entero con separador de miles fino (47 176 870) */
export const grp = (n: number) => (Number.isFinite(n) ? Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '∞');

/* ------------------------------------------------------------------ */
/* 1. Máquinas de Turing                                               */
/* ------------------------------------------------------------------ */

export type Move = 'L' | 'R';
export interface Trans {
  w: string;
  m: Move;
  n: string;
}
/** estados de parada: H (para), SI (acepta), NO (rechaza) */
export const HALTS = ['H', 'SI', 'NO'] as const;
export const isHalt = (q: string) => (HALTS as readonly string[]).includes(q);

export interface TM {
  key: string;
  label: string;
  states: string[];
  symbols: string[]; // symbols[0] es el blanco
  start: string;
  table: Record<string, Record<string, Trans | null>>;
  input: string; // cinta inicial (a partir de la casilla 0)
  inputAlphabet: string; // caracteres admitidos en la entrada ('' si la cinta empieza en blanco)
  /** para los castores atareados: n y S(n) conocido */
  bb?: { n: number; S: number; ones: number };
  note: string;
}

const T = (s: string): Trans | null => (s === '---' ? null : { w: s[0], m: s[1] as Move, n: s.slice(2) });
/** construye la tabla desde filas 'q: t0 t1 ...' en el orden de symbols */
function table(states: string[], symbols: string[], rows: string[][]): TM['table'] {
  const out: TM['table'] = {};
  states.forEach((q, i) => {
    out[q] = {};
    symbols.forEach((y, j) => (out[q][y] = T(rows[i][j])));
  });
  return out;
}
/** castor en notación de bbchallenge: '1RB1LB_1LA1RH' */
function beaver(code: string): TM['table'] {
  const states = code.split('_').map((_, i) => 'ABCDE'[i]);
  return table(
    states,
    ['0', '1'],
    code.split('_').map((blk) => [blk.slice(0, 3), blk.slice(3, 6)]),
  );
}

export const MACHINES: TM[] = [
  {
    key: 'inc',
    label: 'Incremento binario',
    states: ['der', 'suma'],
    symbols: ['_', '0', '1'],
    start: 'der',
    table: table(['der', 'suma'], ['_', '0', '1'], [
      ['_Lsuma', '0Rder', '1Rder'],
      ['1RH', '1RH', '0Lsuma'],
    ]),
    input: '1011',
    inputAlphabet: '01',
    note: 'Va al final del número y suma 1 propagando el acarreo hacia la izquierda: 1 pasa a 0 y sigue; 0 o blanco pasa a 1 y para.',
  },
  {
    key: 'pal',
    label: 'Palíndromos',
    states: ['q0', 'va', 'ca', 'vb', 'cb', 'vuelve'],
    symbols: ['_', 'a', 'b'],
    start: 'q0',
    table: table(['q0', 'va', 'ca', 'vb', 'cb', 'vuelve'], ['_', 'a', 'b'], [
      ['_RSI', '_Rva', '_Rvb'],
      ['_Lca', 'aRva', 'bRva'],
      ['_RSI', '_Lvuelve', 'bRNO'],
      ['_Lcb', 'aRvb', 'bRvb'],
      ['_RSI', 'aRNO', '_Lvuelve'],
      ['_Rq0', 'aLvuelve', 'bLvuelve'],
    ]),
    input: 'abba',
    inputAlphabet: 'ab',
    note: 'Borra el primer símbolo y lo recuerda en el estado (va o vb), corre al final, comprueba que el último coincide, lo borra y vuelve. Tiempo cuadrático en la longitud.',
  },
  {
    key: 'bb2',
    label: 'Castor de 2 estados',
    states: ['A', 'B'],
    symbols: ['0', '1'],
    start: 'A',
    table: beaver('1RB1LB_1LA1RH'),
    input: '',
    inputAlphabet: '',
    bb: { n: 2, S: 6, ones: 4 },
    note: 'Campeón de 2 estados: para tras 6 pasos con 4 unos. Ninguna máquina de 2 estados y 2 símbolos que pare desde la cinta en blanco da más pasos.',
  },
  {
    key: 'bb3',
    label: 'Castor de 3 estados',
    states: ['A', 'B', 'C'],
    symbols: ['0', '1'],
    start: 'A',
    table: beaver('1RB1RH_1LB0RC_1LC1LA'),
    input: '',
    inputAlphabet: '',
    bb: { n: 3, S: 21, ones: 5 },
    note: 'Campeón de pasos con 3 estados: 21 pasos (deja 5 unos; el récord de unos con 3 estados es 6 y lo logran otras máquinas, que paran en 11 a 14 pasos).',
  },
  {
    key: 'bb4',
    label: 'Castor de 4 estados',
    states: ['A', 'B', 'C', 'D'],
    symbols: ['0', '1'],
    start: 'A',
    table: beaver('1RB1LB_1LA0LC_1RH1LD_1RD0RA'),
    input: '',
    inputAlphabet: '',
    bb: { n: 4, S: 107, ones: 13 },
    note: 'Campeón de 4 estados (Brady, 1983): 107 pasos y 13 unos.',
  },
  {
    key: 'bb5',
    label: 'Castor de 5 estados',
    states: ['A', 'B', 'C', 'D', 'E'],
    symbols: ['0', '1'],
    start: 'A',
    table: beaver('1RB1LC_1RC1RB_1RD0LE_1LA1LD_1RH0LA'),
    input: '',
    inputAlphabet: '',
    bb: { n: 5, S: 47176870, ones: 4098 },
    note: 'Campeón de 5 estados (Marxen y Buntrock, 1989): 47 176 870 pasos y 4098 unos. Que ninguna otra lo supera se demostró en 2024 (bbchallenge, verificado en Coq). Sube la velocidad al máximo.',
  },
];

export const TAPE = 1 << 16;
export const ORIGIN = TAPE >> 1;

/** forma compilada: índices enteros para el bucle rápido */
export interface Compiled {
  nY: number;
  states: string[];
  symbols: string[];
  write: Uint8Array;
  move: Int8Array;
  next: Int16Array; // ≥ 0 estado; −1 H, −2 SI, −3 NO, −4 sin transición (para)
}
const HALT_CODE: Record<string, number> = { H: -1, SI: -2, NO: -3 };
export function compile(tm: TM): Compiled {
  const nS = tm.states.length;
  const nY = tm.symbols.length;
  const write = new Uint8Array(nS * nY);
  const move = new Int8Array(nS * nY);
  const next = new Int16Array(nS * nY);
  tm.states.forEach((q, i) =>
    tm.symbols.forEach((y, j) => {
      const t = tm.table[q]?.[y] ?? null;
      const k = i * nY + j;
      if (!t) {
        next[k] = -4;
        return;
      }
      write[k] = Math.max(0, tm.symbols.indexOf(t.w));
      move[k] = t.m === 'L' ? -1 : 1;
      next[k] = t.n in HALT_CODE ? HALT_CODE[t.n] : tm.states.indexOf(t.n);
      if (next[k] === -1 && !(t.n in HALT_CODE)) next[k] = -4;
    }),
  );
  return { nY, states: tm.states, symbols: tm.symbols, write, move, next };
}

export interface Run {
  tape: Uint8Array;
  head: number;
  state: number; // ≥ 0 o código de parada
  steps: number;
  lo: number;
  hi: number;
  nonBlank: number;
  lastRead: number; // símbolo leído en el último paso (−1 si aún no hay)
  lastState: number;
  overflow: boolean;
}

export function initRun(tm: TM, c: Compiled, input: string): Run {
  const tape = new Uint8Array(TAPE);
  let nonBlank = 0;
  for (let i = 0; i < input.length; i++) {
    const j = c.symbols.indexOf(input[i]);
    tape[ORIGIN + i] = Math.max(0, j);
    if (j > 0) nonBlank++;
  }
  return { tape, head: ORIGIN, state: c.states.indexOf(tm.start), steps: 0, lo: ORIGIN, hi: ORIGIN + Math.max(0, input.length - 1), nonBlank, lastRead: -1, lastState: -1, overflow: false };
}

/** avanza hasta `budget` pasos (muta r). Devuelve el número de pasos dados. */
export function advance(r: Run, c: Compiled, budget: number): number {
  const { tape, write, move, next, nY } = { tape: r.tape, ...c };
  let { head, state, steps, lo, hi, nonBlank } = r;
  let done = 0;
  let lastRead = r.lastRead;
  let lastState = r.lastState;
  while (done < budget && state >= 0) {
    const y = tape[head];
    const k = state * nY + y;
    const nx = next[k];
    lastRead = y;
    lastState = state;
    if (nx === -4) {
      state = -4;
      break;
    }
    const w = write[k];
    if (y === 0 && w !== 0) nonBlank++;
    else if (y !== 0 && w === 0) nonBlank--;
    tape[head] = w;
    head += move[k];
    state = nx;
    steps++;
    done++;
    if (head < lo) lo = head;
    if (head > hi) hi = head;
    if (head <= 0 || head >= TAPE - 1) {
      r.overflow = true;
      state = -5;
      break;
    }
  }
  Object.assign(r, { head, state, steps, lo, hi, nonBlank, lastRead, lastState });
  return done;
}

export function stateName(c: Compiled, s: number): string {
  if (s >= 0) return c.states[s];
  return { [-1]: 'H', [-2]: 'SI', [-3]: 'NO', [-4]: 'sin transición', [-5]: 'cinta agotada' }[s] ?? '?';
}

/* ------------------------------------------------------------------ */
/* 2. La tabla diagonal                                                */
/* ------------------------------------------------------------------ */

/** comportamiento de un programa con una entrada: paso en que para y paso en que su estado se repite */
export interface Beh {
  halt: number; // Infinity si no para
  rep: number; // Infinity si su estado nunca se repite
}
export interface Prog {
  id: string;
  code: string;
}

export const BASE_PROGS: Prog[] = [
  { id: 'P1', code: 'def P1(x):\n    return x' },
  { id: 'P2', code: 'def P2(x):\n    while True:\n        pass' },
  { id: 'P3', code: 'def P3(x):\n    while len(x) % 2 == 1:\n        pass\n    return x' },
  { id: 'P4', code: 'def P4(x):\n    for i in range(10**6):\n        pass\n    return x' },
  { id: 'P5', code: 'def P5(x):\n    n = len(x)\n    while n != 1:\n        n = n // 2 if n % 2 == 0 else 3 * n + 1\n    return n' },
  { id: 'P6', code: 'def P6(x):\n    return x(x)' },
];
export const PROG_NOTES: Record<string, string> = {
  P1: 'devuelve su entrada: para con toda entrada, en 1 paso',
  P2: 'bucle vacío: no para nunca y su estado se repite',
  P3: 'para si la entrada tiene longitud par; si no, bucle vacío',
  P4: 'cuenta hasta un millón: para, pero tarda 10⁶ pasos',
  P5: 'Collatz desde la longitud de la entrada: para (comprobado para estas longitudes)',
  P6: 'ejecuta la entrada sobre sí misma: hereda su comportamiento',
};

export const collatzSteps = (n: number) => {
  let s = 0;
  while (n !== 1 && n > 0) {
    n = n % 2 === 0 ? n / 2 : 3 * n + 1;
    s++;
  }
  return s;
};

export type DeciderKey = 'opt' | 'clock' | 'syntax' | 'clockcyc';
export const DECIDERS: { value: DeciderKey; label: string; long: string }[] = [
  { value: 'opt', label: 'Optimista', long: 'Responde siempre «para».' },
  { value: 'clock', label: 'Reloj', long: 'Simula T pasos: si el programa ha parado, «para»; si no, «no para».' },
  { value: 'syntax', label: 'Sintáctico', long: 'Mira el texto: «no para» si contiene `while True`, «para» si no.' },
  { value: 'clockcyc', label: 'Reloj y ciclos', long: 'Simula T pasos: si para, «para»; si un estado se repite, «no para»; si se agota el reloj, «para» por defecto.' },
];

export function deciderCode(d: DeciderKey, Tsteps: number, patches: number): string {
  const lines: string[] = ['def H(p, x):'];
  // el parche devuelve la verdad de D_j(D_j), que es la contraria de lo que decía el decisor base
  const fix = d === 'opt' || d === 'clockcyc' ? 'False' : 'True';
  for (let j = 0; j < patches; j++) lines.push(`    if p == x == codigo_D${j}: return ${fix}   # parche ${j + 1}`);
  const T = grp(Tsteps).replace(/ /g, '_');
  if (d === 'opt') lines.push('    return True');
  if (d === 'clock') lines.push(`    r = simula(p, x, pasos=${T})`, '    return r == "para"');
  if (d === 'syntax') lines.push('    return "while True" not in p');
  if (d === 'clockcyc') lines.push(`    r = simula(p, x, pasos=${T}, ciclos=True)`, '    return r != "ciclo"');
  return lines.join('\n');
}
export function diagonalCode(k: number, d: DeciderKey, Tsteps: number): string {
  // identificadores ASCII: Python no admite subíndices Unicode como D₀ en un nombre
  return `${deciderCode(d, Tsteps, k)}\n\ndef D${k}(x):\n    if H(x, x):\n        while True:\n            pass\n    return 0`;
}

export interface DiagModel {
  progs: Prog[]; // P1..P6 y D_k al final
  H: (p: number, x: number) => boolean; // predicción del decisor H_k
  beh: (p: number, x: number) => Beh; // verdad
  dd: { pred: boolean; truth: Beh; why: string };
}

/**
 * Modelo exacto de la tabla. Convenio de costes: cada paso simulado cuesta al menos un paso real, así que si H
 * simula T pasos, el programa que llama a H tarda más de T pasos. Los parches de los decisores anteriores
 * (casillas (D_j, D_j), j < k) son una comparación de texto y no cuestan pasos que importen.
 */
export function buildDiag(d: DeciderKey, Tsteps: number, k: number): DiagModel {
  const progs: Prog[] = [...BASE_PROGS, { id: `D${sub(k)}`, code: diagonalCode(k, d, Tsteps) }];
  const iD = progs.length - 1;
  const memo = new Map<string, Beh>();

  // predicción del decisor base y su coste en pasos
  const baseH = (p: number, x: number): { v: boolean; cost: number } => {
    if (d === 'opt') return { v: true, cost: 1 };
    if (d === 'syntax') return { v: !progs[p].code.includes('while True'), cost: 1 };
    const b = beh(p, x);
    if (d === 'clock') return b.halt <= Tsteps ? { v: true, cost: b.halt } : { v: false, cost: Tsteps };
    // reloj y ciclos
    if (b.halt <= Tsteps && b.halt <= b.rep) return { v: true, cost: b.halt };
    if (b.rep <= Tsteps) return { v: false, cost: b.rep };
    return { v: true, cost: Tsteps };
  };

  // casilla (D_k, D_k): punto fijo resuelto a mano (ver comentario de cada caso)
  const ddBase = (): { v: boolean; cost: number; why: string } => {
    if (d === 'opt') return { v: true, cost: 1, why: 'H dice «para»; entonces D entra en el bucle y no para nunca.' };
    if (d === 'syntax') return { v: false, cost: 1, why: 'el código de D contiene `while True`, así que H dice «no para»; entonces D se salta el bucle y para.' };
    if (d === 'clock')
      return { v: false, cost: Tsteps, why: `D(D) empieza simulando D(D) durante T pasos, así que no puede parar en T pasos o menos: H agota el reloj y dice «no para»; entonces D para, tras más de T pasos.` };
    return { v: true, cost: Tsteps, why: 'D(D) empieza simulándose a sí misma; dentro de los T pasos ni para ni repite estado (la simulación anidada siempre avanza), así que H dice «para» por defecto; entonces D entra en el bucle y no para nunca.' };
  };

  function H(p: number, x: number): boolean {
    return Hc(p, x).v;
  }
  function Hc(p: number, x: number): { v: boolean; cost: number } {
    if (p === iD && x === iD) return ddBase();
    return baseH(p, x);
  }
  function beh(p: number, x: number): Beh {
    const key = `${p},${x}`;
    const m = memo.get(key);
    if (m) return m;
    let out: Beh;
    const id = progs[p].id;
    const len = progs[x].code.length;
    if (p === iD) {
      const h = Hc(x, x);
      out = h.v ? { halt: Infinity, rep: h.cost + 3 } : { halt: h.cost + 2, rep: Infinity };
    } else if (id === 'P1') out = { halt: 1, rep: Infinity };
    else if (id === 'P2') out = { halt: Infinity, rep: 2 };
    else if (id === 'P3') out = len % 2 === 0 ? { halt: 1, rep: Infinity } : { halt: Infinity, rep: 2 };
    else if (id === 'P4') out = { halt: 1e6, rep: Infinity };
    else if (id === 'P5') out = { halt: collatzSteps(len) + 1, rep: Infinity };
    else {
      // P6(x) = x(x); P6(P6) es un regreso infinito sin repetición (la pila crece)
      if (progs[x].id === 'P6') out = { halt: Infinity, rep: Infinity };
      else {
        const b = beh(x, x);
        out = { halt: b.halt + 1, rep: b.rep + 1 };
      }
    }
    memo.set(key, out);
    return out;
  }
  const dd = ddBase();
  return { progs, H, beh, dd: { pred: dd.v, truth: beh(iD, iD), why: dd.why } };
}

/* ------------------------------------------------------------------ */
/* 3. Lenguaje de juguete con contaminación (taint)                    */
/* ------------------------------------------------------------------ */

export type Expr =
  | { k: 'num'; v: number }
  | { k: 'var'; n: string }
  | { k: 'input' }
  | { k: 'bin'; op: '+' | '-' | '*' | '%' | '//'; a: Expr; b: Expr }
  | { k: 'cmp'; op: '==' | '!=' | '<' | '>'; a: Expr; b: Expr }
  | { k: 'san'; a: Expr }
  | { k: 'cat'; a: Expr; b: Expr };
export type Stmt =
  | { k: 'set'; n: string; e: Expr }
  | { k: 'if'; c: Expr; t: Stmt[]; f: Stmt[] }
  | { k: 'while'; c: Expr; body: Stmt[] }
  | { k: 'sink'; e: Expr };

// constructores compactos
const N = (v: number): Expr => ({ k: 'num', v });
const V = (n: string): Expr => ({ k: 'var', n });
const IN: Expr = { k: 'input' };
const B = (op: '+' | '-' | '*' | '%' | '//', a: Expr, b: Expr): Expr => ({ k: 'bin', op, a, b });
const C = (op: '==' | '!=' | '<' | '>', a: Expr, b: Expr): Expr => ({ k: 'cmp', op, a, b });
const SAN = (a: Expr): Expr => ({ k: 'san', a });
const CAT = (a: Expr, b: Expr): Expr => ({ k: 'cat', a, b });
const SET = (n: string, e: Expr): Stmt => ({ k: 'set', n, e });
const IF = (c: Expr, t: Stmt[], f: Stmt[] = []): Stmt => ({ k: 'if', c, t, f });
const WHILE = (c: Expr, body: Stmt[]): Stmt => ({ k: 'while', c, body });
const SINK = (e: Expr): Stmt => ({ k: 'sink', e });

export const INPUTS = 64; // input() devuelve un entero de 0 a 63, controlado por el usuario

export interface ToyProg {
  id: string;
  title: string;
  body: Stmt[];
  why: string; // por qué es vulnerable o seguro
}

export const TOY: ToyProg[] = [
  { id: 'directo', title: 'Directo', body: [SET('x', IN), SINK(V('x'))], why: 'El dato del usuario llega tal cual al sumidero.' },
  { id: 'saneado', title: 'Saneado', body: [SET('x', IN), SET('y', SAN(V('x'))), SINK(V('y'))], why: 'Solo llega la versión saneada.' },
  { id: 'resaneado', title: 'Saneado en sitio', body: [SET('x', IN), SET('x', SAN(V('x'))), SINK(V('x'))], why: 'x se sanea antes de llegar al sumidero.' },
  { id: 'indirecto', title: 'Indirecto', body: [SET('x', IN), SET('y', B('+', B('*', V('x'), N(2)), N(1))), SET('z', V('y')), SINK(V('z'))], why: 'El dato pasa por dos variables, pero llega.' },
  { id: 'concat', title: 'Concatenado', body: [SET('x', IN), SET('q', CAT(N(100), V('x'))), SINK(V('q'))], why: 'La consulta se construye pegando el dato.' },
  { id: 'sobrescrito', title: 'Sobrescrito', body: [SET('x', IN), SET('x', N(5)), SINK(V('x'))], why: 'x se sobrescribe con una constante antes del sumidero.' },
  { id: 'muerto', title: 'Rama muerta', body: [SET('debug', N(0)), SET('x', IN), IF(C('==', V('debug'), N(1)), [SINK(V('x'))])], why: 'debug vale 0: la rama del sumidero nunca se ejecuta.' },
  { id: 'imposible', title: 'Condición imposible', body: [SET('x', IN), IF(C('==', B('%', B('*', V('x'), V('x')), N(4)), N(2)), [SINK(V('x'))])], why: 'Un cuadrado nunca es 2 módulo 4: la rama es inalcanzable.' },
  { id: 'rango', title: 'Validación de rango', body: [SET('x', IN), IF(C('<', V('x'), N(64)), [SET('x', SAN(V('x')))]), SINK(V('x'))], why: 'input() siempre es menor que 64, así que siempre se sanea.' },
  { id: 'rama', title: 'Saneado a medias', body: [SET('x', IN), IF(C('<', V('x'), N(60)), [SET('x', SAN(V('x')))]), SINK(V('x'))], why: 'Con x ≥ 60 (4 de 64 entradas) el dato llega sin sanear.' },
  { id: 'raro', title: 'Disparador raro', body: [SET('x', IN), IF(C('==', V('x'), N(37)), [SINK(V('x'))])], why: 'Solo la entrada 37 llega al sumidero.' },
  { id: 'anidado', title: 'Disparador anidado', body: [SET('x', IN), IF(C('>', V('x'), N(50)), [IF(C('==', B('%', V('x'), N(7)), N(0)), [SINK(V('x'))])])], why: 'Llegan 56 y 63: 2 de 64 entradas.' },
  { id: 'lento', title: 'Bucle largo', body: [SET('x', IN), SET('k', N(0)), WHILE(C('<', V('k'), N(2000)), [SET('k', B('+', V('k'), N(1)))]), SINK(V('x'))], why: 'Llega al sumidero, pero tras unos 4000 pasos.' },
  { id: 'bucle-saneo', title: 'Saneado en bucle', body: [SET('x', IN), SET('s', V('x')), SET('i', N(0)), WHILE(C('<', V('i'), N(3)), [SET('s', SAN(V('s'))), SET('i', B('+', V('i'), N(1)))]), SINK(V('s'))], why: 'El bucle se ejecuta 3 veces y sanea s antes del sumidero.' },
  { id: 'infinito', title: 'Nunca termina', body: [SET('x', IN), SET('k', N(1)), WHILE(C('>', V('k'), N(0)), [SET('k', B('+', V('k'), N(1)))]), SINK(V('x'))], why: 'k ≥ 1 siempre (invariante), así que el bucle no termina y el sumidero es inalcanzable.' },
];

/** programa adversario contra un analizador concreto (lo que el teorema de Rice garantiza que existe) */
export function adversary(kind: 'sound' | 'bounded' | 'grep', budget: number): ToyProg {
  if (kind === 'bounded')
    return {
      id: 'adv',
      title: 'Adversario',
      body: [SET('x', IN), SET('k', N(0)), WHILE(C('<', V('k'), N(budget)), [SET('k', B('+', V('k'), N(1)))]), SINK(V('x'))],
      why: `Termina y llega al sumidero, pero tras más de ${grp(budget)} pasos: justo después de que se agote el presupuesto.`,
    };
  if (kind === 'grep') return { id: 'adv', title: 'Adversario', body: [SET('x', IN), SET('y', V('x')), SINK(V('y'))], why: 'Una variable intermedia basta para que el patrón no lo vea.' };
  return {
    id: 'adv',
    title: 'Adversario',
    body: [SET('x', IN), SET('k', N(1)), WHILE(C('!=', V('k'), N(0)), [SET('k', B('*', V('k'), N(3)))]), SINK(V('x'))],
    why: 'k es una potencia de 3, nunca 0: el bucle no termina y el sumidero es inalcanzable. Verlo exige demostrar que no termina.',
  };
}

/* impresión con sintaxis de Python */
const PREC: Record<string, number> = { '==': 1, '!=': 1, '<': 1, '>': 1, '+': 2, '-': 2, '*': 3, '%': 3, '//': 3 };
export function showExpr(e: Expr, parent = 0): string {
  switch (e.k) {
    case 'num':
      return String(e.v);
    case 'var':
      return e.n;
    case 'input':
      return 'input()';
    case 'san':
      return `sanitize(${showExpr(e.a)})`;
    case 'cat':
      return `concat(${showExpr(e.a)}, ${showExpr(e.b)})`;
    default: {
      const p = PREC[e.op];
      const s = `${showExpr(e.a, p)} ${e.op} ${showExpr(e.b, p + 1)}`;
      return p < parent ? `(${s})` : s;
    }
  }
}
export interface CodeLine {
  text: string;
  indent: number;
  sink: boolean;
}
export function showProg(body: Stmt[], indent = 0): CodeLine[] {
  const out: CodeLine[] = [];
  for (const s of body) {
    if (s.k === 'set') out.push({ text: `${s.n} = ${showExpr(s.e)}`, indent, sink: false });
    else if (s.k === 'sink') out.push({ text: `sink(${showExpr(s.e)})`, indent, sink: true });
    else if (s.k === 'if') {
      out.push({ text: `if ${showExpr(s.c)}:`, indent, sink: false });
      out.push(...showProg(s.t, indent + 1));
      if (s.f.length) {
        out.push({ text: 'else:', indent, sink: false });
        out.push(...showProg(s.f, indent + 1));
      }
    } else {
      out.push({ text: `while ${showExpr(s.c)}:`, indent, sink: false });
      out.push(...showProg(s.body, indent + 1));
    }
  }
  return out;
}

/* intérprete concreto: valores con bit de contaminación */
interface Val {
  n: number;
  t: boolean;
}
class OutOfSteps extends Error {}
class Hit extends Error {}

function evalE(e: Expr, env: Map<string, Val>, inp: number): Val {
  switch (e.k) {
    case 'num':
      return { n: e.v, t: false };
    case 'var':
      return env.get(e.n) ?? { n: 0, t: false };
    case 'input':
      return { n: inp, t: true };
    case 'san':
      return { n: evalE(e.a, env, inp).n, t: false };
    case 'cat': {
      const a = evalE(e.a, env, inp);
      const b = evalE(e.b, env, inp);
      return { n: a.n * 1000 + b.n, t: a.t || b.t };
    }
    case 'cmp': {
      const a = evalE(e.a, env, inp).n;
      const b = evalE(e.b, env, inp).n;
      const v = e.op === '==' ? a === b : e.op === '!=' ? a !== b : e.op === '<' ? a < b : a > b;
      return { n: v ? 1 : 0, t: false };
    }
    default: {
      const a = evalE(e.a, env, inp);
      const b = evalE(e.b, env, inp);
      const x = a.n;
      const y = b.n;
      const n = e.op === '+' ? x + y : e.op === '-' ? x - y : e.op === '*' ? x * y : e.op === '%' ? ((x % y) + y) % y : Math.floor(x / y);
      return { n: Math.abs(n) > 1e15 ? n % 1e15 : n, t: a.t || b.t };
    }
  }
}

/**
 * Ejecuta el programa con la entrada `inp` y un presupuesto de pasos (cada sentencia y cada evaluación de la
 * condición de un bucle cuentan uno). Devuelve el paso en que un dato contaminado llega a sink, o Infinity si no
 * llega antes de terminar o de agotar el presupuesto; `ended` dice si el programa terminó.
 */
export function execute(body: Stmt[], inp: number, budget: number): { hit: number; ended: boolean; steps: number } {
  const env = new Map<string, Val>();
  let steps = 0;
  const tick = () => {
    if (++steps > budget) throw new OutOfSteps();
  };
  const run = (ss: Stmt[]) => {
    for (const s of ss) {
      tick();
      if (s.k === 'set') env.set(s.n, evalE(s.e, env, inp));
      else if (s.k === 'sink') {
        if (evalE(s.e, env, inp).t) throw new Hit();
      } else if (s.k === 'if') run(evalE(s.c, env, inp).n ? s.t : s.f);
      else {
        while (evalE(s.c, env, inp).n) {
          run(s.body);
          tick();
        }
      }
    }
  };
  try {
    run(body);
    return { hit: Infinity, ended: true, steps };
  } catch (err) {
    if (err instanceof Hit) return { hit: steps, ended: false, steps };
    return { hit: Infinity, ended: false, steps: budget };
  }
}

/* --- analizadores --- */

export type Verdict = { flag: boolean; reason: string };

/** patrón sintáctico: sink(v) con v asignada en algún sitio directamente desde input(), o sink(input()) */
export function grepAnalyzer(body: Stmt[]): Verdict {
  const direct = new Set<string>();
  const sinks: Expr[] = [];
  const walk = (ss: Stmt[]) =>
    ss.forEach((s) => {
      if (s.k === 'set' && s.e.k === 'input') direct.add(s.n);
      if (s.k === 'sink') sinks.push(s.e);
      if (s.k === 'if') {
        walk(s.t);
        walk(s.f);
      }
      if (s.k === 'while') walk(s.body);
    });
  walk(body);
  const hit = sinks.find((e) => e.k === 'input' || (e.k === 'var' && direct.has(e.n)));
  return hit
    ? { flag: true, reason: `El patrón ve sink(${showExpr(hit)}) y ${showExpr(hit)} = input() en el texto, sin mirar el orden ni las condiciones.` }
    : { flag: false, reason: 'Ningún sink recibe una variable asignada directamente desde input().' };
}

/** taint insensible al flujo: una variable está contaminada si alguna asignación suya lo está (punto fijo) */
function taintFI(body: Stmt[]): Verdict {
  const bad = new Set<string>();
  const assigns: { n: string; e: Expr }[] = [];
  const sinks: Expr[] = [];
  const walk = (ss: Stmt[]) =>
    ss.forEach((s) => {
      if (s.k === 'set') assigns.push(s);
      if (s.k === 'sink') sinks.push(s.e);
      if (s.k === 'if') {
        walk(s.t);
        walk(s.f);
      }
      if (s.k === 'while') walk(s.body);
    });
  walk(body);
  const tainted = (e: Expr): boolean =>
    e.k === 'input' ? true : e.k === 'var' ? bad.has(e.n) : e.k === 'num' || e.k === 'san' ? false : e.k === 'cmp' ? false : tainted(e.a) || tainted(e.b);
  let changed = true;
  while (changed) {
    changed = false;
    for (const a of assigns)
      if (!bad.has(a.n) && tainted(a.e)) {
        bad.add(a.n);
        changed = true;
      }
  }
  const hit = sinks.find(tainted);
  return hit
    ? { flag: true, reason: `Alguna asignación contamina ${showExpr(hit)} y el análisis no mira el orden: lo considera contaminado en todo el programa.` }
    : { flag: false, reason: 'Ninguna asignación puede contaminar lo que llega a sink.' };
}

/* taint sensible al flujo, con o sin propagación de constantes (interpretación abstracta) */
const TOP = Symbol('top');
type AConst = number | typeof TOP;
interface AVal {
  c: AConst;
  t: boolean;
}
type AState = Map<string, AVal> | null; // null = inalcanzable

function joinS(a: AState, b: AState): AState {
  if (!a) return b && new Map(b);
  if (!b) return new Map(a);
  const out = new Map<string, AVal>();
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(k) ?? { c: 0, t: false };
    const y = b.get(k) ?? { c: 0, t: false };
    out.set(k, { c: x.c === y.c ? x.c : TOP, t: x.t || y.t });
  }
  return out;
}
function eqS(a: AState, b: AState): boolean {
  if (!a || !b) return a === b;
  if (a.size !== b.size) return false;
  for (const [k, v] of a) {
    const w = b.get(k);
    if (!w || w.c !== v.c || w.t !== v.t) return false;
  }
  return true;
}

function taintFS(body: Stmt[], consts: boolean): Verdict {
  const flagged: string[] = [];
  let collecting = false;
  const ev = (e: Expr, s: Map<string, AVal>): AVal => {
    switch (e.k) {
      case 'num':
        return { c: consts ? e.v : TOP, t: false };
      case 'var':
        return s.get(e.n) ?? { c: consts ? 0 : TOP, t: false };
      case 'input':
        return { c: TOP, t: true };
      case 'san':
        return { c: ev(e.a, s).c, t: false };
      case 'cat': {
        const a = ev(e.a, s);
        const b = ev(e.b, s);
        return { c: a.c === TOP || b.c === TOP ? TOP : (a.c as number) * 1000 + (b.c as number), t: a.t || b.t };
      }
      case 'cmp': {
        const a = ev(e.a, s).c;
        const b = ev(e.b, s).c;
        if (a === TOP || b === TOP) return { c: TOP, t: false };
        const v = e.op === '==' ? a === b : e.op === '!=' ? a !== b : e.op === '<' ? a < b : a > b;
        return { c: v ? 1 : 0, t: false };
      }
      default: {
        const a = ev(e.a, s);
        const b = ev(e.b, s);
        let c: AConst = TOP;
        if (a.c !== TOP && b.c !== TOP) {
          const x = a.c;
          const y = b.c;
          c = e.op === '+' ? x + y : e.op === '-' ? x - y : e.op === '*' ? x * y : e.op === '%' ? ((x % y) + y) % y : Math.floor(x / y);
        }
        return { c, t: a.t || b.t };
      }
    }
  };
  const run = (ss: Stmt[], st: AState): AState => {
    for (const s of ss) {
      if (!st) return null;
      if (s.k === 'set') {
        st = new Map(st);
        st.set(s.n, ev(s.e, st));
      } else if (s.k === 'sink') {
        if (collecting && ev(s.e, st).t) flagged.push(showExpr(s.e));
      } else if (s.k === 'if') {
        const c = ev(s.c, st).c;
        const tS = c === TOP || c !== 0 ? run(s.t, st) : null;
        const fS = c === TOP || c === 0 ? run(s.f, st) : null;
        st = joinS(tS, fS);
      } else {
        // cabeza del bucle: punto fijo de head = entrada ⊔ cuerpo(head ∧ cond)
        let head: AState = st;
        const save = collecting;
        collecting = false;
        for (let it = 0; it < 50; it++) {
          const c = ev(s.c, head!).c;
          const after = c === TOP || c !== 0 ? run(s.body, head) : null;
          const nh = joinS(st, after);
          if (eqS(nh, head)) break;
          head = nh;
        }
        collecting = save;
        if (collecting) {
          const c = ev(s.c, head!).c;
          if (c === TOP || c !== 0) run(s.body, head);
        }
        const c = ev(s.c, head!).c;
        st = c === TOP || c === 0 ? head : null;
      }
    }
    return st;
  };
  collecting = true;
  run(body, new Map());
  if (flagged.length)
    return {
      flag: true,
      reason: consts
        ? `Hay un camino abstracto en el que ${flagged[0]} llega contaminado a sink: las constantes no bastan para descartarlo.`
        : `Siguiendo el orden de las sentencias, pero suponiendo que toda rama y toda salida de bucle es posible, ${flagged[0]} puede llegar contaminado a sink.`,
    };
  return { flag: false, reason: consts ? 'En todos los caminos que las constantes dejan abiertos, lo que llega a sink está limpio o no se llega.' : 'Por cualquier camino, lo que llega a sink está limpio.' };
}

export type SoundLevel = 'fi' | 'fs' | 'cp';
export function soundAnalyzer(body: Stmt[], level: SoundLevel): Verdict {
  if (level === 'fi') return taintFI(body);
  return taintFS(body, level === 'cp');
}

/** permutación fija de las entradas: la ejecución acotada prueba las K primeras */
export const INPUT_ORDER: number[] = (() => {
  let s = 20211;
  const a = Array.from({ length: INPUTS }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
})();

export const B_MAX = 10000;
/** paso en que cada entrada (0..63) lleva un dato contaminado a sink, con presupuesto B_MAX (Infinity si no llega) */
export function hitsByInput(p: ToyProg): number[] {
  return Array.from({ length: INPUTS }, (_, i) => execute(p.body, i, B_MAX).hit);
}

export function boundedAnalyzer(hits: number[], K: number, budget: number): Verdict {
  for (let i = 0; i < K; i++) {
    const inp = INPUT_ORDER[i];
    if (hits[inp] <= budget) return { flag: true, reason: `Con la entrada ${inp} el dato llega a sink en el paso ${hits[inp]}: es un testigo concreto, no puede ser una falsa alarma.` };
  }
  return { flag: false, reason: `Ninguna de las ${K} entradas probadas llega a sink en ${grp(budget)} pasos. Eso no demuestra que no haya otra entrada que llegue, ni que no llegue más tarde.` };
}

/**
 * Verdad: ¿alguna entrada lleva un dato contaminado a sink? Se ejecutan las 64 entradas. Todos los programas del
 * conjunto terminan en menos de B_MAX pasos salvo «Nunca termina» y el adversario del análisis sólido, que no
 * terminan nunca (por sus invariantes), así que para ellos «no llega en B_MAX pasos» equivale a «no llega».
 */
export const truthFromHits = (hits: number[]) => hits.some((h) => Number.isFinite(h));
