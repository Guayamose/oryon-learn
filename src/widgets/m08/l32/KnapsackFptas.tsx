import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Legend, LineChart, RichText, useWidth, useNarrow, num, fmtCount } from '@/widgets/kit';
import { knapExact, knapFptas, randomKnap, trapKnap, px, type Knap } from './lib';

/*
  Interactivo 1 de m08-l32: el FPTAS de la mochila.
  Pregunta: ¿qué se pierde al escalar y redondear los valores, y qué se gana?
  Cada barra es un objeto; su altura es el valor real y las líneas horizontales son los múltiplos de K = eps vmax / n.
  La programación dinámica solo ve cuántos múltiplos completos caben (el número encima de la barra); la parte roja es lo
  que el redondeo tira. Debajo, el cociente valor / óptimo y el tamaño de la tabla frente a 1 / eps, calculados
  ejecutando el algoritmo en el navegador sobre esta misma instancia.
*/

type Inst = 'azar' | 'trampa';
/** Entero con separador de miles (espacio fino), sin perder cifras. */
const grp = (x: number) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const EPS_GRID = Array.from({ length: 28 }, (_, i) => 10 ** (-1.7 + (1.7 * i) / 27));

function build(kind: Inst, seed: number, eps: number): Knap {
  return kind === 'trampa' ? trapKnap(eps) : randomKnap(seed);
}

