import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Player, useStepper, useWidth, fmtCount, num, r2 } from '@/widgets/kit';
import { rowsWithout, rowsWith, pairsWithout, pairsWith } from './lib';

/*
  Interactivo 1 de p10-l02: la escalera del recálculo.
  Pregunta: ¿qué trabajo repite un generador sin caché y qué queda al guardar K y V?
  Cada fila es una llamada al modelo (la que produce el token i); cada columna, una posición de entrada.
  Sin caché, la llamada i vuelve a proyectar todo el prefijo (rojo); con caché, solo la posición nueva
  (naranja) y el resto se lee de la caché (azul claro). Las lecturas cuentan filas proyectadas y pares de atención.
*/

type Mode = 'sin' | 'con';
const INITIAL = { P: 6, G: 10, mode: 'sin' as Mode };

export default function RecomputeStaircase() {
  const [P, setP] = useState(INITIAL.P);
  const [G, setG] = useState(INITIAL.G);
  const [mode, setMode] = useState<Mode>(INITIAL.mode);
  const [ref, width] = useWidth<HTMLDivElement>();
  const stepper = useStepper(G + 1, { interval: 450, startAtEnd: true });
  const shown = Math.min(stepper.step, G);

  const cols = P + G - 1;
  const left = 58;
  const right = 46;
  const top = 22;
  const cell = Math.max(8, Math.min(26, Math.floor((width - left - right) / cols)));
  const gap = cell >= 14 ? 2 : 1;
  const height = top + G * cell + 8;
  const svgW = left + cols * cell + right;

  const reset = () => {
    setP(INITIAL.P); setG(INITIAL.G); setMode(INITIAL.mode); stepper.setPlaying(false); stepper.setStep(INITIAL.G);
  };

  // Recuentos hasta la fila mostrada (las lecturas siguen la animación).
  const g = shown;
  const nSin = rowsWithout(P, g);
  const nCon = rowsWith(P, g);
  const aSin = pairsWithout(P, g);
  const aCon = pairsWith(P, g);

  const kind = (i: number, j: number): 'first' | 'recomputed' | 'cached' | 'new' | 'none' => {
    // fila i (desde 1) procesa las posiciones 0..P+i-2
    const last = P + i - 2;
    if (j > last) return 'none';
    if (i === 1) return 'first';
    if (j === last) return 'new';
    return mode === 'sin' ? 'recomputed' : 'cached';
  };
  const fill: Record<string, string> = {
    first: 'var(--viz-1)',
    recomputed: 'var(--viz-8)',
    cached: 'var(--viz-1)',
    new: 'var(--viz-2)',
  };

  return <Widget
    layout="bottom"
    onReset={reset}
    hint="Cambia de modo con la animación detenida en la última fila y compara las lecturas. Después alarga la salida $G$: ¿qué recuento crece como $G^2$?"
    controls={<>
      <Segmented label="Generador" value={mode} onChange={setMode} options={[
        { value: 'sin', label: 'Sin caché' },
        { value: 'con', label: 'Con caché KV' },
      ]} />
      <Slider label="Tokens del prompt $P$" value={P} min={1} max={12} step={1} onChange={setP} format={(v) => String(v)} />
      <Slider label="Tokens generados $G$" value={G} min={1} max={16} step={1} onChange={(v) => { setG(v); stepper.setPlaying(false); stepper.setStep(v); }} format={(v) => String(v)} />
    </>}
    readouts={<>
      <Readout label="Filas proyectadas sin caché" value={fmtCount(nSin)} color="var(--viz-8)" emphasis={mode === 'sin'} />
      <Readout label="Filas proyectadas con caché" value={fmtCount(nCon)} color="var(--viz-2)" emphasis={mode === 'con'} />
      <Readout label="Cociente de filas" value={g === 0 ? '−' : `${num(nSin / nCon, 2)}×`} />
      <Readout label="Pares de atención sin / con" value={g === 0 ? '−' : `${fmtCount(aSin)} / ${fmtCount(aCon)}`} />
    </>}
  >
    <div ref={ref} style={{ width: '100%', minWidth: 0, overflowX: 'auto' }}>
      <svg width={svgW} height={height} viewBox={`0 0 ${svgW} ${height}`} role="img"
        aria-label={`${G} llamadas al modelo sobre un prompt de ${P} tokens, ${mode === 'sin' ? 'sin' : 'con'} caché`}
        style={{ display: 'block', maxWidth: '100%', height: 'auto', margin: '0 auto' }}>
        <text x={left} y={12} fill="var(--ink-2)" fontSize="10">posición de entrada →</text>
        <text x={r2(left + cols * cell + 6)} y={12} fill="var(--ink-2)" fontSize="10">sale</text>
        {/* frontera entre prompt y tokens generados */}
        <line x1={r2(left + P * cell - gap / 2)} x2={r2(left + P * cell - gap / 2)} y1={top - 4} y2={r2(top + G * cell)}
          stroke="var(--line-strong)" strokeDasharray="3 3" />
        {Array.from({ length: G }, (_, r) => {
          const i = r + 1;
          const y = top + r * cell;
          const visible = i <= shown;
          return <g key={i} opacity={visible ? 1 : 0.18}>
            <text x={left - 6} y={r2(y + cell * 0.7)} textAnchor="end" fill="var(--ink-2)" fontSize={cell >= 14 ? 10 : 8}>
              {i === 1 ? 'prefill' : `paso ${i}`}
            </text>
            {Array.from({ length: cols }, (_, j) => {
              const k = kind(i, j);
              if (k === 'none') return null;
              return <rect key={j} x={r2(left + j * cell)} y={r2(y)} width={cell - gap} height={cell - gap} rx={1.5}
                fill={fill[k]} fillOpacity={k === 'cached' ? 0.22 : 0.9}
                stroke={k === 'cached' ? 'var(--viz-1)' : 'none'} strokeOpacity={0.6} strokeWidth={0.8} />;
            })}
            <circle cx={r2(left + cols * cell + 12)} cy={r2(y + (cell - gap) / 2)} r={Math.max(2.5, cell * 0.22)} fill="var(--viz-5)" />
            {cell >= 14 && <text x={r2(left + cols * cell + 20)} y={r2(y + cell * 0.68)} fill="var(--ink-2)" fontSize="9">{`t${i}`}</text>}
          </g>;
        })}
      </svg>
    </div>
    <Legend items={[
      { label: 'Primera proyección (prefill)', color: 'var(--viz-1)', kind: 'area' },
      { label: 'Recalculada sin necesidad', color: 'var(--viz-8)', kind: 'area' },
      { label: 'Leída de la caché', color: 'color-mix(in srgb, var(--viz-1) 30%, transparent)', kind: 'area' },
      { label: 'Posición nueva de la llamada', color: 'var(--viz-2)', kind: 'area' },
      { label: 'Token elegido', color: 'var(--viz-5)', kind: 'dot' },
    ]} />
    <Player stepper={stepper} label={(s) => s === 0 ? 'Ninguna llamada' : s === 1 ? 'Prefill: produce el token 1' : `Llamada ${s}: produce el token ${s}`} />
  </Widget>;
}
