/*
  Motores pequeños para los interactivos de m10-l21: planificación de orden parcial (POP) y descomposición
  HTN ordenada total (SHOP). Implementan lo mismo que las celdas de la lección sobre los dominios que dibujan
  los interactivos; GraphPlan y SATPlan leen sus datos de los JSON que generaron las celdas.
*/

/* ===================== Orden parcial ===================== */

export interface PopStep {
  id: string;
  name: string; // nombre corto para el dibujo
  full: string; // nombre completo
  pre: string[];
  add: string[];
  del: string[];
}

export interface Link {
  from: string;
  atom: string;
  to: string;
}

export interface PopEvent {
  add?: string; // paso que se añade (si es nuevo)
  links: Link[];
  note: string;
}

export interface PopScenario {
  label: string;
  steps: PopStep[]; // incluye inicio (add = estado inicial) y fin (pre = metas)
  events: PopEvent[];
  atomLabel: Record<string, string>;
}

export interface Threat {
  by: string;
  link: Link;
}

export type Order = [string, string];

/** Cierre transitivo de las restricciones de orden; devuelve null si hay un ciclo. */
export function closure(ids: string[], orders: Order[]): Map<string, Set<string>> | null {
  const succ = new Map(ids.map((i) => [i, new Set<string>()] as const));
  for (const [a, b] of orders) if (succ.has(a) && succ.has(b)) succ.get(a)!.add(b);
  const reach = new Map<string, Set<string>>();
  for (const s of ids) {
    const seen = new Set<string>();
    const stack = [...succ.get(s)!];
    while (stack.length) {
      const u = stack.pop()!;
      if (seen.has(u)) continue;
      seen.add(u);
      for (const v of succ.get(u)!) stack.push(v);
    }
    if (seen.has(s)) return null;
    reach.set(s, seen);
  }
  return reach;
}

export interface PopState {
  present: string[];
  links: Link[];
  orders: Order[]; // todas: implícitas, de enlaces y elegidas
  chosen: Order[]; // solo las elegidas al resolver amenazas
  reach: Map<string, Set<string>> | null;
  threats: Threat[];
  open: { step: string; atom: string }[];
}

export function popState(sc: PopScenario, nEvents: number, chosen: Order[]): PopState {
  const present = ['inicio', 'fin'];
  const links: Link[] = [];
  for (const ev of sc.events.slice(0, nEvents)) {
    if (ev.add && !present.includes(ev.add)) present.push(ev.add);
    links.push(...ev.links);
  }
  const orders: Order[] = [];
  for (const s of present) {
    if (s !== 'inicio') orders.push(['inicio', s]);
    if (s !== 'fin' && s !== 'inicio') orders.push([s, 'fin']);
  }
  for (const l of links) orders.push([l.from, l.to]);
  orders.push(...chosen);
  const reach = closure(present, orders);
  const step = (id: string) => sc.steps.find((s) => s.id === id)!;
  const threats: Threat[] = [];
  if (reach) {
    for (const l of links) {
      for (const s of present) {
        if (s === l.from || s === l.to) continue;
        if (!step(s).del.includes(l.atom)) continue;
        const before = reach.get(s)!.has(l.from); // s < productor
        const after = reach.get(l.to)!.has(s); // consumidor < s
        if (!before && !after) threats.push({ by: s, link: l });
      }
    }
  }
  const open: { step: string; atom: string }[] = [];
  for (const s of present) for (const p of step(s).pre) if (!links.some((l) => l.to === s && l.atom === p)) open.push({ step: s, atom: p });
  return { present, links, orders, chosen, reach, threats, open };
}

/** Todas las ordenaciones totales (sin inicio ni fin) compatibles con el orden parcial. */
export function linearizations(st: PopState): string[][] {
  if (!st.reach) return [];
  const inner = st.present.filter((s) => s !== 'inicio' && s !== 'fin');
  const out: string[][] = [];
  const rec = (pref: string[], rest: string[]) => {
    if (!rest.length) {
      out.push(pref);
      return;
    }
    for (const s of rest) {
      // s puede ir ahora si ningún otro pendiente debe ir antes que él
      if (rest.some((u) => u !== s && st.reach!.get(u)!.has(s))) continue;
      rec([...pref, s], rest.filter((u) => u !== s));
    }
  };
  rec([], inner);
  return out;
}

