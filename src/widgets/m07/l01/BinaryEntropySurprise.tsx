import { useEffect, useRef, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, Slider, Segmented, Button, Readout, Legend, Callout, RichText, ROLE, useNarrow } from '@/widgets/kit';
import { h2, xlog2x, r2, f2, UNIT_FACTOR, UNIT_NAME, type Unit } from './lib';

/*
  Interactivo 1 de m07-l01: sorpresa y entropía de una moneda.
  Pregunta: ¿por qué la entropía de una moneda es máxima en p = 1/2 y vale cero en los extremos?
  Izquierda: una barra por resultado. El ANCHO es su probabilidad y el ALTO su sorpresa −log p, así que el ÁREA de cada
  barra es p·(−log p), su aporte a la entropía. El área total (ancho 1) es h₂(p): la altura media, línea discontinua.
  Derecha: la curva h₂(p), que se traza con lo que el usuario va explorando, con su tangente (pendiente infinita en 0 y 1).
*/

const BINS = 200; // resolución del rastro de la curva
const P0 = 0.2;
const COLS = { head: ROLE.u, tail: ROLE.e1 };
const YMAX: Record<Unit, number> = { bits: 8, nats: 5.5, hartleys: 2.5 };
const YSTEP: Record<Unit, number> = { bits: 2, nats: 1, hartleys: 0.5 };

// geometría del diagrama de barras (unidades del viewBox)
const VB_W = 340;
const VB_H = 300;
const X0 = 46;
const BW = 280;
const Y_BASE = 258;
const Y_TOP = 28;

