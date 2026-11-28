import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useWidth, useNarrow, num, r2, giniImp, SvgText, panelTitle } from './lib';

/*
  Interactivo 4 de m11-l14: el mejor corte de una variable categórica.
  Pregunta: ¿hace falta probar las 2^{K−1} − 1 particiones de K niveles?
  El lector arrastra la media del objetivo en cada uno de los 6 niveles (cada nivel con su número de ejemplos fijo).
  Abajo, las 31 particiones binarias ordenadas por su ganancia; las 5 que respetan el orden de las medias van
  marcadas. Tocar una partición la colorea arriba.
  Descubre: la mejor partición es siempre una de las 5 ordenadas, mueva lo que mueva (teorema de Breiman et al. para
  regresión con pérdida cuadrática y para clasificación binaria con Gini o entropía).
  Datos: las medias de partida son arbitrarias y el lector las cambia; la ganancia se calcula de forma exacta con los
  recuentos n_k: Δ = n_A n_B (ȳ_A − ȳ_B)² / n² por ejemplo (regresión) o la reducción de Gini (binaria).
*/

const LEVELS = ['A', 'B', 'C', 'D', 'E', 'F'];
const NK = [14, 30, 8, 22, 16, 26];
const INIT_REG = [2.1, 0.6, 3.4, 1.2, 2.6, 0.9];
const INIT_BIN = [0.55, 0.15, 0.85, 0.3, 0.7, 0.2];
const K = LEVELS.length;
const NTOT = NK.reduce((a, b) => a + b, 0);
type Mode = 'reg' | 'bin';

interface Part {
  mask: number; // bit k = 1 si el nivel k va a la izquierda (el nivel A siempre a la izquierda)
  gain: number;
  ordered: boolean;
}

function evaluate(means: number[], mode: Mode): Part[] {
  const order = [...Array(K).keys()].sort((a, b) => means[a] - means[b] || a - b);
  const orderedMasks = new Set<number>();
  for (let c = 1; c < K; c++) {
    let mk = 0;
    for (let j = 0; j < c; j++) mk |= 1 << order[j];
    // normaliza para que A (bit 0) esté a la izquierda
    if (!(mk & 1)) mk = (2 ** K - 1) ^ mk;
    orderedMasks.add(mk);
  }
  const parts: Part[] = [];
  const total = NK.reduce((s, n, k) => s + n * means[k], 0);
  for (let mk = 1; mk < 2 ** K - 1; mk += 2) {
    let nA = 0;
    let sA = 0;
    for (let k = 0; k < K; k++)
      if (mk & (1 << k)) {
        nA += NK[k];
        sA += NK[k] * means[k];
      }
    const nB = NTOT - nA;
    const mA = sA / nA;
    const mB = (total - sA) / nB;
    const gain =
      mode === 'reg'
        ? ((nA * nB) / (NTOT * NTOT)) * (mA - mB) ** 2
        : giniImp(total / NTOT) - (nA / NTOT) * giniImp(mA) - (nB / NTOT) * giniImp(mB);
    parts.push({ mask: mk, gain, ordered: orderedMasks.has(mk) });
  }
  return parts.sort((a, b) => b.gain - a.gain);
}

const setText = (mask: number, side: 0 | 1) =>
  LEVELS.filter((_, k) => ((mask >> k) & 1) === (side === 0 ? 1 : 0)).join(', ');