/** Ejecuta una ordenación total desde el estado inicial; devuelve el primer fallo o null si alcanza las metas. */
export function simulate(sc: PopScenario, order: string[]): { ok: boolean; why: string } {
  const step = (id: string) => sc.steps.find((s) => s.id === id)!;
  let s = new Set(step('inicio').add);
  for (const id of order) {
    const a = step(id);
    const falta = a.pre.filter((p) => !s.has(p));
    if (falta.length) return { ok: false, why: `${a.name}: falta ${falta.map((p) => sc.atomLabel[p] ?? p).join(', ')}` };
    const n = new Set(s);
    for (const d of a.del) n.delete(d);
    for (const q of a.add) n.add(q);
    s = n;
  }
  const falta = step('fin').pre.filter((p) => !s.has(p));
  return falta.length ? { ok: false, why: `al final falta ${falta.map((p) => sc.atomLabel[p] ?? p).join(', ')}` } : { ok: true, why: 'válida' };
}

/** Rango de cada paso: longitud del camino más largo desde inicio en el orden parcial. */
export function ranks(st: PopState): Map<string, number> {
  const r = new Map<string, number>();
  if (!st.reach) {
    st.present.forEach((s, i) => r.set(s, s === 'inicio' ? 0 : s === 'fin' ? st.present.length : i));
    return r;
  }
  const preds = (s: string) => st.present.filter((u) => st.reach!.get(u)!.has(s));
  const memo = (s: string): number => {
    if (r.has(s)) return r.get(s)!;
    const p = preds(s);
    const v = p.length ? 1 + Math.max(...p.map(memo)) : 0;
    r.set(s, v);
    return v;
  };
  st.present.forEach(memo);
  return r;
}

export const PARCHE: PopScenario = {
  label: 'Parche con puerto temporal',
  atomLabel: { abierto: 'puerto abierto', cerrado: 'puerto cerrado', parche: 'parche', politica: 'política', copia: 'copia' },
  steps: [
    { id: 'inicio', name: 'Inicio', full: 'Inicio', pre: [], add: ['cerrado'], del: [] },
    { id: 'fin', name: 'Fin', full: 'Fin', pre: ['parche', 'politica', 'cerrado', 'copia'], add: [], del: [] },
    { id: 'abrir', name: 'Abrir', full: 'Abrir puerto', pre: [], add: ['abierto'], del: ['cerrado'] },
    { id: 'descargar', name: 'Descargar', full: 'Descargar parche', pre: ['abierto'], add: ['parche'], del: [] },
    { id: 'endurecer', name: 'Endurecer', full: 'Endurecer', pre: [], add: ['politica', 'cerrado'], del: ['abierto'] },
    { id: 'copia', name: 'Copia', full: 'Hacer copia', pre: [], add: ['copia'], del: [] },
  ],
  events: [
    { add: 'descargar', links: [{ from: 'descargar', atom: 'parche', to: 'fin' }], note: 'Para la meta «parche» se añade Descargar parche, que deja abierta su precondición «puerto abierto».' },
    { add: 'copia', links: [{ from: 'copia', atom: 'copia', to: 'fin' }], note: 'Para la meta «copia» se añade Hacer copia. No se ordena respecto a nada: compromiso mínimo.' },
    {
      add: 'endurecer',
      links: [
        { from: 'endurecer', atom: 'politica', to: 'fin' },
        { from: 'endurecer', atom: 'cerrado', to: 'fin' },
      ],
      note: 'Endurecer da «política» y también «puerto cerrado» para Fin (el cerrado del inicio no serviría: Abrir lo destruiría sin remedio).',
    },
    { add: 'abrir', links: [{ from: 'abrir', atom: 'abierto', to: 'descargar' }], note: 'Para «puerto abierto» se añade Abrir puerto. Aparecen dos amenazas: resuélvelas.' },
  ],
};

