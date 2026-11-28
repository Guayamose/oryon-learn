import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Player, useStepper } from '@/widgets/kit';
import { useNarrow, useWidth, rng, SvgText, panelTitle } from './lib';

/*
  Interactivo 6 de m11-l19: EFB, agrupar variables exclusivas coloreando un grafo.
  Pregunta: ¿cómo se convierten muchas variables dispersas en pocas columnas densas sin perder los cortes, y qué
  cuesta tolerar algún conflicto?
  Modelo explícito: 18 filas y 8 variables binarias generadas con rng(5): A1..A4 son el one-hot de una categórica de
  4 niveles equiprobables (exactamente una vale 1 en cada fila); B1..B3 son las indicadoras de otra categórica de 4
  niveles con uno de referencia (como mucho una vale 1); C vale 1 con probabilidad 0.25 en cada fila, de forma
  independiente. Grafo de conflictos: una arista entre dos variables con el número de filas en que ambas son no nulas.
  Algoritmo 3 del artículo de LightGBM (voraz): se ordenan las variables por grado (con empates, por número de no
  nulos) y cada una entra en el primer grupo cuyos conflictos acumulados más los suyos con el grupo no superan K, o
  abre un grupo nuevo. Algoritmo 4: dentro de un grupo, la variable j-ésima se desplaza j posiciones, de modo que el
  valor fusionado identifica qué variable era no nula; en una fila con conflicto gana la última variable del grupo.
*/

const ROWS = 18;
const NAMES = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'C'];
const F = NAMES.length;
const PALETTE = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-8)'];

const M: number[][] = (() => {
  const r = rng(5);
  return Array.from({ length: ROWS }, () => {
    const row = new Array(F).fill(0);
    row[Math.floor(r.uniform() * 4)] = 1;
    const b = Math.floor(r.uniform() * 4);
    if (b > 0) row[3 + b] = 1;
    if (r.uniform() < 0.25) row[7] = 1;
    return row;
  });
})();

const CONF: number[][] = Array.from({ length: F }, (_, i) => Array.from({ length: F }, (_, j) => (i === j ? 0 : M.reduce((s, row) => s + (row[i] && row[j] ? 1 : 0), 0))));
const NNZ = Array.from({ length: F }, (_, j) => M.reduce((s, row) => s + row[j], 0));
const DEG = CONF.map((row) => row.filter((c) => c > 0).length);
const ORDER = Array.from({ length: F }, (_, j) => j).sort((i, j) => DEG[j] - DEG[i] || NNZ[j] - NNZ[i] || i - j);

function bundle(K: number) {
  const bundles: number[][] = [];
  const conflicts: number[] = [];
  const trace: { f: number; to: number; cnt: number }[] = [];
  for (const f of ORDER) {
    let placed = -1;
    let cntUsed = 0;
    for (let b = 0; b < bundles.length; b++) {
      // filas en que f y algún miembro del grupo son no nulos a la vez
      const cnt = M.reduce((s, row) => s + (row[f] && bundles[b].some((g) => row[g]) ? 1 : 0), 0);
      if (cnt + conflicts[b] <= K) {
        bundles[b].push(f);
        conflicts[b] += cnt;
        placed = b;
        cntUsed = cnt;
        break;
      }
    }
    if (placed < 0) {
      bundles.push([f]);
      conflicts.push(0);
      placed = bundles.length - 1;
    }
    trace.push({ f, to: placed, cnt: cntUsed });
  }
  return { bundles, conflicts, trace };
}

