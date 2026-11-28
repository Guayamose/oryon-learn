import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, Legend, RichText, Player, useStepper, rng, num, r2, useNarrow, useWidth } from '@/widgets/kit';
import { ASIA, sampleBN, makeScorer, hillClimb, applyMove, cpdag, shd, type ScoreKind, type Move } from './lib';
import { Edge, nodeFont, type P2 } from './parts';

/*
  Interactivo 4 de m14-l08: búsqueda local de estructura.
  Pregunta: ¿qué hace el ascenso de colina sobre DAG con BIC o BDeu, qué son los empates y por qué a veces se queda atascado?
  Datos: n filas muestreadas de la red Asia (tablas explícitas en lib.ts: Lauritzen y Spiegelhalter, 1988, en la versión de bnlearn);
  la semilla es la del conjunto. Movimientos: añadir, quitar o invertir una arista sin crear ciclos. En cada paso se aplica el de mayor
  mejora de puntuación; los candidatos cuya mejora coincide (tolerancia 1e-6) forman un empate y gana el primero según el orden de
  enumeración de las variables, que el lector controla. El SHD se mide entre CPDAG (clases de equivalencia de Markov).
*/

const N_VALUES = [100, 300, 1000, 3000, 10000];
const INIT = { ni: 3, seed: 1, kind: 'bic' as ScoreKind, order: 'topo' };
const OK = 'var(--viz-3)';
const WRONG = 'var(--viz-2)';
const EXTRA = 'var(--viz-8)';

