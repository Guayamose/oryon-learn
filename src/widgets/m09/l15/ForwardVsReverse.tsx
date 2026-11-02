import { useState } from 'react';
import { Widget, Plot, Polygon, Segment, Draggable, Label, Slider, Select, Readout, Callout, RichText, Legend, ControlGroup, useWidth, useNarrow, r2, num, clamp } from '@/widgets/kit';

/*
  Interactivo 2 de m09-l15: ¿forward o reverse?
  Pregunta: para obtener el jacobiano completo de f: Rⁿ → Rᵐ, ¿qué modo cuesta menos y cuánta memoria pide cada uno?
  Modelo explícito (el que describe el texto): una pasada forward da una columna J u y una reverse una fila ȳᵀJ; cada
  pasada cuesta c veces una evaluación de f (la misma c en los dos modos, como en el análisis de Baydin et al.), así
  que el jacobiano cuesta n·c evaluaciones en forward y m·c en reverse. Memoria: forward guarda una tangente por
  cada variable viva (2 M, con M la memoria viva de f); reverse guarda además la cinta, r veces M.
  El lector arrastra el punto (log n, log m) por el plano dividido por la recta n = m y ve las barras de coste.
*/

const FWD = 'var(--viz-2)';
const REV = 'var(--viz-7)';
const C = 3;
const PRESETS = [
  { value: 'net', label: 'Pérdida de una red: n = 10⁹, m = 1', n: 9, m: 0 },
  { value: 'heat', label: 'Calor del laboratorio: n = 500, m = 1', n: Math.log10(500), m: 0 },
  { value: 'sim', label: 'Trayectoria con 3 parámetros: n = 3, m = 10⁴', n: Math.log10(3), m: 4 },
  { value: 'square', label: 'Capa cuadrada: n = m = 1000', n: 3, m: 3 },
  { value: 'free', label: 'Libre', n: 2, m: 5 },
];

const pow10 = (e: number) => 10 ** e;
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (e: number) => String(e).replace(/\d/g, (c) => SUP[Number(c)]);
const sci = (x: number) => {
  if (x < 1e4) return num(x, x < 10 ? 1 : 0);
  const e = Math.floor(Math.log10(x));
  const mnt = x / 10 ** e;
  return `${num(mnt, 1)}·10${sup(e)}`;
};