export default function CategoricalOrder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(560, 260);
  const [mode, setMode] = useState<Mode>('reg');
  const [reg, setReg] = useState(INIT_REG);
  const [bin, setBin] = useState(INIT_BIN);
  const [pick, setPick] = useState<number | null>(null);
  const [drag, setDrag] = useState(-1);
  const svgRef = useRef<SVGSVGElement>(null);

  const means = mode === 'reg' ? reg : bin;
  const setMeans = mode === 'reg' ? setReg : setBin;
  const yMax = mode === 'reg' ? 4 : 1;
  const parts = useMemo(() => evaluate(means, mode), [means, mode]);
  const best = parts[0];
  const shown = parts.find((p) => p.mask === pick) ?? best;
  const rank = parts.indexOf(shown) + 1;
  const okOrdered = parts.find((p) => p.ordered)!.gain >= best.gain - 1e-12;

  const W = Math.max(260, w);
  const H1 = narrow ? 170 : 190;
  const H2 = narrow ? 130 : 150;
  const m = { l: 34, r: 12, t: 12, b: 24 };
  const lx = (k: number) => r2(m.l + ((k + 0.5) / K) * (W - m.l - m.r));
  const ly = (v: number) => r2(H1 - m.b - (v / yMax) * (H1 - m.t - m.b));
  const rx = (i: number) => r2(m.l + ((i + 0.5) / parts.length) * (W - m.l - m.r));
  const gmax = Math.max(best.gain, 1e-9) * 1.1;
  const ry = (g: number) => r2(H2 - m.b - (g / gmax) * (H2 - m.t - m.b));

  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (drag < 0) return;
    const rc = svgRef.current!.getBoundingClientRect();
    const py = ((e.clientY - rc.top) * H1) / rc.height;
    const v = Math.min(yMax, Math.max(0, ((H1 - m.b - py) / (H1 - m.t - m.b)) * yMax));
    const next = [...means];
    next[drag] = Math.round(v * 100) / 100;
    setMeans(next);
    setPick(null);
  };

  const reset = () => {
    setMode('reg');
    setReg(INIT_REG);
    setBin(INIT_BIN);
    setPick(null);
  };

  const L_COL = 'var(--viz-7)';
  const R_COL = 'var(--viz-3)';
  const sorted = [...Array(K).keys()].sort((a, b) => means[a] - means[b] || a - b);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag any level’s mean vertically. Click a point in the lower chart to see that partition." : "Arrastra verticalmente la media de cualquier nivel. Toca un punto de la gráfica de abajo para ver esa partición."}
      controls={
        <>
          <Segmented
            label={en ? "Objective" : "Objetivo"}
            value={mode}
            onChange={(v) => {
              setMode(v);
              setPick(null);
            }}
            options={[
              { value: 'reg', label: en ? "Regression" : "Regresión" },
              { value: 'bin', label: en ? "Binary (Gini)" : "Binario (Gini)" },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Partitions: all / ordered" : "Particiones: todas / ordenadas"} value={`${parts.length} / ${K - 1}`} />
          <Readout label={mode === 'reg' ? (en ? 'Best gain (per example)' : 'Mejor ganancia (por ejemplo)') : (en ? 'Best Gini reduction' : 'Mejor reducción de Gini')} value={num(best.gain, 4)} emphasis />
          <Readout label={en ? "Is the best ordered?" : "¿La mejor es ordenada?"} value={okOrdered ? (best.ordered ? (en ? 'yes' : 'sí') : (en ? 'yes, tied' : 'sí, empatada')) : 'no'} color={okOrdered ? 'var(--accent)' : 'var(--viz-8)'} />
          <Readout label={en ? "Rank of displayed partition" : "Puesto de la mostrada"} value={`${rank} ${en ? 'of' : 'de'} ${parts.length}`} />
          <Callout tone={okOrdered ? 'good' : 'warn'}>
            <RichText
              text={
                okOrdered
                  ? (en ? `Sort levels by ${mode === 'reg' ? 'their mean' : 'their positive fraction'}: ${sorted.map((k) => LEVELS[k]).join(' < ')}. The best of ${parts.length} partitions cuts this list at one point: testing ${K - 1} suffices.` : `Ordena los niveles por ${mode === 'reg' ? 'su media' : 'su proporción de positivos'}: ${sorted.map((k) => LEVELS[k]).join(' < ')}. La mejor de las ${parts.length} particiones corta esa lista en un punto: basta probar ${K - 1}.`)
                  : (en ? 'The best partition does not respect the order: this should never happen.' : 'La mejor partición no respeta el orden: esto no debería ocurrir nunca.')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={mode === 'reg' ? (en ? "Mean $y$ at each level (point area ∝ $n_k$); color: side of displayed partition" : "Media de $y$ en cada nivel (área del punto ∝ $n_k$); color: lado de la partición mostrada") : (en ? "Positive fraction at each level (area ∝ $n_k$); color: side of displayed partition" : "Proporción de positivos en cada nivel (área ∝ $n_k$); color: lado de la partición mostrada")} />
        </div>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H1}`}
          width={W}
          height={H1}
          role="img"
          aria-label={en ? "Draggable means by level" : "Medias por nivel, arrastrables"}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'none' }}
          onPointerMove={onMove}
          onPointerUp={() => setDrag(-1)}
          onPointerLeave={() => setDrag(-1)}
        >
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={m.l} x2={W - m.r} y1={ly(f * yMax)} y2={ly(f * yMax)} stroke="var(--viz-grid)" />
              <SvgText x={m.l - 5} y={ly(f * yMax) + 4} anchor="end" size={10.5} weight={400} color="var(--viz-text)" halo={false}>
                {num(f * yMax, 1)}
              </SvgText>
            </g>
          ))}
          {LEVELS.map((name, k) => {
            const left = ((shown.mask >> k) & 1) === 1;
            const col = left ? L_COL : R_COL;
            const rr = r2(3 + 1.6 * Math.sqrt(NK[k]));
            return (
              <g
                key={name}
                style={{ cursor: 'ns-resize' }}
                onPointerDown={(e) => {
                  (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                  setDrag(k);
                }}
                role="slider"
                tabIndex={0}
                aria-label={`${en ? 'mean of level' : 'media del nivel'} ${name}`}
                aria-valuenow={means[k]}
                onKeyDown={(e) => {
                  const d = e.key === 'ArrowUp' ? 0.05 * yMax : e.key === 'ArrowDown' ? -0.05 * yMax : 0;
                  if (d) {
                    e.preventDefault();
                    const next = [...means];
                    next[k] = Math.min(yMax, Math.max(0, Math.round((next[k] + d) * 100) / 100));
                    setMeans(next);
                    setPick(null);
                  }
                }}
              >
                <line x1={lx(k)} x2={lx(k)} y1={ly(0)} y2={ly(means[k])} stroke={col} strokeOpacity={0.35} strokeWidth={2} />
                <circle cx={lx(k)} cy={ly(means[k])} r={rr + 8} fill="transparent" />
                <circle cx={lx(k)} cy={ly(means[k])} r={rr} fill={col} fillOpacity={0.85} stroke="var(--viz-surface)" strokeWidth={1.5} />
                <SvgText x={lx(k)} y={H1 - 6} anchor="middle" size={11} color="var(--ink)">
                  {`${name} (${NK[k]})`}
                </SvgText>
              </g>
            );
          })}
        </svg>
        <div style={{ font: '500 0.8rem var(--font-sans)', color: 'var(--ink)', margin: '0.2rem 0 0.4rem 0.25rem' }}>
          Partición mostrada (puesto {rank}):{' '}
          <span style={{ color: L_COL, fontWeight: 700 }}>{`{${setText(shown.mask, 0)}}`}</span> frente a{' '}
          <span style={{ color: R_COL, fontWeight: 700 }}>{`{${setText(shown.mask, 1)}}`}</span>, ganancia {num(shown.gain, 4)}
          {shown.ordered ? ' (ordenada)' : ''}
        </div>
        <div style={{ ...panelTitle, marginTop: 6 }}>
          <RichText text={en ? `All ${parts.length} binary partitions, ordered by decreasing gain; ring: follows mean order` : `Las ${parts.length} particiones binarias, de mayor a menor ganancia; anillo: respeta el orden de las medias`} />
        </div>
        <svg viewBox={`0 0 ${W} ${H2}`} width={W} height={H2} role="img" aria-label={en ? "Gain of all partitions" : "Ganancia de todas las particiones"} style={{ display: 'block', maxWidth: '100%' }}>
          <line x1={m.l} x2={W - m.r} y1={ry(0)} y2={ry(0)} stroke="var(--viz-axis)" strokeWidth={1.2} />
          <SvgText x={m.l - 5} y={ry(0) + 4} anchor="end" size={10.5} weight={400} color="var(--viz-text)" halo={false}>
            0
          </SvgText>
          <SvgText x={m.l - 5} y={ry(best.gain) + 4} anchor="end" size={10.5} weight={400} color="var(--viz-text)" halo={false}>
            {best.gain < 0.01 ? best.gain.toExponential(0) : num(best.gain, 2)}
          </SvgText>
          {parts.map((p, i) => (
            <g key={p.mask} onClick={() => setPick(p.mask)} style={{ cursor: 'pointer' }}>
              <rect x={r2(rx(i) - 7)} y={m.t} width={14} height={r2(H2 - m.t - m.b)} fill="transparent" />
              <line x1={rx(i)} x2={rx(i)} y1={ry(0)} y2={ry(p.gain)} stroke={p.mask === shown.mask ? 'var(--ink)' : 'var(--ink-3)'} strokeWidth={p.mask === shown.mask ? 2.4 : 1.4} />
              <circle cx={rx(i)} cy={ry(p.gain)} r={p.ordered ? 3.6 : 2.6} fill={p.ordered ? 'var(--accent)' : 'var(--ink-3)'} />
              {p.ordered && <circle cx={rx(i)} cy={ry(p.gain)} r={6.5} fill="none" stroke="var(--accent)" strokeWidth={1.4} />}
            </g>
          ))}
          <SvgText x={W - m.r} y={H2 - 6} anchor="end" size={10.5} weight={400} color="var(--viz-text)" halo={false}>
            {`puesto 1 … ${parts.length}`}
          </SvgText>
        </svg>
        <Legend
          items={[
            { label: en ? "left in displayed partition" : "izquierda en la partición mostrada", color: L_COL, kind: 'dot' },
            { label: en ? "right" : "derecha", color: R_COL, kind: 'dot' },
            { label: en ? "ordered partition (one of 5)" : "partición ordenada (una de las 5)", color: 'var(--accent)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
