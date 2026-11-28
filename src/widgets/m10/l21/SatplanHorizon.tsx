import { useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, Legend, RichText, useWidth, useNarrow, r2, VIZ, fmtCount } from '@/widgets/kit';
import DATA from './satplan-data.json';

/*
  Interactivo 2 de m10-l21: buscando el horizonte.
  Pregunta: ¿qué dice el solver para cada horizonte T, qué plan se decodifica y qué se rompe si quitas los
  axiomas de marco o las exclusiones?
  Datos: satplan-data.json, generado con las funciones del laboratorio 1 de la lección (clase Codificacion,
  el CDCL propio y valida) sobre la instancia REPARTO (dos camiones en D; p1 de A a B, p2 de D a B, p3 de C a B),
  para T = 0..10, cuatro semánticas y con o sin axiomas de marco. Los mínimos de acciones por horizonte se
  calcularon con la codificación de cardinalidad del laboratorio 3.
*/

type Fila = { T: number; vars: number; clausulas: number; sat: boolean; conflictos: number; plan?: string[][]; estados?: string[][]; valido?: boolean; motivo?: string; nacc?: number };
const D = DATA as unknown as { atomos: number; acciones: number; modos: Record<string, Fila[]>; min_acciones: Record<string, number> };

type Sem = 'secuencial' | 'todos' | 'existe' | 'ninguna';
const SEMS: { value: Sem; label: string }[] = [
  { value: 'secuencial', label: 'secuencial' },
  { value: 'todos', label: '∀-paso' },
  { value: 'existe', label: '∃-paso' },
  { value: 'ninguna', label: 'sin exclusiones' },
];
const OBJ = ['c1', 'c2', 'p1', 'p2', 'p3'];
const PCOL: Record<string, string> = { p1: VIZ(1), p2: VIZ(3), p3: VIZ(7) };
const OPT_SEQ = 9;

const parse = (a: string) => {
  const m = /^(\w+)\((.*)\)$/.exec(a)!;
  return { op: m[1], args: m[2].split(',') };
};
const camionDe = (a: string) => {
  const { op, args } = parse(a);
  return op === 'conducir' ? args[0] : args[1];
};
const chip = (a: string) => {
  const { op, args } = parse(a);
  if (op === 'cargar') return `↑${args[0]}`;
  if (op === 'descargar') return `↓${args[0]}`;
  return `${args[1]}→${args[2]}`;
};
const mencionaA = (a: string, o: string) => parse(a).args.includes(o);

function posiciones(estado: string[], o: string): string[] {
  const out: string[] = [];
  for (const f of estado) {
    const { op, args } = parse(f);
    if (args[0] !== o) continue;
    out.push(op === 'en' ? args[1] : args[1]);
  }
  return out;
}