export default function ForwardVsReverse() {
  const narrow = useNarrow();
  const [preset, setPreset] = useState('net');
  const [ln, setLn] = useState(9);
  const [lm, setLm] = useState(0);
  const [lr, setLr] = useState(Math.log10(800));

  const n = Math.round(pow10(ln));
  const m = Math.round(pow10(lm));
  const r = pow10(lr);
  const costF = n * C;
  const costR = m * C;
  const memF = 2;
  const memR = 1 + r;
  const best = costF < costR ? 'forward' : costR < costF ? 'reverse' : 'empate';

  const reset = () => {
    setPreset('net');
    setLn(9);
    setLm(0);
    setLr(Math.log10(800));
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Arrastra el punto (n, m) o elige un caso. Por encima de la diagonal hay más salidas que entradas y gana el modo forward; por debajo, el reverse."
      controls={
        <>
          <Select
            label="Caso"
            value={preset}
            options={PRESETS.map((p) => ({ value: p.value, label: p.label }))}
            onChange={(v) => {
              setPreset(v);
              const p = PRESETS.find((q) => q.value === v)!;
              setLn(p.n);
              setLm(p.m);
            }}
          />
          <ControlGroup title="Dimensiones">
            <Slider label="entradas $n$" value={ln} min={0} max={9} step={0.1} onChange={(v) => { setLn(v); setPreset('free'); }} format={() => sci(n)} color={FWD} />
            <Slider label="salidas $m$" value={lm} min={0} max={9} step={0.1} onChange={(v) => { setLm(v); setPreset('free'); }} format={() => sci(m)} color={REV} />
          </ControlGroup>
          <ControlGroup title="Memoria">
            <Slider label="cinta / memoria viva de $f$, $r$" value={lr} min={0} max={6} step={0.1} onChange={setLr} format={() => sci(r)} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="Forward: $n$ pasadas" value={`${sci(costF)} evals. de f`} color={FWD} emphasis={best === 'forward'} />
          <Readout label="Reverse: $m$ pasadas" value={`${sci(costR)} evals. de f`} color={REV} emphasis={best === 'reverse'} />
          <Readout label="Forward / reverse" value={sci(costF / costR)} />
          <Readout label="Memoria forward" value={`${num(memF, 0)} M`} color={FWD} />
          <Readout label="Memoria reverse" value={`${sci(memR)} M`} color={REV} />
          <Callout tone={best === 'empate' ? 'info' : 'good'}>
            <RichText
              text={
                best === 'reverse'
                  ? `Gana el reverse por un factor ${sci(costF / costR)}${m === 1 ? ': el gradiente entero cuesta lo mismo que unas pocas evaluaciones de $f$, sea cual sea $n$' : ''}. A cambio, la cinta ocupa ${sci(r)} veces la memoria viva de $f$.`
                  : best === 'forward'
                    ? `Gana el forward por un factor ${sci(costR / costF)}, y sin cinta: su memoria es el doble de la de $f$.`
                    : 'Con $n = m$ los dos modos cuestan lo mismo en este modelo; decide la memoria (forward) o la estructura del jacobiano.'
              }
            />
          </Callout>
        </>
      }
    >
      <PlanePlot ln={ln} lm={lm} narrow={narrow} onMove={(a, b) => { setLn(a); setLm(b); setPreset('free'); }} />
      <Bars costF={costF} costR={costR} memF={memF} memR={memR} narrow={narrow} />
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: 'modo forward', color: FWD, kind: 'area' },
            { label: 'modo reverse', color: REV, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}

function PlanePlot({ ln, lm, narrow, onMove }: { ln: number; lm: number; narrow: boolean; onMove: (a: number, b: number) => void }) {
  const ticks = [0, 3, 6, 9];
  return (
    <Plot x={[-0.6, 9.6]} y={[-0.6, 9.6]} height={narrow ? 300 : 340} grid={false} axes={false} ticks={false} ariaLabel="Plano log n frente a log m con la región en la que gana cada modo">
      {/* región forward: m > n (por encima de la diagonal) */}
      <Polygon points={[[0, 0], [9, 9], [0, 9]]} fill={FWD} fillOpacity={0.12} />
      <Polygon points={[[0, 0], [9, 0], [9, 9]]} fill={REV} fillOpacity={0.12} />
      <Segment from={[0, 0]} to={[9, 9]} color="var(--ink-2)" width={1.5} dashed />
      <Segment from={[0, 0]} to={[9, 0]} color="var(--viz-axis)" width={1} />
      <Segment from={[0, 0]} to={[0, 9]} color="var(--viz-axis)" width={1} />
      {ticks.map((t) => (
        <g key={t}>
          <Label at={[t, -0.35]} tex={t === 0 ? '1' : `10^{${t}}`} size={11} />
          {t > 0 && <Label at={[-0.35, t]} tex={`10^{${t}}`} size={11} />}
        </g>
      ))}
      <Label at={[4.5, -0.05]} text="entradas n →" size={11} offset={[0, 26]} />
      <Label at={[0.15, 9.3]} text="↑ salidas m" size={11} offset={[24, 0]} />
      <Label at={[2.2, 7.6]} text="gana forward (m > n)" size={12} color="var(--ink-2)" />
      <Label at={[6.8, 1.4]} text="gana reverse (n > m)" size={12} color="var(--ink-2)" />
      <Label at={[7.6, 8.3]} text="n = m" size={11} color="var(--ink-2)" />
      <Draggable
        value={[ln, lm]}
        onChange={(p) => onMove(r2(clamp(Math.round(p[0] * 10) / 10, 0, 9)), r2(clamp(Math.round(p[1] * 10) / 10, 0, 9)))}
        color={ln > lm ? REV : ln < lm ? FWD : 'var(--ink-2)'}
        r={8}
        label="(n, m)"
        labelOffset={ln > 7 ? [-52, -12] : [12, -12]}
        name="punto (log n, log m)"
      />
    </Plot>
  );
}

function Bars({ costF, costR, memF, memR, narrow }: { costF: number; costR: number; memF: number; memR: number; narrow: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>(620, 260);
  const labW = narrow ? 92 : 128;
  const valW = narrow ? 62 : 80;
  const barW = Math.max(60, width - labW - valW - 12);
  const maxE = 11; // escala logarítmica de 10^0 a 10^11
  const xs = (v: number) => r2((clamp(Math.log10(Math.max(1, v)), 0, maxE) / maxE) * barW);
  const rows = [
    { group: 'Tiempo', label: 'forward', v: costF, color: FWD, unit: 'evals' },
    { group: 'Tiempo', label: 'reverse', v: costR, color: REV, unit: 'evals' },
    { group: 'Memoria', label: 'forward', v: memF, color: FWD, unit: '× M' },
    { group: 'Memoria', label: 'reverse', v: memR, color: REV, unit: '× M' },
  ];
  const rowH = 22;
  const height = rows.length * rowH + 2 * 18 + 22;
  let y = 0;
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0, marginTop: '1rem' }}>
      <svg width={width} height={height} role="img" aria-label="Barras de coste y memoria en escala logarítmica" style={{ display: 'block' }}>
        {rows.map((rw, i) => {
          const header = i === 0 || rows[i - 1].group !== rw.group;
          if (header) y += 18;
          const yy = y;
          y += rowH;
          return (
            <g key={i}>
              {header && (
                <text x={0} y={r2(yy - 5)} style={{ font: '600 11.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
                  {rw.group === 'Tiempo' ? 'Tiempo del jacobiano (evaluaciones de f, escala log)' : 'Memoria (múltiplos de la memoria viva M de f)'}
                </text>
              )}
              <text x={labW - 6} y={r2(yy + 14)} textAnchor="end" style={{ font: '11.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
                {rw.label}
              </text>
              <rect x={labW} y={r2(yy + 3)} width={Math.max(2, xs(rw.v))} height={rowH - 7} fill={rw.color} fillOpacity={0.8} rx={2} />
              <text x={r2(labW + Math.max(2, xs(rw.v)) + 6)} y={r2(yy + 14)} style={{ font: '11px var(--font-mono)', fill: 'var(--ink)' }}>
                {sci(rw.v)}
              </text>
            </g>
          );
        })}
        {[0, 3, 6, 9].map((e) => (
          <g key={e}>
            <line x1={r2(labW + (e / maxE) * barW)} x2={r2(labW + (e / maxE) * barW)} y1={14} y2={height - 18} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={r2(labW + (e / maxE) * barW)} y={height - 4} textAnchor="middle" style={{ font: '10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
              {e === 0 ? '1' : `10${sup(e)}`}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