export const SUSSMAN: PopScenario = {
  label: 'Anomalía de Sussman',
  atomLabel: { AB: 'A sobre B', BC: 'B sobre C', AM: 'A en la mesa', BM: 'B en la mesa', CA: 'C sobre A', CM: 'C en la mesa', lA: 'A libre', lB: 'B libre', lC: 'C libre' },
  steps: [
    { id: 'inicio', name: 'Inicio', full: 'Inicio', pre: [], add: ['AM', 'BM', 'CA', 'lB', 'lC'], del: [] },
    { id: 'fin', name: 'Fin', full: 'Fin', pre: ['AB', 'BC'], add: [], del: [] },
    { id: 's1', name: 'A→B', full: 'Mover A de la mesa a B', pre: ['AM', 'lA', 'lB'], add: ['AB'], del: ['AM', 'lB'] },
    { id: 's2', name: 'B→C', full: 'Mover B de la mesa a C', pre: ['BM', 'lB', 'lC'], add: ['BC'], del: ['BM', 'lC'] },
    { id: 's3', name: 'C→mesa', full: 'Mover C de A a la mesa', pre: ['CA', 'lC'], add: ['CM', 'lA'], del: ['CA'] },
  ],
  events: [
    {
      add: 's1',
      links: [
        { from: 's1', atom: 'AB', to: 'fin' },
        { from: 'inicio', atom: 'AM', to: 's1' },
        { from: 'inicio', atom: 'lB', to: 's1' },
      ],
      note: 'Para «A sobre B» se añade Mover A a B. «A libre» queda abierta: C está encima de A.',
    },
    {
      add: 's2',
      links: [
        { from: 's2', atom: 'BC', to: 'fin' },
        { from: 'inicio', atom: 'BM', to: 's2' },
        { from: 'inicio', atom: 'lB', to: 's2' },
        { from: 'inicio', atom: 'lC', to: 's2' },
      ],
      note: 'Para «B sobre C» se añade Mover B a C, con sus precondiciones tomadas del inicio.',
    },
    {
      add: 's3',
      links: [
        { from: 's3', atom: 'lA', to: 's1' },
        { from: 'inicio', atom: 'CA', to: 's3' },
        { from: 'inicio', atom: 'lC', to: 's3' },
      ],
      note: 'Para «A libre» se añade Mover C a la mesa.',
    },
  ],
};

/* ===================== HTN: respuesta a incidentes (un equipo) ===================== */

export type Facts = {
  edr: boolean;
  fw: boolean;
  noCritico: boolean;
  firma: boolean;
  imagen: boolean;
  copia: boolean;
  credExpuestas: boolean;
  copiaComprometida: boolean;
};

export interface Prim {
  name: string;
  pre: string[];
  add: string[];
  del: string[];
}

// Las mismas acciones primitivas que primitivas(h) en la celda de la lección, para un único equipo.
export const PRIMS: Record<string, Prim> = {
  bloquear_fw: { name: 'bloquear_fw', pre: ['comprometido', 'fw'], add: ['aislado'], del: [] },
  aislar_edr: { name: 'aislar_edr', pre: ['comprometido', 'edr', 'encendido'], add: ['aislado'], del: [] },
  apagar: { name: 'apagar', pre: ['encendido', 'no_critico'], add: ['aislado', 'apagado'], del: ['encendido'] },
  volcar_memoria: { name: 'volcar_memoria', pre: ['aislado', 'encendido', 'edr'], add: ['evidencia'], del: [] },
  copiar_disco: { name: 'copiar_disco', pre: ['aislado', 'apagado'], add: ['evidencia'], del: [] },
  eliminar_malware: { name: 'eliminar_malware', pre: ['aislado', 'evidencia', 'firma', 'encendido'], add: ['limpio'], del: ['comprometido'] },
  reinstalar: { name: 'reinstalar', pre: ['aislado', 'evidencia', 'imagen_limpia'], add: ['limpio', 'encendido'], del: ['comprometido', 'apagado'] },
  arrancar: { name: 'arrancar', pre: ['apagado'], add: ['encendido'], del: ['apagado'] },
  rotar_credenciales: { name: 'rotar_credenciales', pre: ['cred_expuestas'], add: ['cred_seguras'], del: ['cred_expuestas'] },
  verificar_copia: { name: 'verificar_copia', pre: ['copia', 'copia_limpia'], add: ['copia_verificada'], del: [] },
  restaurar_copia: { name: 'restaurar_copia', pre: ['limpio', 'copia'], add: ['datos'], del: [] },
  restaurar_verificada: { name: 'restaurar_copia', pre: ['limpio', 'copia_verificada'], add: ['datos'], del: [] },
  reconectar: { name: 'reconectar', pre: ['limpio', 'datos', 'encendido', 'aislado', 'cred_seguras'], add: ['servicio'], del: ['aislado'] },
  vigilar: { name: 'vigilar', pre: ['servicio'], add: ['vigilado'], del: [] },
};