export default function BinaryEntropySurprise({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [p, setP] = useState(P0);
  const [unit, setUnit] = useState<Unit>('bits');
  const [vis, setVis] = useState<boolean[]>(() => {
    const v = new Array(BINS + 1).fill(false);
    v[Math.round(P0 * BINS)] = true;
    return v;
  });
  const [sweeping, setSweeping] = useState(false);
  const prevBin = useRef(Math.round(P0 * BINS));
  const pRef = useRef(P0);

  const move = (np: number) => {
    const q = Math.min(0.995, Math.max(0.005, np));
    pRef.current = q;
    setP(q);
    const b = Math.round(q * BINS);
    const a = prevBin.current;
    prevBin.current = b;
    setVis((old) => {
      const next = old.slice();
      for (let k = Math.min(a, b); k <= Math.max(a, b); k++) next[k] = true;
      return next;
    });
  };

  useEffect(() => {
    if (!sweeping) return;
    const id = setInterval(() => {
      const nq = pRef.current + 0.006;
      if (nq >= 0.995) {
        move(0.995);
        setSweeping(false);
      } else move(nq);
    }, 28);
    return () => clearInterval(id);
  }, [sweeping]); // eslint-disable-line react-hooks/exhaustive-deps

  const f = UNIT_FACTOR[unit];
  const name = UNIT_NAME[unit];
  const q = 1 - p;
  const sH = -Math.log2(p) * f;
  const sT = -Math.log2(q) * f;
  const aH = xlog2x(p) * f; // aporte de cara
  const aT = xlog2x(q) * f;
  const H = h2(p) * f;
  const slope = Math.log2(q / p) * f;
  const ymax = YMAX[unit];
  const ystep = YSTEP[unit];
  const hy = (v: number) => r2((v / ymax) * (Y_BASE - Y_TOP));
  const xs = r2(X0 + BW * p);
  const ticks: number[] = [];
  for (let t = 0; t <= ymax + 1e-9; t += ystep) ticks.push(t);

  // rastro explorado de la curva: tramos consecutivos de bins visitados
  const runs: [number, number][][] = [];
  let cur: [number, number][] = [];
  for (let b = 0; b <= BINS; b++) {
    if (vis[b]) {
      const pp = Math.min(0.9999, Math.max(0.0001, b / BINS));
      cur.push([pp, h2(pp) * f]);
    } else if (cur.length) {
      runs.push(cur);
      cur = [];
    }
  }
  if (cur.length) runs.push(cur);
  const explored = vis.filter(Boolean).length / (BINS + 1);

  const reset = () => {
    setSweeping(false);
    const v = new Array(BINS + 1).fill(false);
    v[Math.round(P0 * BINS)] = true;
    prevBin.current = Math.round(P0 * BINS);
    pRef.current = P0;
    setVis(v);
    setP(P0);
    setUnit('bits');
  };

  const tailLabelX = r2(Math.max(xs + 5, X0 + 70));
  // etiqueta de sorpresa sobre su barra; si chocaría con la línea discontinua de H, se sube por encima de ella
  const hLine = Y_BASE - hy(H);
  const labY = (s: number) => {
    const y = Y_BASE - hy(s) - 6;
    return r2(y > hLine - 4 && y < hLine + 14 ? hLine - 6 : y);
  };
  const note =
    p < 0.06 || p > 0.94
      ? { tone: 'info' as const, text: en ? 'The rare event is very surprising but almost never happens: its bar is very tall and thin, and its area is almost zero.' : 'El suceso raro es muy sorprendente pero casi nunca ocurre: su barra es altísima y finísima, y su área, casi nula.' }
      : Math.abs(p - 0.5) < 0.012
        ? { tone: 'good' as const, text: en ? `Fair coin: both bars are equal and area is maximal, $h_2(1/2) = 1$ bit${unit === 'bits' ? '' : ` $= ${f2(f, 3)}$ ${name}`}.` : `Moneda justa: las dos barras miden lo mismo y el área es máxima, $h_2(1/2) = 1$ bit${unit === 'bits' ? '' : ` $= ${f2(f, 3)}$ ${name}`}.` }
        : null;

  return (
    <Widget
      layout="side"
      onReset={reset}
      hint={en ? 'Move $p$ or press “Sweep the curve”. The curve $h_2(p)$ is drawn only where you have explored.' : 'Mueve $p$ o pulsa «Barrer la curva». La curva $h_2(p)$ solo se dibuja donde ya has estado.'}
      controls={
        <>
          <Slider label={en ? 'Probability of heads, $p$' : 'Probabilidad de cara, $p$'} value={p} min={0.005} max={0.995} step={0.005} onChange={(v) => move(v)} format={(v) => f2(v, 3)} color={COLS.head} />
          <Segmented
            label={en ? 'Unit' : 'Unidad'}
            value={unit}
            onChange={(u) => setUnit(u)}
            options={[
              { value: 'bits', label: 'bits' },
              { value: 'nats', label: 'nats' },
              { value: 'hartleys', label: 'hartleys' },
            ]}
          />
          <Button
            onClick={() => {
              if (!sweeping) {
                prevBin.current = Math.round(0.005 * BINS);
                move(0.005);
              }
              setSweeping((s) => !s);
            }}
            variant="primary"
          >
            {sweeping ? (en ? 'Stop' : 'Parar') : (en ? 'Sweep the curve' : 'Barrer la curva')}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Heads surprisal' : 'Sorpresa de cara'} value={`${f2(sH, 2)} ${name}`} color={COLS.head} />
          <Readout label={en ? 'Tails surprisal' : 'Sorpresa de cruz'} value={`${f2(sT, 2)} ${name}`} color={COLS.tail} />
          <Readout label={en ? String.raw`Heads area, $p(-\log p)$` : String.raw`Área de cara, $p(-\log p)$`} value={f2(aH, 3)} color={COLS.head} />
          <Readout label={en ? 'Tails area' : 'Área de cruz'} value={f2(aT, 3)} color={COLS.tail} />
          <Readout label={en ? 'Entropy $h_2(p)$, sum of areas' : 'Entropía $h_2(p)$, suma de áreas'} value={`${f2(H, 3)} ${name}`} emphasis />
          <Readout label={en ? "Slope $h_2'(p)$" : "Pendiente $h_2'(p)$"} value={f2(slope, 2)} />
          <Readout label={en ? String.raw`Two heads in a row, $-\log p^2$` : String.raw`Dos caras seguidas, $-\log p^2$`} value={`${f2(-Math.log2(p * p) * f, 2)}`} />
          <Readout label={en ? 'Curve explored' : 'Curva explorada'} value={`${f2(explored * 100, 0)} %`} />
          {note && (
            <Callout tone={note.tone}>
              <RichText text={note.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <svg viewBox={`0 0 ${VB_W} ${VB_H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? 'Heads and tails surprisal as height and probability as width; area is entropy' : 'Sorpresa de cara y de cruz como altura y probabilidad como anchura; el área es la entropía'}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={X0} x2={X0 + BW} y1={r2(Y_BASE - hy(t))} y2={r2(Y_BASE - hy(t))} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={X0 - 6} y={r2(Y_BASE - hy(t) + 4)} textAnchor="end" fontSize={11} fill="var(--viz-text)">
                  {t === 0 ? '0' : Number(t.toFixed(1))}
                </text>
              </g>
            ))}
            <text x={12} y={r2((Y_BASE + Y_TOP) / 2)} fontSize={11} fill="var(--viz-text)" textAnchor="middle" transform={`rotate(-90 12 ${r2((Y_BASE + Y_TOP) / 2)})`}>
              {en ? 'surprisal' : 'sorpresa'} ({name})
            </text>
            <rect x={X0} y={r2(Y_BASE - hy(sH))} width={r2(BW * p)} height={hy(sH)} fill={COLS.head} opacity={0.85} />
            <rect x={xs} y={r2(Y_BASE - hy(sT))} width={r2(BW * q)} height={hy(sT)} fill={COLS.tail} opacity={0.85} />
            {/* altura media = entropía */}
            <line x1={X0} x2={X0 + BW} y1={r2(Y_BASE - hy(H))} y2={r2(Y_BASE - hy(H))} stroke="var(--ink)" strokeWidth={1.75} strokeDasharray="6 4" />
            <text x={X0 + BW - 2} y={r2(Y_BASE - hy(H) - 6)} textAnchor="end" fontSize={12} fontWeight={600} fill="var(--ink)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
              H = {f2(H, 2)}
            </text>
            <text x={X0 + 3} y={labY(sH)} fontSize={11} fill="var(--ink)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
              {f2(sH, 2)}
            </text>
            <text x={tailLabelX} y={labY(sT)} fontSize={11} fill="var(--ink)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
              {f2(sT, 2)}
            </text>
            {/* regla de masa: el ancho es la probabilidad */}
            <line x1={X0} x2={xs} y1={Y_BASE + 8} y2={Y_BASE + 8} stroke={COLS.head} strokeWidth={4} strokeLinecap="butt" />
            <line x1={xs} x2={X0 + BW} y1={Y_BASE + 8} y2={Y_BASE + 8} stroke={COLS.tail} strokeWidth={4} strokeLinecap="butt" />
            <text x={X0} y={Y_BASE + 28} fontSize={12} fill="var(--ink)">
              {en ? 'heads' : 'cara'}, p = {f2(p, 3)}
            </text>
            <text x={X0 + BW} y={Y_BASE + 28} fontSize={12} fill="var(--ink)" textAnchor="end">
              {en ? 'tails' : 'cruz'}, 1 − p = {f2(q, 3)}
            </text>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={[0, 1]} y={[0, 1.08 * f]} equal={false} height={narrow ? 250 : 286} grid="major" xStep={0.25} margin={{ left: 44, bottom: 34, top: 10, right: 12 }} xLabel="p" yLabel={`h₂(p) (${name})`} ariaLabel={en ? 'Binary entropy function with explored part highlighted' : 'Función de entropía binaria con la parte explorada resaltada'}>
            <Curve points={Array.from({ length: 101 }, (_, i): [number, number] => [Math.min(0.9999, Math.max(0.0001, i / 100)), h2(Math.min(0.9999, Math.max(0.0001, i / 100))) * f])} color="var(--ink-3)" width={1.25} dashed opacity={0.7} />
            {runs.map((r, i) => (
              <Curve key={i} points={r} color={ROLE.w} width={3} />
            ))}
            <Segment from={[p - 0.14, H - 0.14 * slope]} to={[p + 0.14, H + 0.14 * slope]} color="var(--ink-2)" width={1.5} />
            <Segment from={[p, 0]} to={[p, H]} color="var(--ink-3)" width={1} dashed />
            <PointMark at={[p, H]} color={ROLE.w} r={6} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'heads: width $p$, height $-\\log p$' : 'cara: ancho $p$, alto $-\\log p$', color: COLS.head, kind: 'area' },
            { label: en ? 'tails: width $1-p$, height $-\\log(1-p)$' : 'cruz: ancho $1-p$, alto $-\\log(1-p)$', color: COLS.tail, kind: 'area' },
            { label: en ? 'mean height $=h_2(p)$' : 'altura media $=h_2(p)$', color: 'var(--ink)', kind: 'dash' },
            { label: en ? 'tangent to $h_2$ at $p$' : 'tangente a $h_2$ en $p$', color: 'var(--ink-2)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
