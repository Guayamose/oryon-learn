import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, Legend, RichText, Player, useStepper, num, r2, useNarrow, useWidth } from '@/widgets/kit';
import { ASIA, TREE10, sampleBN, exactJoint, empiricalMI, exactMI, miMatrix, kruskalMax, skeleton, type BNSpec } from './lib';
import { Edge, nodeFont, type P2 } from './parts';

/*
  Interactivo 5 de m14-l08: construir el árbol de Chow-Liu.
  Pregunta: ¿cómo se elige el mejor árbol, y por qué con pocos datos se equivoca en las aristas débiles?
  Dos mundos explícitos (tablas en lib.ts): un árbol verdadero de 10 variables binarias con aristas fuertes y débiles, y la red
  Asia, cuyo esqueleto tiene un ciclo y no puede ser un árbol. La información mutua es la empírica de n filas muestreadas (semilla
  del conjunto) o la exacta, calculada sobre la conjunta completa (n → ∞). Kruskal de máximo peso examina los pares por MI decreciente
  y acepta el que no cierra ciclo. La log-verosimilitud media del árbol es −Σ Ĥ(X_i) + Σ_{aristas} Î(X_i; X_j) (el teorema de la lección).
*/

const N_VALUES = [20, 50, 100, 300, 1000, 5000];
const INIT = { truth: 'tree', ni: 1, seed: 1, mode: 'emp' };
const OK = 'var(--viz-3)';
const BAD = 'var(--viz-8)';

const entropy = (col: Uint8Array, n: number) => {
  let s = 0;
  for (let t = 0; t < n; t++) s += col[t];
  const p = s / n;
  return (p > 0 ? -p * Math.log(p) : 0) + (p < 1 ? -(1 - p) * Math.log(1 - p) : 0);
};