export interface Method {
  name: string;
  pre: string[]; // átomos que deben ser ciertos (conjunción)
  subtasks: string[]; // claves de PRIMS
}

export interface CTask {
  id: string;
  label: string;
  methods: (fixed: boolean) => Method[];
}

// Tareas compuestas en el orden en que SHOP las descompone (las de atender(srv), aplanadas).
export const CTASKS: CTask[] = [
  {
    id: 'contener',
    label: 'contener',
    methods: () => [
      { name: 'por firewall', pre: ['fw'], subtasks: ['bloquear_fw'] },
      { name: 'por EDR', pre: ['edr', 'encendido'], subtasks: ['aislar_edr'] },
      { name: 'apagando', pre: ['no_critico', 'encendido'], subtasks: ['apagar'] },
    ],
  },
  {
    id: 'preservar',
    label: 'preservar',
    methods: () => [
      { name: 'memoria por EDR', pre: ['encendido', 'edr'], subtasks: ['volcar_memoria'] },
      { name: 'disco', pre: ['apagado'], subtasks: ['copiar_disco'] },
    ],
  },
  {
    id: 'limpiar',
    label: 'limpiar',
    methods: () => [
      { name: 'con firma', pre: ['firma', 'encendido'], subtasks: ['eliminar_malware'] },
      { name: 'reinstalando', pre: ['imagen_limpia'], subtasks: ['reinstalar'] },
    ],
  },
  {
    id: 'credenciales',
    label: 'credenciales',
    methods: () => [
      { name: 'rotar', pre: ['cred_expuestas'], subtasks: ['rotar_credenciales'] },
      { name: 'ya seguras', pre: ['cred_seguras'], subtasks: [] },
    ],
  },
  {
    id: 'restaurar',
    label: 'restaurar',
    methods: (fixed) => (fixed ? [{ name: 'verificar y restaurar', pre: ['copia'], subtasks: ['verificar_copia', 'restaurar_verificada'] }] : [{ name: 'desde la copia', pre: ['copia'], subtasks: ['restaurar_copia'] }]),
  },
  {
    id: 'encender',
    label: 'encender',
    methods: () => [
      { name: 'ya encendido', pre: ['encendido'], subtasks: [] },
      { name: 'arrancar', pre: ['apagado'], subtasks: ['arrancar'] },
    ],
  },
];
export const TAIL = ['reconectar', 'vigilar'];

export function initialState(f: Facts): Set<string> {
  const s = new Set(['comprometido', 'encendido']);
  if (f.edr) s.add('edr');
  if (f.fw) s.add('fw');
  if (f.noCritico) s.add('no_critico');
  if (f.firma) s.add('firma');
  if (f.imagen) s.add('imagen_limpia');
  if (f.copia) s.add('copia');
  if (f.copia && !f.copiaComprometida) s.add('copia_limpia');
  s.add(f.credExpuestas ? 'cred_expuestas' : 'cred_seguras');
  return s;
}

export interface Attempt {
  task: string;
  method: string;
  ok: boolean;
  why: string;
}

export interface HtnResult {
  plan: string[] | null;
  methods: Record<string, string>; // método elegido por tarea en la rama final
  nodes: number;
  backtracks: number;
  attempts: Attempt[]; // métodos probados que fracasaron, en orden
  failAt: { task: string; why: string } | null;
  states: Set<string>[]; // estado tras cada acción del plan (o de la rama fallida)
  failedPlan: string[]; // acciones ejecutadas en la rama más profunda que fracasó
}

const apply = (p: Prim, s: Set<string>) => {
  const n = new Set(s);
  for (const d of p.del) n.delete(d);
  for (const a of p.add) n.add(a);
  return n;
};