export default function KnapsackFptas() {
  const [kind, setKind] = useState<Inst>('azar');
  const [le, setLe] = useState(-0.3); // log10 eps
  const [seed, setSeed] = useState(7);
  const [showOpt, setShowOpt] = useState(true);
  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);
  const narrow = useNarrow();

  const eps = 10 ** le;
  const inst = useMemo(() => build(kind, seed, eps), [kind, seed, eps]);
  const res = useMemo(() => knapFptas(inst, eps), [inst, eps]);
  const exact = useMemo(() => knapExact(inst), [inst]);
  const ratio = res.value / exact.value;
  const n = inst.v.length;
  const unscaledCells = n * (inst.v.reduce((a, b) => a + b, 0) + 1);

  // curvas sobre una rejilla de eps (en la trampa, la instancia se reconstruye para cada eps)
  const curves = useMemo(() => {
    const rat: [number, number][] = [];
    const bound: [number, number][] = [];
    const cells: [number, number][] = [];
    for (const e of EPS_GRID) {
      const I = build(kind, seed, e);
      const r = knapFptas(I, e);
      const ex = knapExact(I);
      rat.push([1 / e, r.value / ex.value]);
      bound.push([1 / e, Math.max(0, 1 - e)]);
      cells.push([1 / e, r.cells / 1000]);
    }
    return { rat, bound, cells };
  }, [kind, seed]);

  const reset = () => {
    setKind('azar');
    setLe(-0.3);
    setSeed(7);
    setShowOpt(true);
  };

  // ---------- barras de los objetos ----------
  const H = narrow ? 210 : 240;
  const ml = 8;
  const mr = 8;
  const mt = 22;
  const mb = 34;
  const vmax = Math.max(...inst.v);
  const top = vmax * 1.04;
  const yv = (val: number) => px(mt + (H - mt - mb) * (1 - val / top));
  const slot = (W - ml - mr) / n;
  const bw = Math.min(46, slot * 0.66);
  const lines = Math.floor(top / res.K);
  const chosen = new Set(res.set);
  const inOpt = new Set(exact.set);

  const grid = [];
  if (lines <= 60) {
    for (let k = 1; k <= lines; k++) grid.push(<line key={`g${k}`} x1={ml} x2={W - mr} y1={yv(k * res.K)} y2={yv(k * res.K)} stroke="var(--viz-grid)" strokeWidth={1} />);
  }
  const bars = inst.v.map((val, i) => {
    const x = px(ml + slot * i + (slot - bw) / 2);
    const kept = res.scaled[i] * res.K;
    const sel = chosen.has(i);
    const col = sel ? 'var(--viz-1)' : 'var(--ink-3)';
    return (
      <g key={`b${i}`}>
        <rect x={x} y={yv(kept)} width={px(bw)} height={px(yv(0) - yv(kept))} fill={col} fillOpacity={sel ? 0.85 : 0.35} />
        <rect x={x} y={yv(val)} width={px(bw)} height={Math.max(0, px(yv(kept) - yv(val)))} fill="var(--viz-8)" fillOpacity={0.9} />
        <text x={px(x + bw / 2)} y={yv(val) - 5} textAnchor="middle" style={{ font: `${sel ? 700 : 500} ${narrow ? 9 : 10.5}px var(--font-sans)`, fill: sel ? 'var(--viz-1)' : 'var(--ink-3)' }}>
          {res.scaled[i]}
        </text>
        <text x={px(x + bw / 2)} y={H - mb + 13} textAnchor="middle" style={{ font: `${narrow ? 8.5 : 10}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
          {narrow ? inst.w[i] : `w ${inst.w[i]}`}
        </text>
        {showOpt && inOpt.has(i) && <circle cx={px(x + bw / 2)} cy={H - mb + 25} r={4} fill="none" stroke="var(--ink)" strokeWidth={1.6} />}
      </g>
    );
  });

  const lost = inst.v.reduce((a, val, i) => a + (chosen.has(i) ? val - res.scaled[i] * res.K : 0), 0);

  const explain =
    kind === 'trampa'
      ? `El objeto grande está en toda buena solución. Los ${n - 2} objetos A valen casi $2K$ cada uno pero escalan a 1, y el señuelo D vale algo más de $${n - 2}K$ y escala a ${n - 2}: tras redondear, «grande + D» empata con «grande + todos los A» y pesa menos. El algoritmo pierde casi $${n - 2}K$, cerca del máximo $nK = \\varepsilon\\, v_{\\max}$ que permite la demostración.`
      : `El número sobre cada barra es el valor escalado $\\lfloor v_i / K \\rfloor$ que ve la programación dinámica. Cada objeto elegido pierde menos de $K$ (lo rojo), así que en total se pierde menos de $nK = \\varepsilon\\, v_{\\max} \\le \\varepsilon\\,\\mathrm{OPT}$. Aquí el redondeo resta a los objetos elegidos un ${num((lost / exact.value) * 100, 2)} % del óptimo, frente al ${num(eps * 100, 1)} % que permite la cota: es un peor caso.`;

  return (
    <Widget
      onReset={reset}
      hint="Mueve $\varepsilon$ y mira la parte roja (lo que tira el redondeo) y el tamaño de la tabla. Después prueba la instancia trampa."
      controls={
        <>
          <Segmented<Inst>
            label="Instancia"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'azar', label: 'Al azar' },
              { value: 'trampa', label: 'Trampa' },
            ]}
          />
          <Slider label="$\varepsilon$" value={le} min={-1.7} max={0} step={0.01} onChange={setLe} format={(x) => num(10 ** x, 3)} />
          {kind === 'azar' && <Button onClick={() => setSeed((s) => s + 1)}>Otra instancia</Button>}
          <Toggle label="Marcar el óptimo" checked={showOpt} onChange={setShowOpt} color="var(--ink)" />
        </>
      }
      readouts={
        <>
          <Readout label="$K = \varepsilon\, v_{\max} / n$" value={grp(Math.round(res.K))} />
          <Readout label="Valor del FPTAS" value={grp(res.value)} color="var(--viz-1)" emphasis />
          <Readout label="Óptimo" value={grp(exact.value)} />
          <Readout label="Cociente frente a $1 - \varepsilon$" value={`${num(ratio, 4)} ≥ ${num(Math.max(0, 1 - eps), 3)}`} />
          <Readout label="Celdas de la tabla" value={fmtCount(res.cells)} color="var(--viz-3)" />
          <Readout label="Sin escalar serían" value={fmtCount(unscaledCells)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label="Valor de cada objeto, parte conservada por el redondeo y parte perdida" style={{ display: 'block', maxWidth: '100%' }}>
          <text x={ml} y={12} style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {lines <= 60 ? `valor de cada objeto; líneas cada K (${lines} niveles hasta el máximo)` : `valor de cada objeto (${fmtCount(lines)} niveles de K hasta el máximo)`}
          </text>
          {grid}
          <line x1={ml} x2={W - mr} y1={yv(0)} y2={yv(0)} stroke="var(--ink-3)" strokeWidth={1} />
          {bars}
        </svg>
        <Legend
          items={[
            { label: 'elegido por el FPTAS', color: 'var(--viz-1)', kind: 'area' },
            { label: 'perdido al redondear', color: 'var(--viz-8)', kind: 'area' },
            ...(showOpt ? [{ label: 'en el óptimo', color: 'var(--ink)', kind: 'dot' as const }] : []),
          ]}
        />
        <div style={{ marginTop: '0.4rem', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)', minHeight: '4.4em' }} aria-live="polite">
          <RichText text={explain} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', marginTop: '0.5rem' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>valor / óptimo frente a 1/ε</div>
            <LineChart
              height={190}
              x={{ label: '1/ε', domain: [1, 50] }}
              y={{ domain: [0, 1.02] }}
              marker={1 / eps}
              series={[
                { name: 'FPTAS', points: curves.rat, color: 'var(--viz-1)' },
                { name: 'garantía 1 − ε', points: curves.bound, color: 'var(--ink-2)', dashed: true },
              ]}
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>celdas de la tabla (miles) frente a 1/ε</div>
            <LineChart height={190} x={{ label: '1/ε', domain: [1, 50] }} y={{ label: 'miles' }} marker={1 / eps} series={[{ name: 'celdas', points: curves.cells, color: 'var(--viz-3)' }]} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