export default function ChowLiuBuilder({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [truth, setTruth] = useState(INIT.truth);
  const [ni, setNi] = useState(INIT.ni);
  const [seed, setSeed] = useState(INIT.seed);
  const [mode, setMode] = useState(INIT.mode);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(560);

  const spec: BNSpec = truth === 'tree' ? TREE10 : ASIA;
  const d = spec.names.length;
  const n = N_VALUES[ni];
  const trueSkel = useMemo(() => skeleton(spec.parents), [spec]);
  const exact = useMemo(() => {
    const J = exactJoint(spec);
    return miMatrix(d, (i, j) => exactMI(J, d, i, j));
  }, [spec, d]);
  const emp = useMemo(() => {
    const cols = sampleBN(spec, n, seed);
    const H = cols.reduce((s, c) => s + entropy(c, n), 0);
    return { mi: miMatrix(d, (i, j) => empiricalMI(cols[i], cols[j], n)), H };
  }, [spec, d, n, seed]);

  const mi = mode === 'emp' ? emp.mi : exact;
  const steps = useMemo(() => kruskalMax(mi), [mi]);
  const T = steps.length;
  const stepper = useStepper(T, { interval: 900 });
  const t = Math.min(stepper.step, T - 1);
  const cur = steps[t];
  const upto = steps.slice(0, t + 1);
  const accepted = upto.filter((s) => s.accepted);
  const nCorrect = accepted.filter((s) => trueSkel.has(`${s.i}-${s.j}`)).length;
  const final = t === T - 1;
  const maxMI = Math.max(...mi.flat(), 1e-9);
  const sumMI = accepted.reduce((s, e) => s + e.w, 0);
  const possible = Math.min(d - 1, trueSkel.size);
  const loglik = mode === 'emp' ? -emp.H + sumMI : null;

  // geometría
  const W = Math.max(width, 260);
  const wide = !narrow && W >= 540;
  const colW = wide ? Math.floor(W * 0.5) - 6 : W;
  const cs = Math.floor(Math.min((colW - 30) / d, 34));
  const hm = 22 + d * cs + 4;
  const gH = Math.round(Math.min(colW * 0.9, 300));
  const NR = 15;
  const pos: P2[] = spec.pos.map(([x, y]) => [r2(24 + x * (colW - 48)), r2(20 + y * (gH - 40))]);
  const stateOf = (i: number, j: number) => {
    const k = steps.findIndex((s) => s.i === i && s.j === j);
    if (k < 0 || k > t) return 'none';
    return steps[k].accepted ? 'acc' : 'rej';
  };

  return (
    <Widget locale={localeOverride}
      onReset={() => {
        setTruth(INIT.truth);
        setNi(INIT.ni);
        setSeed(INIT.seed);
        setMode(INIT.mode);
        stepper.reset();
      }}
      hint={en ? "Step through with the player: Kruskal examines pairs by decreasing mutual information and keeps those that do not close a cycle. Try few data points (weak edges are lost) and the Asia network (not a tree)." : "Avanza con el reproductor: Kruskal recorre los pares por información mutua decreciente y se queda con el que no cierra un ciclo. Prueba con pocos datos (las aristas débiles se pierden) y con la red Asia (no es un árbol)."}
      controls={
        <>
          <Segmented label={en ? "True world" : "Mundo verdadero"} options={[{ value: 'tree', label: (en ? "10-variable tree" : "Árbol de 10 variables") }, { value: 'asia', label: (en ? "Asia network" : "Red Asia") }]} value={truth} onChange={(v) => { setTruth(v); stepper.reset(); }} />
          <Segmented label={en ? "Mutual information" : "Información mutua"} options={[{ value: 'emp', label: (en ? "Empirical" : "Empírica") }, { value: 'exact', label: (en ? "Exact ($n\\to\\infty$)" : "Exacta ($n\\to\\infty$)") }]} value={mode} onChange={(v) => { setMode(v); stepper.reset(); }} />
          <Slider label={en ? "Data rows, $n$" : "Filas de datos, $n$"} value={ni} min={0} max={N_VALUES.length - 1} step={1} onChange={(v) => { setNi(Math.round(v)); stepper.reset(); }} format={(v) => String(N_VALUES[Math.round(v)])} disabled={mode === 'exact'} />
          <Button onClick={() => { setSeed(seed + 1); stepper.reset(); }}>{en?'Another dataset':'Otro conjunto de datos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Dataset seed" : "Semilla del conjunto"} value={String(seed)} />
          <Readout label={en ? "Pair examined" : "Par examinado"} value={`${spec.labels[cur.i]} ↔ ${spec.labels[cur.j]}`} />
          <Readout label={en ? "Mutual information (nats)" : "Información mutua (nats)"} value={num(cur.w, 4)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Decision" : "Decisión"} value={cur.accepted ? (en?'accepted':'se acepta') : (en?'rejected: closes a cycle':'se rechaza: cierra un ciclo')} color={cur.accepted ? OK : BAD} emphasis />
          <Readout label={en ? "Accepted edges / tree edges" : "Aristas aceptadas / aristas del árbol"} value={`${accepted.length} / ${d - 1}`} />
          <Readout label={en ? "Edges in the true skeleton" : "Aristas que están en el esqueleto verdadero"} value={`${nCorrect} ${en?'of':'de'} ${accepted.length}`} color={OK} />
          <Readout label={en ? "Mutual-information sum of the current forest" : "Suma de información mutua del bosque actual"} value={num(sumMI, 3)} />
          {loglik !== null && <Readout label={en ? "Mean log likelihood of current forest (nats/row)" : "Log-verosimilitud media del bosque actual (nats/fila)"} value={num(loglik, 3)} />}
          {mode === 'emp' && <Readout label={en ? "Typical empirical MI bias without dependence, $1/2n$" : "Sesgo típico de la MI empírica sin dependencia, $1/2n$"} value={num(1 / (2 * n), 4)} />}
          {final && (
            <Callout tone={nCorrect === possible ? 'good' : 'warn'}>
              <RichText
                text={
                  truth === 'asia'
                    ? (en?`The Asia skeleton has ${trueSkel.size} edges and a cycle: a tree fits at most ${possible}. Chow-Liu cannot recover the structure, only the best tree: here it gets ${nCorrect} of ${possible} possible edges.`:`El esqueleto de Asia tiene ${trueSkel.size} aristas y un ciclo: un árbol cabe a lo sumo ${possible}. Chow-Liu no puede recuperar la estructura, solo el mejor árbol: aquí acierta ${nCorrect} de ${possible} posibles.`)
                    : nCorrect === possible
                      ? (en?`Tree recovered: all ${possible} true edges. Lower $n$ until a weak edge disappears.`:`Árbol recuperado: las ${possible} aristas verdaderas. Baja $n$ hasta que alguna arista débil desaparezca.`)
                      : (en?`It gets ${nCorrect} of ${possible} edges. Sampling noise can change mutual-information ordering, particularly for weak edges.`:`Acierta ${nCorrect} de ${possible} aristas. El ruido de muestreo puede cambiar el orden de las informaciones mutuas, especialmente en aristas débiles.`)
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <Player locale={localeOverride} stepper={stepper} label={(s) => `${en?'Pair':'Par'} ${s + 1} ${en?'of':'de'} ${T}`} />
        <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '0.5rem', marginTop: '0.4rem' }}>
          <svg width={colW} height={hm} viewBox={`0 0 ${colW} ${hm}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Heatmap of mutual information between variable pairs" : "Mapa de calor de la información mutua entre pares de variables"}>
            {Array.from({ length: d }, (_, i) => (
              <g key={i}>
                <text x={r2(22 + i * cs + cs / 2)} y={14} textAnchor="middle" fontSize={9} style={{ ...nodeFont, fill: 'var(--ink-3)', fontWeight: 500 }}>
                  {spec.labels[i].slice(0, 3)}
                </text>
                <text x={20} y={r2(22 + i * cs + cs / 2 + 3)} textAnchor="end" fontSize={9} style={{ ...nodeFont, fill: 'var(--ink-3)', fontWeight: 500 }}>
                  {spec.labels[i].slice(0, 3)}
                </text>
              </g>
            ))}
            {Array.from({ length: d }, (_, i) =>
              Array.from({ length: d }, (_, j) => {
                const x = 22 + j * cs;
                const y = 22 + i * cs;
                if (i === j) return <rect key={`${i}-${j}`} x={x + 1} y={y + 1} width={cs - 2} height={cs - 2} fill="var(--surface-3)" opacity={0.5} />;
                const lo = Math.min(i, j);
                const hi = Math.max(i, j);
                const w = mi[i][j];
                const s = stateOf(lo, hi);
                const isCur = cur.i === lo && cur.j === hi;
                return (
                  <g key={`${i}-${j}`}>
                    <rect x={x + 1} y={y + 1} width={cs - 2} height={cs - 2} fill="var(--viz-1)" opacity={r2(0.06 + 0.94 * Math.sqrt(w / maxMI))} />
                    {s !== 'none' && <rect x={x + 1.5} y={y + 1.5} width={cs - 3} height={cs - 3} fill="none" stroke={s === 'acc' ? OK : BAD} strokeWidth={isCur ? 3 : 2} strokeDasharray={s === 'rej' ? '3 2' : undefined} />}
                    {s === 'none' && isCur && <rect x={x + 1.5} y={y + 1.5} width={cs - 3} height={cs - 3} fill="none" stroke="var(--ink)" strokeWidth={2.5} />}
                    {cs >= 24 && (
                      <text x={r2(x + cs / 2)} y={r2(y + cs / 2 + 3)} textAnchor="middle" fontSize={8.5} style={{ ...nodeFont, fill: Math.sqrt(w / maxMI) > 0.55 ? '#fff' : 'var(--ink-2)', fontWeight: 500 }}>
                        {num(w, 2).replace(/^0\./, '.')}
                      </text>
                    )}
                  </g>
                );
              }),
            )}
          </svg>
          <svg width={colW} height={gH} viewBox={`0 0 ${colW} ${gH}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Constructed tree versus true skeleton" : "Árbol construido frente al esqueleto verdadero"}>
            {final &&
              [...trueSkel]
                .filter((k) => !accepted.some((e) => `${e.i}-${e.j}` === k))
                .map((k) => {
                  const [a, b] = k.split('-').map(Number);
                  return <Edge key={`m${k}`} a={pos[a]} b={pos[b]} ra={NR} rb={NR} color="var(--ink-3)" width={1.6} head={0} dashed opacity={0.85} />;
                })}
            {accepted.map((e) => (
              <Edge key={`${e.i}-${e.j}`} a={pos[e.i]} b={pos[e.j]} ra={NR} rb={NR} color={trueSkel.has(`${e.i}-${e.j}`) ? OK : BAD} width={e === cur ? 3.4 : 2.4} head={0} />
            ))}
            {pos.map((p, i) => (
              <g key={i}>
                <circle cx={p[0]} cy={p[1]} r={NR} fill="var(--surface)" stroke="var(--ink-3)" strokeWidth={1.5} />
                <text x={p[0]} y={r2(p[1] + 3)} textAnchor="middle" fontSize={spec.labels[i].length > 4 ? 8 : 10} style={{ ...nodeFont, fill: 'var(--ink)' }}>
                  {spec.labels[i]}
                </text>
              </g>
            ))}
          </svg>
        </div>
        <Legend
          items={[
            { label: (en ? "tree edge in the true skeleton" : "arista del árbol que está en el esqueleto verdadero"), color: OK, kind: 'line' },
            { label: (en ? "tree edge not in the true skeleton" : "arista del árbol que no está"), color: BAD, kind: 'line' },
            { label: (en ? "true edge missing from tree (at the end)" : "arista verdadera ausente del árbol (al final)"), color: 'var(--ink-3)', kind: 'dash' },
            { label: (en ? "cell: mutual information (darker means more)" : "celda: información mutua (más oscura, más)"), color: 'var(--viz-1)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