/**
 * SHOP sobre la secuencia de tareas compuestas de atender(srv). choice[task] = índice de método forzado, o -1
 * para dejar que SHOP pruebe los métodos en orden con retroceso.
 */
export function shop(f: Facts, choice: Record<string, number>, fixed: boolean): HtnResult {
  let nodes = 0;
  let backtracks = 0;
  const attempts: Attempt[] = [];
  let deepest = { depth: -1, task: '', why: '', plan: [] as string[], states: [] as Set<string>[], methods: {} as Record<string, string> };
  const missing = (pre: string[], s: Set<string>) => pre.filter((p) => !s.has(p));
  let lastFail = { task: '', why: '' }; // el último fallo, para explicar por qué fracasa un método

  const runPrims = (keys: string[], s: Set<string>, plan: string[], states: Set<string>[]): { s: Set<string>; why: string | null } => {
    for (const k of keys) {
      nodes++;
      const p = PRIMS[k];
      const m = missing(p.pre, s);
      if (m.length) return { s, why: `${p.name}: falta ${m.join(', ')}` };
      s = apply(p, s);
      plan.push(p.name);
      states.push(s);
    }
    return { s, why: null };
  };

  const rec = (i: number, s: Set<string>, plan: string[], states: Set<string>[], methods: Record<string, string>): HtnResult | null => {
    if (i === CTASKS.length) {
      const p2 = [...plan];
      const st2 = [...states];
      const r = runPrims(TAIL, s, p2, st2);
      if (r.why) {
        lastFail = { task: 'reconectar', why: r.why };
        if (CTASKS.length > deepest.depth) deepest = { depth: CTASKS.length, task: 'reconectar', why: r.why, plan: p2, states: st2, methods: { ...methods } };
        return null;
      }
      return { plan: p2, methods, nodes, backtracks, attempts, failAt: null, states: st2, failedPlan: [] };
    }
    const t = CTASKS[i];
    nodes++;
    const ms = t.methods(fixed);
    const idxs = choice[t.id] >= 0 && choice[t.id] < ms.length ? [choice[t.id]] : ms.map((_, j) => j);
    let lastWhy = '';
    let descended = false; // algún método aplicable llegó a descomponer lo que venía después
    for (const j of idxs) {
      const m = ms[j];
      const mm = missing(m.pre, s);
      if (mm.length) {
        const w = `método «${m.name}»: falta ${mm.join(', ')}`;
        lastWhy = lastWhy ? `${lastWhy}; ${w}` : w;
        if (idxs.length === 1) attempts.push({ task: t.label, method: m.name, ok: false, why: w });
        continue;
      }
      const p2 = [...plan];
      const st2 = [...states];
      const r = runPrims(m.subtasks, s, p2, st2);
      if (r.why) {
        lastWhy = lastWhy ? `${lastWhy}; ${r.why}` : r.why;
        lastFail = { task: t.label, why: r.why };
        attempts.push({ task: t.label, method: m.name, ok: false, why: r.why });
        if (i > deepest.depth) deepest = { depth: i, task: t.label, why: r.why, plan: p2, states: st2, methods: { ...methods, [t.id]: m.name } };
        if (ms.length > 1) backtracks++;
        continue;
      }
      descended = true;
      const res = rec(i + 1, r.s, p2, st2, { ...methods, [t.id]: m.name });
      if (res) return res;
      if (ms.length > 1) backtracks++;
      attempts.push({ task: t.label, method: m.name, ok: false, why: `después fracasa «${lastFail.task}» (${lastFail.why})` });
    }
    if (i > deepest.depth) deepest = { depth: i, task: t.label, why: lastWhy || 'ningún método aplicable', plan, states, methods };
    // si algún método llegó más abajo, la causa es la de más abajo y no se sobrescribe
    if (!descended) lastFail = { task: t.label, why: lastWhy || 'ningún método aplicable' };
    return null;
  };

  const res = rec(0, initialState(f), [], [], {});
  if (res) return { ...res, nodes, backtracks, attempts };
  return { plan: null, methods: deepest.methods, nodes, backtracks, attempts, failAt: { task: deepest.task, why: deepest.why }, states: deepest.states, failedPlan: deepest.plan };
}