export default function SatplanHorizon({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [sem, setSem] = useState<Sem>('todos');
  const [marco, setMarco] = useState(true);
  const [T, setT] = useState(5);
  const [ref, width] = useWidth<HTMLDivElement>(700, 300);
  const narrow = useNarrow();

  const filas = D.modos[`${sem}|${marco ? 1 : 0}`];
  const f = filas[T];
  const Tmin = filas.find((x) => x.sat)?.T ?? null;
  const reset = () => {
    setSem('todos');
    setMarco(true);
    setT(5);
  };

  // pasos inválidos según la validación (el motivo empieza por «paso k:»)
  const pasoMalo = f.sat && !f.valido && f.motivo?.startsWith('paso') ? Number(/paso (\d+)/.exec(f.motivo)![1]) : -1;

  /* ---------- geometría ---------- */
  const labW = narrow ? 26 : 34;
  const nInst = Math.max(T, 1) + 1;
  const colW = (width - labW - 4) / nInst;
  const xi = (t: number) => r2(labW + (t + 0.5) * colW); // instante t
  const xs = (t: number) => r2(labW + (t + 1) * colW); // paso t (entre t y t+1)
  const fs = narrow ? 9.5 : 11;
  const chipH = narrow ? 15 : 17;

  // carriles del Gantt: acciones de cada camión en cada paso
  const carril = (c: string) => (f.plan ?? []).map((paso) => paso.filter((a) => camionDe(a) === c));
  const altura = (c: string) => Math.max(1, ...carril(c).map((p) => p.length)) * (chipH + 2) + 6;
  const stripH = narrow ? 34 : 38;
  const gTop = stripH + 22;
  const hC1 = altura('c1');
  const hC2 = altura('c2');
  const sTop = gTop + hC1 + hC2 + 18;
  const rowH = narrow ? 19 : 21;
  const H = sTop + OBJ.length * rowH + 6;

  const stripW = (width - labW - 4) / 11;

  const estado = (t: number) => f.estados?.[t] ?? [];

  const resumen = (() => {
    if (en) {
      if (!f.sat) return { tone: 'info' as const, text: `Unsatisfiable: no ${T}-step plan exists under this semantics. The solver proves this with ${fmtCount(f.conflictos)} conflicts.` };
      if (!marco) return { tone: 'warn' as const, text: `Without frame axioms, the formula is satisfiable already at $T = ${Tmin}$ and the solver returns a “plan” of ${f.nacc} actions. Atoms change without an explaining action (red cells): a package is in two places or none, or moves by itself.` };
      if (!f.valido) return { tone: 'warn' as const, text: `A model exists, but the plan is invalid. ${(f.motivo ?? '').replace(/^paso (\d+):/, (_m, k) => `At step ${k},`).replace(' y ', ' and ').replace(' interfieren', ' interfere').replace('no alcanza la meta', 'the goal is not reached')}: without mutex clauses, a truck can depart for two places at once.` };
      if (sem === 'secuencial') return { tone: 'good' as const, text: `Sequential plan of ${f.nacc} actions. $T = ${Tmin}$ is the minimum horizon: the sequential optimum is ${OPT_SEQ} actions.` };
      if (T === Tmin) return { tone: 'good' as const, text: `Minimum horizon: $T = ${T}$. The plan has ${f.nacc} actions, and at this horizon no plan has fewer than ${D.min_acciones[sem]}, more than the ${OPT_SEQ} of the sequential optimum.` };
      return { tone: 'info' as const, text: `With more horizon than needed the solver minimizes nothing: ${f.nacc} actions, several of them unnecessary.` };
    }
    if (!f.sat) return { tone: 'info' as const, text: `Insatisfacible: no hay plan de ${T} pasos con esta semántica. El solver lo demuestra con ${fmtCount(f.conflictos)} conflictos.` };
    if (!marco) return { tone: 'warn' as const, text: `Sin axiomas de marco, la fórmula ya es satisfacible con $T = ${Tmin}$ y el solver devuelve un «plan» de ${f.nacc} acciones. Los átomos cambian sin que ninguna acción lo explique (casillas en rojo): un paquete está en dos sitios o en ninguno, o se mueve solo.` };
    if (!f.valido) return { tone: 'warn' as const, text: `El modelo existe, pero el plan no es válido. ${f.motivo!.replace(/^paso (\d+):/, (_m, k) => `En el paso ${k},`)}: sin cláusulas de exclusión, un camión puede salir hacia dos sitios a la vez.` };
    if (sem === 'secuencial') return { tone: 'good' as const, text: `Plan secuencial de ${f.nacc} acciones. $T = ${Tmin}$ es el horizonte mínimo: el óptimo secuencial es ${OPT_SEQ} acciones.` };
    if (T === Tmin) return { tone: 'good' as const, text: `Horizonte mínimo: $T = ${T}$. El plan tiene ${f.nacc} acciones, y a este horizonte ningún plan tiene menos de ${D.min_acciones[sem]}, más que las ${OPT_SEQ} del óptimo secuencial.` };
    return { tone: 'info' as const, text: `Con más horizonte del necesario el solver no minimiza nada: ${f.nacc} acciones, varias de ellas inútiles.` };
  })();

  const Chip = ({ a, x, y }: { a: string; x: number; y: number }) => {
    const { op, args } = parse(a);
    const col = op === 'conducir' ? 'var(--ink-2)' : PCOL[args[0]];
    const malo = pasoMalo >= 0 && (f.plan?.[pasoMalo] ?? []).includes(a);
    const w = Math.min(colW - 3, narrow ? 30 : 44);
    return (
      <g>
        <rect x={r2(x - w / 2)} y={r2(y)} width={r2(w)} height={chipH} rx={3} fill={`color-mix(in srgb, ${malo ? VIZ(8) : col} 18%, var(--surface))`} stroke={malo ? VIZ(8) : col} strokeWidth={malo ? 2 : 1.2} />
        <text x={x} y={r2(y + chipH / 2 + fs / 2 - 1.5)} textAnchor="middle" style={{ font: `600 ${fs}px var(--font-sans)`, fill: 'var(--ink)' }}>
          {chip(a)}
        </text>
        <title>{a}</title>
      </g>
    );
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Adjust the horizon $T$ (or select a cell in the strip), change the parallelism semantics, and remove frame axioms or exclusions to see what breaks.' : 'Mueve el horizonte $T$ (o toca una casilla de la tira), cambia la semántica de paralelismo y quita los axiomas de marco o las exclusiones para ver qué se rompe.'}
      controls={
        <>
          <Slider label={en ? 'Horizon $T$' : 'Horizonte $T$'} value={T} min={0} max={10} step={1} onChange={(v) => setT(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Segmented label={en ? 'Semantics' : 'Semántica'} value={sem} options={en ? SEMS.map((s) => ({ ...s, label: s.value === 'secuencial' ? 'sequential' : s.value === 'ninguna' ? 'no exclusions' : s.label })) : SEMS} onChange={setSem} />
          <Toggle label={en ? 'Explanatory frame axioms' : 'Axiomas de marco explicativos'} checked={marco} onChange={setMarco} />
        </>
      }
      readouts={
        <>
          <Readout label="Variables" value={fmtCount(f.vars)} />
          <Readout label={en ? 'Clauses' : 'Cláusulas'} value={fmtCount(f.clausulas)} />
          <Readout label={en ? 'Result' : 'Resultado'} value={f.sat ? (en ? 'satisfiable' : 'satisfacible') : (en ? 'unsatisfiable' : 'insatisfacible')} emphasis />
          <Readout label={en ? 'CDCL conflicts' : 'Conflictos del CDCL'} value={fmtCount(f.conflictos)} />
          {f.sat && <Readout label={en ? 'Actions in plan' : 'Acciones en el plan'} value={`${f.nacc} (${en ? 'sequential optimum' : 'óptimo secuencial'}: ${OPT_SEQ})`} />}
          <Callout tone={resumen.tone}>
            <RichText text={resumen.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block' }} role="img" aria-label={en ? `Solver results by horizon and decoded plan for T = ${T}` : `Resultado del solver por horizonte y plan decodificado para T = ${T}`}>
          {/* tira de resultados por horizonte */}
          <text x={0} y={stripH / 2 + 4} style={{ font: `600 ${fs}px var(--font-sans)`, fill: 'var(--ink-2)' }}>T</text>
          {filas.map((x) => {
            const cx = labW + x.T * stripW;
            const on = x.T === T;
            const col = x.sat ? (marco && (x.valido ?? false) ? 'var(--status-good)' : VIZ(8)) : 'var(--ink-3)';
            return (
              <g key={x.T} style={{ cursor: 'pointer' }} role="button" tabIndex={0} aria-label={`${en ? 'Horizon' : 'Horizonte'} ${x.T}: ${x.sat ? 'SAT' : 'UNSAT'}`} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setT(x.T); } }} onClick={() => setT(x.T)}>
                <rect x={r2(cx + 1)} y={2} width={r2(stripW - 2)} height={stripH - 4} rx={4} fill={`color-mix(in srgb, ${col} ${on ? 34 : 14}%, var(--surface))`} stroke={on ? 'var(--ink)' : col} strokeWidth={on ? 2 : 1} />
                <text x={r2(cx + stripW / 2)} y={narrow ? 15 : 17} textAnchor="middle" style={{ font: `700 ${fs}px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {x.T}
                </text>
                <text x={r2(cx + stripW / 2)} y={narrow ? 27 : 30} textAnchor="middle" style={{ font: `${narrow ? 8 : 9.5}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
                  {narrow ? (x.sat ? '✓' : '✗') : x.sat ? 'SAT' : 'UNSAT'}
                </text>
              </g>
            );
          })}
          {/* rejilla de instantes */}
          {Array.from({ length: T + 1 }, (_, t) => (
            <g key={`i${t}`}>
              <line x1={xi(t)} x2={xi(t)} y1={gTop - 4} y2={H - 4} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={xi(t)} y={gTop - 8} textAnchor="middle" style={{ font: `${fs}px var(--font-sans)`, fill: 'var(--viz-text)' }}>
                {t}
              </text>
            </g>
          ))}
          {/* Gantt por camión */}
          {(['c1', 'c2'] as const).map((c, ci) => {
            const top = gTop + (ci === 0 ? 0 : hC1);
            return (
              <g key={c}>
                <rect x={labW} y={r2(top)} width={r2(width - labW - 4)} height={r2((ci === 0 ? hC1 : hC2) - 2)} fill="var(--surface-2)" opacity={0.6} />
                <text x={0} y={r2(top + 14)} style={{ font: `700 ${fs}px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {c}
                </text>
                {carril(c).map((acts, t) => acts.map((a, j) => <Chip key={`${t}-${a}`} a={a} x={xs(t)} y={r2(top + 3 + j * (chipH + 2))} />))}
              </g>
            );
          })}
          {/* posiciones de cada objeto en cada instante */}
          {f.sat &&
            OBJ.map((o, r) => {
              const y = sTop + r * rowH;
              return (
                <g key={o}>
                  <text x={0} y={r2(y + rowH / 2 + 4)} style={{ font: `700 ${fs}px var(--font-sans)`, fill: PCOL[o] ?? 'var(--ink)' }}>
                    {o}
                  </text>
                  {Array.from({ length: T + 1 }, (_, t) => {
                    const p = posiciones(estado(t), o);
                    const prev = t > 0 ? posiciones(estado(t - 1), o) : null;
                    const imposible = p.length !== 1;
                    const cambio = prev !== null && p.join('+') !== prev.join('+');
                    const explicado = !cambio || (f.plan?.[t - 1] ?? []).some((a) => mencionaA(a, o));
                    const malo = imposible || !explicado;
                    const w = Math.min(colW - 4, narrow ? 30 : 40);
                    return (
                      <g key={t}>
                        <rect x={r2(xi(t) - w / 2)} y={r2(y + 2)} width={r2(w)} height={rowH - 4} rx={3} fill={malo ? `color-mix(in srgb, ${VIZ(8)} 18%, var(--surface))` : cambio ? 'color-mix(in srgb, var(--accent) 12%, var(--surface))' : 'var(--surface)'} stroke={malo ? VIZ(8) : 'var(--line)'} strokeWidth={malo ? 1.8 : 1} />
                        <text x={xi(t)} y={r2(y + rowH / 2 + fs / 2 - 1.5)} textAnchor="middle" style={{ font: `${p.length > 1 ? 9 : fs}px var(--font-sans)`, fill: 'var(--ink)' }}>
                          {p.length ? p.join('+') : '∅'}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          {!f.sat && (
            <text x={r2(labW + (width - labW) / 2)} y={r2(sTop + 2 * rowH)} textAnchor="middle" style={{ font: `${fs + 1}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
              {en ? 'no model: no plan to decode' : 'sin modelo: no hay plan que decodificar'}
            </text>
          )}
        </svg>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: en ? '↑p load, ↓p unload, X→Y drive' : '↑p cargar, ↓p descargar, X→Y conducir', color: 'var(--ink-2)', kind: 'area' },
              { label: 'p1', color: VIZ(1), kind: 'area' },
              { label: 'p2', color: VIZ(3), kind: 'area' },
              { label: 'p3', color: VIZ(7), kind: 'area' },
              { label: en ? 'inconsistent or unexplained' : 'inconsistente o sin causa', color: VIZ(8), kind: 'area' },
            ]}
          />
        </div>
        <div style={{ font: '0.74rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.2rem' }}>
          {en ? 'Top: solver answer for each horizon. Middle: each truck’s actions at each step. Bottom: location of each object at each instant (cX: inside truck X).' : 'Arriba, la respuesta del solver para cada horizonte. En medio, las acciones de cada camión en cada paso. Abajo, dónde está cada objeto en cada instante (cX: dentro del camión X).'}
        </div>
      </div>
    </Widget>
  );
}