const orderOf = (o: string, seed: number): number[] => {
  const base = [0, 1, 2, 3, 4, 5, 6, 7];
  if (o === 'topo') return base;
  if (o === 'rev') return [...base].reverse();
  const r = rng(seed * 7919 + 13);
  const a = [...base];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r.uniform() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const moveText = (m: Move, en = false) => {
  const A = ASIA.labels[m.a];
  const B = ASIA.labels[m.b];
  return m.op === 'add' ? `${en?'add':'añadir'} ${A} → ${B}` : m.op === 'del' ? `${en?'remove':'quitar'} ${A} → ${B}` : `${en?'reverse':'invertir'} ${A} → ${B}`;
};

const truthC = cpdag(ASIA.parents);

export default function StructureHillClimb({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [ni, setNi] = useState(INIT.ni);
  const [seed, setSeed] = useState(INIT.seed);
  const [kind, setKind] = useState<ScoreKind>(INIT.kind);
  const [order, setOrder] = useState(INIT.order);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(560);
  const n = N_VALUES[ni];

  const run = useMemo(() => {
    const cols = sampleBN(ASIA, n, seed);
    const score = makeScorer(cols, n, kind, 1);
    const steps = hillClimb(8, score, orderOf(order, seed));
    const trueTotal = ASIA.parents.reduce((s, ps, i) => s + score(i, ps), 0);
    const emptyTotal = steps[0].total;
    return { steps, trueTotal, emptyTotal };
  }, [n, seed, kind, order]);

  const T = run.steps.length;
  const stepper = useStepper(T, { interval: 1100 });
  const t = Math.min(stepper.step, T - 1);
  const st = run.steps[t];
  const final = t === T - 1;
  const dist = shd(st.parents, ASIA.parents);

  // geometría
  const W = Math.max(width, 260);
  const wide = !narrow && W >= 540;
  const colW = wide ? Math.floor(W * 0.5) - 6 : W;
  const gH = Math.round(Math.min(colW * 0.78, 280));
  const NR = 17;
  const pos: P2[] = ASIA.pos.map(([x, y]) => [r2(26 + x * (colW - 52)), r2(22 + y * (gH - 44))]);

  const status = (a: number, b: number): 'ok' | 'wrong' | 'extra' => {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const ts = truthC[lo][hi];
    if (ts === 0) return 'extra';
    if (ts === 3) return 'ok';
    const truthDirIsLoHi = ts === 1;
    return (a === lo) === truthDirIsLoHi ? 'ok' : 'wrong';
  };
  const learnedSkel = new Set<string>();
  st.parents.forEach((ps, b) => ps.forEach((a) => learnedSkel.add(`${Math.min(a, b)}-${Math.max(a, b)}`)));
  const missing: [number, number][] = [];
  for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) if (truthC[a][b] !== 0 && !learnedSkel.has(`${a}-${b}`)) missing.push([a, b]);
  let nOk = 0;
  let nWrong = 0;
  let nExtra = 0;
  st.parents.forEach((ps, b) =>
    ps.forEach((a) => {
      const s = status(a, b);
      if (s === 'ok') nOk++;
      else if (s === 'wrong') nWrong++;
      else nExtra++;
    }),
  );

  // equivalencia de los empates
  const chosen = st.chosen >= 0 ? st.cands[st.chosen] : null;
  const chosenC = chosen ? JSON.stringify(cpdag(applyMove(st.parents, chosen.move))) : '';
  const candInfo = st.cands.map((c) => (c.tied && chosen ? JSON.stringify(cpdag(applyMove(st.parents, c.move))) === chosenC : false));

  // curva de puntuación
  const cH = 120;
  const cl = 44;
  const cw = Math.max(W - cl - 14, 100);
  const scores = run.steps.map((s) => s.total);
  const lo = Math.min(...scores, run.trueTotal);
  const hi = Math.max(...scores, run.trueTotal);
  const yS = (v: number) => r2(8 + (1 - (v - lo) / (hi - lo || 1)) * (cH - 30));
  const xS = (i: number) => r2(cl + (T === 1 ? 0 : (i / (T - 1)) * cw));

  return (
    <Widget locale={localeOverride}
      onReset={() => {
        setNi(INIT.ni);
        setSeed(INIT.seed);
        setKind(INIT.kind);
        setOrder(INIT.order);
        stepper.reset();
      }}
      hint={en ? "Step through with the player. Compare with the true structure (green: correct edge; orange: orientation contrary to the equivalence class; red: extra; dashed gray: missing). Change variable order to decide tie-breaking." : "Avanza paso a paso con el reproductor. Compara con la estructura verdadera (verde: arista correcta; naranja: orientación contraria a la de la clase de equivalencia; rojo: sobra; gris discontinuo: falta). Cambia el orden de las variables: decide quién gana los empates."}
      controls={
        <>
          <Slider label={en ? "Data rows, $n$" : "Filas de datos, $n$"} value={ni} min={0} max={N_VALUES.length - 1} step={1} onChange={(v) => { setNi(Math.round(v)); stepper.reset(); }} format={(v) => String(N_VALUES[Math.round(v)])} />
          <Segmented label={en ? "Score" : "Puntuación"} options={[{ value: 'bic', label: 'BIC' }, { value: 'bdeu', label: 'BDeu, $\\alpha = 1$' }]} value={kind} onChange={(v) => { setKind(v as ScoreKind); stepper.reset(); }} />
          <Segmented label={en ? "Column order (breaks ties)" : "Orden de las columnas (decide los empates)"} options={[{ value: 'topo', label: (en ? "Topological" : "Topológico") }, { value: 'rev', label: (en ? "Reverse" : "Inverso") }, { value: 'shuf', label: (en ? "Shuffled" : "Mezclado") }]} value={order} onChange={(v) => { setOrder(v); stepper.reset(); }} />
          <Button onClick={() => { setSeed(seed + 1); stepper.reset(); }}>{en?'Another dataset':'Otro conjunto de datos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Dataset seed" : "Semilla del conjunto"} value={String(seed)} />
          <Readout label={en ? "Step" : "Paso"} value={`${t} ${en?'of':'de'} ${T - 1}`} />
          <Readout label={en ? "Last move" : "Último movimiento"} value={st.move ? moveText(st.move,en) : (en?'empty structure':'estructura vacía')} />
          <Readout label={en ? "Score improvement" : "Mejora de la puntuación"} value={st.move ? `+${num(st.delta, 1)}` : '0'} emphasis />
          <Readout label={en ? "Structure score" : "Puntuación de la estructura"} value={num(st.total, 1)} color="var(--viz-1)" />
          <Readout label={en ? "True structure score" : "Puntuación de la estructura verdadera"} value={num(run.trueTotal, 1)} color="var(--ink-2)" />
          <Readout label={en ? "SHD to true class (CPDAG)" : "SHD a la clase verdadera (CPDAG)"} value={String(dist)} emphasis color="var(--viz-5)" />
          <Readout label={en ? "Edges: correct / reversed / extra / missing" : "Aristas: correctas / contrarias / sobran / faltan"} value={`${nOk} / ${nWrong} / ${nExtra} / ${missing.length}`} />
          {final && (
            <Callout tone={dist === 0 ? 'good' : 'warn'}>
              <RichText
                text={
                  dist === 0
                    ? (en?'Local optimum: no move improves the score. You have recovered the exact true equivalence class.':'Óptimo local: ningún movimiento mejora. Has recuperado exactamente la clase de equivalencia verdadera.')
                    : run.steps[T - 1].total < run.trueTotal - 1e-6
                      ? (en?'Local optimum below the true structure: its score is higher, but no single-edge move reaches it. Try another order or more rows.':'Óptimo local por debajo de la estructura verdadera: la puntuación de esta es mayor, pero ningún movimiento de una arista llega a ella. Prueba otro orden o más filas.')
                      : (en?'Local optimum: no move improves the score. Its score is at least that of the true structure in this sample; that does not prove the learned structure is true.':'Óptimo local: ningún movimiento mejora. Su puntuación no es menor que la de la estructura verdadera en esta muestra; eso no prueba que la estructura aprendida sea verdadera.')
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <Player locale={localeOverride} stepper={stepper} label={(s) => `${en?'Step':'Paso'} ${s} ${en?'of':'de'} ${T - 1}`} />
        <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '0.5rem', marginTop: '0.4rem' }}>
          <svg width={colW} height={gH} viewBox={`0 0 ${colW} ${gH}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Learned versus true structure" : "Estructura aprendida frente a la verdadera"}>
            {missing.map(([a, b]) => (
              <Edge key={`m${a}-${b}`} a={pos[a]} b={pos[b]} ra={NR} rb={NR} color="var(--ink-3)" width={1.5} head={0} dashed opacity={0.8} />
            ))}
            {st.parents.map((ps, b) =>
              ps.map((a) => {
                const s = status(a, b);
                return <Edge key={`${a}-${b}`} a={pos[a]} b={pos[b]} ra={NR} rb={NR} color={s === 'ok' ? OK : s === 'wrong' ? WRONG : EXTRA} width={2.2} head={7} />;
              }),
            )}
            {pos.map((p, i) => (
              <g key={i}>
                <circle cx={p[0]} cy={p[1]} r={NR} fill="var(--surface)" stroke="var(--ink-3)" strokeWidth={1.5} />
                <text x={p[0]} y={r2(p[1] + 3)} textAnchor="middle" fontSize={8.5} style={{ ...nodeFont, fill: 'var(--ink)' }}>
                  {ASIA.labels[i]}
                </text>
              </g>
            ))}
          </svg>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.1rem' }}>
              <RichText text={final ? (en?'No improving candidates: finished':'Sin candidatos que mejoren: fin') : (en?`Best candidates from this state (${st.nTied > 1 ? `${st.nTied} tied` : 'no ties'})`:`Mejores candidatos desde este estado (${st.nTied > 1 ? `${st.nTied} empatan` : 'sin empate'})`)} />
            </div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.15rem' }}>
              {st.cands.slice(0, 6).map((c, i) => (
                <li
                  key={i}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) auto',
                    gap: '0.4rem',
                    alignItems: 'center',
                    padding: '0.15rem 0.4rem',
                    borderRadius: 6,
                    background: i === st.chosen ? 'color-mix(in srgb, var(--viz-5) 14%, transparent)' : 'transparent',
                    border: i === st.chosen ? '1px solid var(--viz-5)' : '1px solid transparent',
                    font: `${i === st.chosen ? 600 : 500} 0.76rem var(--font-sans)`,
                    color: c.delta > 0 ? 'var(--ink)' : 'var(--ink-3)',
                  }}
                >
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {i === st.chosen ? '▶ ' : ''}
                    {moveText(c.move,en)}
                    {c.tied ? (candInfo[i] ? (en?' · equivalent':' · equivalente') : (en?' · tie':' · empate')) : ''}
                  </span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{c.delta >= 0 ? '+' : '−'}{num(Math.abs(c.delta), 1)}</span>
                </li>
              ))}
            </ul>
            {st.nTied > 1 && (
              <div style={{ font: '500 0.74rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0.1rem 0' }}>
                <RichText text={en ? "“Equivalent”: the resulting graph is in the same Markov class as the chosen graph, so its score matches exactly. The first in column order wins." : "«Equivalente»: el grafo resultante está en la misma clase de Markov que el elegido, así que su puntuación coincide exactamente. Gana el primero en el orden de las columnas."} />
              </div>
            )}
          </div>
        </div>
        <svg width={W} height={cH} viewBox={`0 0 ${W} ${cH}`} style={{ display: 'block', width: '100%', height: 'auto', marginTop: '0.4rem' }} role="img" aria-label={en ? "Score throughout the search" : "Puntuación a lo largo de la búsqueda"}>
          <line x1={cl} y1={yS(run.trueTotal)} x2={cl + cw} y2={yS(run.trueTotal)} stroke="var(--ink-2)" strokeDasharray="4 3" />
          <text x={cl + cw} y={r2(yS(run.trueTotal) - 4)} textAnchor="end" fontSize={10} style={{ ...nodeFont, fill: 'var(--ink-2)', fontWeight: 500 }}>
            {en?'true structure':'estructura verdadera'}
          </text>
          <polyline points={scores.map((v, i) => `${xS(i)},${yS(v)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
          {scores.map((v, i) => (
            <circle key={i} cx={xS(i)} cy={yS(v)} r={i === t ? 5 : 2.5} fill={i === t ? 'var(--viz-5)' : 'var(--viz-1)'} />
          ))}
          <text x={4} y={14} fontSize={10} style={{ ...nodeFont, fill: 'var(--ink-3)', fontWeight: 500 }}>{num(hi, 0)}</text>
          <text x={4} y={cH - 24} fontSize={10} style={{ ...nodeFont, fill: 'var(--ink-3)', fontWeight: 500 }}>{num(lo, 0)}</text>
          <text x={cl} y={cH - 6} fontSize={10.5} style={{ ...nodeFont, fill: 'var(--ink-3)', fontWeight: 500 }}>{en?'search step (total structure score)':'paso de la búsqueda (puntuación total de la estructura)'}</text>
        </svg>
        <Legend
          items={[
            { label: (en ? "correct edge" : "arista correcta"), color: OK, kind: 'line' },
            { label: (en ? "orientation contrary to true class" : "orientación contraria a la clase verdadera"), color: WRONG, kind: 'line' },
            { label: (en ? "extra edge" : "arista que sobra"), color: EXTRA, kind: 'line' },
            { label: (en ? "missing true edge" : "arista verdadera que falta"), color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