export default function FeatureBundling({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, wpx] = useWidth<HTMLDivElement>(640, 260);
  const [K, setK] = useState(0);
  const stepper = useStepper(F + 1, { interval: 700, startAtEnd: true });
  const s = stepper.step;
  const res = useMemo(() => bundle(K), [K]);

  // estado tras s pasos
  const groupOf = new Array(F).fill(-1);
  res.trace.slice(0, s).forEach((t) => (groupOf[t.f] = t.to));
  const nB = Math.max(0, ...groupOf.map((g) => g + 1));
  const cur = s > 0 ? res.trace[s - 1] : null;
  const done = s >= F;

  // valor fusionado de cada fila en cada grupo (algoritmo 4 con variables binarias: desplazamiento = posición)
  const merged = res.bundles.map((bm) =>
    M.map((row) => {
      let v = 0;
      let hits = 0;
      bm.forEach((f, j) => {
        if (row[f]) {
          v = j + 1;
          hits += 1;
        }
      });
      return { v, conflict: hits > 1 };
    }),
  );

  // ---------- geometría ----------
  const W = Math.max(260, wpx);
  const gw = narrow ? W : Math.min(300, Math.floor(W * 0.42));
  const gh = narrow ? 250 : 280;
  const cx = gw / 2;
  const cy = gh / 2 + 4;
  const R = Math.min(gw, gh) / 2 - 34;
  const pos = (j: number): [number, number] => [Math.round((cx + R * Math.cos(-Math.PI / 2 + (2 * Math.PI * j) / F)) * 100) / 100, Math.round((cy + R * Math.sin(-Math.PI / 2 + (2 * Math.PI * j) / F)) * 100) / 100];
  const mw = narrow ? W : W - gw - 16;
  const cellW = Math.max(14, Math.min(26, Math.floor((mw - 70) / (F + (done ? res.bundles.length : 0) + 1))));
  const cellH = narrow ? 11 : 12.5;
  const mh = 36 + ROWS * cellH + 8;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setK(0);
        stepper.setPlaying(false);
        stepper.setStep(F);
      }}
      hint={en ? "Play the greedy algorithm step by step. Then increase K, the conflicts tolerated per bundle." : "Reproduce el algoritmo voraz paso a paso. Después sube K, el número de conflictos tolerados por grupo."}
      controls={
        <>
          <Player stepper={stepper} label={(st) => (st === 0 ? (en ? 'start' : 'inicio') : `${en ? 'feature' : 'variable'} ${st} ${en ? 'of' : 'de'} ${F}: ${NAMES[res.trace[st - 1].f]}`)} />
          <Slider label={en ? "Tolerated conflicts $K$" : "Conflictos tolerados $K$"} value={K} min={0} max={6} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => String(Math.round(v))} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Search order (by degree)" : "Orden de búsqueda (por grado)"} value={ORDER.map((j) => NAMES[j]).join(', ')} />
          <Readout label={en ? "Bundles" : "Grupos"} value={`${done ? res.bundles.length : nB} (${en ? 'of' : 'de'} ${F} ${en ? 'features' : 'variables'})`} emphasis />
          <Readout label={en ? "Histogram cost: rows × columns" : "Coste de un histograma: filas × columnas"} value={`${ROWS} × ${F} = ${ROWS * F} → ${ROWS} × ${res.bundles.length} = ${ROWS * res.bundles.length}`} />
          <Readout label={en ? "Rows with conflict (information lost)" : "Filas con conflicto (información perdida)"} value={String(res.conflicts.reduce((a, b) => a + b, 0))} />
          <Callout tone={cur && cur.cnt > 0 ? 'warn' : 'info'}>
            <RichText
              text={
                !cur
                  ? (en ? 'Edges connect features that are ever nonzero in the same row; the number counts shared rows. Conflict-free bundling is graph coloring: connected features cannot share a bundle.' : 'Las aristas unen variables que alguna vez son no nulas en la misma fila; el número es cuántas filas comparten. Agrupar sin conflictos es colorear el grafo: variables unidas no pueden ir en el mismo grupo.')
                  : cur.cnt > 0
                    ? (en ? `${NAMES[cur.f]} enters bundle ${cur.to + 1} despite conflicting in ${cur.cnt} row${cur.cnt > 1 ? 's' : ''}: $K = ${K}$ allows it. In those rows the merged value can identify only one feature.` : `${NAMES[cur.f]} entra en el grupo ${cur.to + 1} aunque choca con él en ${cur.cnt} fila${cur.cnt > 1 ? 's' : ''}: lo permite $K = ${K}$. En esas filas el valor fusionado solo puede decir una de las dos variables.`)
                    : s === 1
                      ? (en ? `${NAMES[cur.f]}, with highest degree, opens the first bundle.` : `${NAMES[cur.f]}, la de mayor grado, abre el primer grupo.`)
                      : (en ? `${NAMES[cur.f]} goes to bundle ${cur.to + 1}${cur.to === nB - 1 && res.trace.slice(0, s - 1).every((t) => t.to !== cur.to) ? ', opening it because it conflicts with all previous bundles' : ': it shares no nonzero row with it'}.` : `${NAMES[cur.f]} va al grupo ${cur.to + 1}${cur.to === nB - 1 && res.trace.slice(0, s - 1).every((t) => t.to !== cur.to) ? ', que abre nuevo: choca con todos los grupos anteriores' : ': no comparte ninguna fila no nula con él'}.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${gw}fr) minmax(0, ${mw}fr)`, gap: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'Conflict graph (color = bundle)' : 'Grafo de conflictos (color = grupo)'}</div>
          <svg viewBox={`0 0 ${gw} ${gh}`} width={gw} height={gh} role="img" aria-label={en ? "Conflict graph between features" : "Grafo de conflictos entre variables"} style={{ display: 'block', maxWidth: '100%' }}>
            {CONF.flatMap((row, i) =>
              row.map((c, j) => {
                if (j <= i || c === 0) return null;
                const [x1, y1] = pos(i);
                const [x2, y2] = pos(j);
                const inside = groupOf[i] >= 0 && groupOf[i] === groupOf[j];
                return (
                  <g key={`${i}-${j}`}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={inside ? 'var(--viz-8)' : 'var(--viz-grid)'} strokeWidth={inside ? 2.6 : Math.min(4, 0.8 + 0.5 * c)} strokeDasharray={inside ? '5 3' : undefined} />
                    {!narrow && (
                      <SvgText x={(x1 + x2) / 2} y={(y1 + y2) / 2 + 4} anchor="middle" size={9.5} weight={400} color="var(--ink-3)">
                        {String(c)}
                      </SvgText>
                    )}
                  </g>
                );
              }),
            )}
            {NAMES.map((nm, j) => {
              const [x, y] = pos(j);
              const g = groupOf[j];
              const isCur = cur?.f === j;
              return (
                <g key={nm}>
                  <circle cx={x} cy={y} r={isCur ? 17 : 14} fill={g >= 0 ? PALETTE[g % PALETTE.length] : 'var(--viz-surface)'} stroke={isCur ? 'var(--ink)' : 'var(--ink-3)'} strokeWidth={isCur ? 2.4 : 1.2} />
                  <SvgText x={x} y={y + 4} anchor="middle" size={10.5}>
                    {nm}
                  </SvgText>
                </g>
              );
            })}
          </svg>
        </div>
        <div style={{ minWidth: 0, overflowX: 'auto' }}>
          <div style={panelTitle}>{en ? 'Sparse matrix and merged columns' : 'Matriz dispersa y columnas fusionadas'}{done ? '' : (en ? ' (when complete)' : ' (al terminar)')}</div>
          <svg viewBox={`0 0 ${70 + (F + 1 + res.bundles.length) * cellW} ${mh}`} width={70 + (F + 1 + res.bundles.length) * cellW} height={mh} role="img" aria-label={en ? "Feature matrix and bundled columns" : "Matriz de variables y columnas agrupadas"} style={{ display: 'block', maxWidth: '100%' }}>
            {NAMES.map((nm, j) => (
              <SvgText key={nm} x={40 + j * cellW + cellW / 2} y={26} anchor="middle" size={9.5}>
                {nm}
              </SvgText>
            ))}
            {M.map((row, i) => (
              <g key={i}>
                <SvgText x={34} y={36 + i * cellH + cellH - 2} anchor="end" size={9} weight={400} color="var(--ink-3)">
                  {String(i + 1)}
                </SvgText>
                {row.map((v, j) => {
                  const g = groupOf[j];
                  const hasConf = g >= 0 && v === 1 && row.some((w2, k) => k !== j && w2 && groupOf[k] === g);
                  return <rect key={j} x={40 + j * cellW + 1} y={36 + i * cellH + 1} width={cellW - 2} height={cellH - 2} rx={2} fill={v ? (g >= 0 ? PALETTE[g % PALETTE.length] : 'var(--ink-3)') : 'var(--viz-grid)'} fillOpacity={v ? 0.9 : 0.35} stroke={hasConf ? 'var(--viz-8)' : 'none'} strokeWidth={2} />;
                })}
                {done &&
                  merged.map((col, b) => {
                    const c = col[i];
                    const x = 40 + (F + 1 + b) * cellW;
                    return (
                      <g key={b}>
                        <rect x={x + 1} y={36 + i * cellH + 1} width={cellW - 2} height={cellH - 2} rx={2} fill={c.v ? PALETTE[b % PALETTE.length] : 'var(--viz-grid)'} fillOpacity={c.v ? 0.25 : 0.35} stroke={c.conflict ? 'var(--viz-8)' : 'none'} strokeWidth={2} />
                        <SvgText x={x + cellW / 2} y={36 + i * cellH + cellH - 2.5} anchor="middle" size={8.5} weight={500}>
                          {String(c.v)}
                        </SvgText>
                      </g>
                    );
                  })}
              </g>
            ))}
            {done &&
              res.bundles.map((bm, b) => (
                <SvgText key={b} x={40 + (F + 1 + b) * cellW + cellW / 2} y={26} anchor="middle" size={9.5} color={PALETTE[b % PALETTE.length]}>
                  {`G${b + 1}`}
                </SvgText>
              ))}
          </svg>
          {done && (
            <div style={{ ...panelTitle, fontWeight: 400, marginTop: 6 }}>
              {res.bundles.map((bm, b) => (
                <span key={b} style={{ marginRight: 12, display: 'inline-block' }}>
                  <span style={{ color: PALETTE[b % PALETTE.length], fontWeight: 600 }}>{`G${b + 1}`}</span>
                  {`: ${bm.map((f, j) => `${NAMES[f]} → ${j + 1}`).join(', ')}`}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </Widget>
  );
}
