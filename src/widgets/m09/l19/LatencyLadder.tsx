import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, Callout, RichText, ControlGroup, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { REF, humanTime } from './lib';

/*
  Interactivo 2 de m09-l19: la escalera de latencias.
  Pregunta: ¿cuánto más lejos está cada nivel de la jerarquía, en tiempo, que el anterior?
  Escalera logarítmica de 0.1 ns a 1 s. Para cada nivel: la latencia medida con pointer chasing en la ejecución de
  referencia del laboratorio (editable: el lector pone las suyas) y la cifra clásica de la tabla de Jeff Dean y Peter
  Norvig (hacia 2012). La escala humana traduce cada latencia a «si un ciclo de reloj durara un segundo».
*/

type Key = 'reg' | 'L1' | 'L2' | 'L3' | 'DRAM' | 'SSD' | 'DC' | 'HDD' | 'WAN';
interface Row {
  key: Key;
  label: string;
  classic: number | null; // ns, tabla de Dean y Norvig
  measured: 'L1' | 'L2' | 'L3' | 'DRAM' | null;
}
const ROWS: Row[] = [
  { key: 'reg', label: 'Registro (1 ciclo)', classic: null, measured: null },
  { key: 'L1', label: 'Caché L1', classic: 0.5, measured: 'L1' },
  { key: 'L2', label: 'Caché L2', classic: 7, measured: 'L2' },
  { key: 'L3', label: 'Caché L3', classic: null, measured: 'L3' },
  { key: 'DRAM', label: 'Memoria principal (DRAM)', classic: 100, measured: 'DRAM' },
  { key: 'SSD', label: 'SSD: leer 4 KiB al azar', classic: 150e3, measured: null },
  { key: 'DC', label: 'Red: ida y vuelta en un centro de datos', classic: 500e3, measured: null },
  { key: 'HDD', label: 'Disco duro: un posicionamiento', classic: 10e6, measured: null },
  { key: 'WAN', label: 'Red: California, Países Bajos y vuelta', classic: 150e6, measured: null },
];

const LO = -1; // log10 ns
const HI = 9;
const fmtNs = (ns: number) => (ns < 1e3 ? `${num(ns, ns < 10 ? 2 : ns < 100 ? 1 : 0)} ns` : ns < 1e6 ? `${num(ns / 1e3, ns < 1e4 ? 1 : 0)} µs` : ns < 1e9 ? `${num(ns / 1e6, ns < 1e7 ? 1 : 0)} ms` : `${num(ns / 1e9, 1)} s`);
const TICKS = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const tickLabel = (e: number) => ['100 ps', '1 ns', '10 ns', '100 ns', '1 µs', '10 µs', '100 µs', '1 ms', '10 ms', '100 ms', '1 s'][e + 1];

export default function LatencyLadder() {
  const [ghz, setGhz] = useState(5);
  const [human, setHuman] = useState(true);
  const [mine, setMine] = useState({ ...REF.latency });
  const [sel, setSel] = useState<Key>('DRAM');
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);

  const valueOf = (r: Row): number | null => (r.key === 'reg' ? 1 / ghz : r.measured ? mine[r.measured] : r.classic);
  const stacked = narrow || w < 560;
  const labelW = stacked ? 0 : Math.min(250, 0.36 * w);
  const plotX0 = labelW + 8;
  const plotX1 = w - 10;
  const rowH = stacked ? 50 : 34;
  const top = 30;
  const H = top + ROWS.length * rowH + 8;
  const X = (ns: number) => r2(plotX0 + ((Math.log10(ns) - LO) / (HI - LO)) * (plotX1 - plotX0));

  const selRow = ROWS.find((r) => r.key === sel)!;
  const v = valueOf(selRow)!;
  const l1 = mine.L1;

  return (
    <Widget
      onReset={() => {
        setGhz(5);
        setHuman(true);
        setMine({ ...REF.latency });
        setSel('DRAM');
      }}
      hint="Pincha un nivel para ver su latencia en ciclos y a escala humana. Mueve los deslizadores para poner las latencias que mida tu laboratorio."
      controls={
        <>
          <Slider label="Frecuencia del reloj" value={ghz} min={2.2} max={5.8} step={0.1} onChange={setGhz} format={(x) => `${num(x, 1)} GHz`} />
          <Toggle label="Escala humana: 1 ciclo = 1 s" checked={human} onChange={setHuman} />
          <ControlGroup title="Tus latencias medidas (ns)">
            {(['L1', 'L2', 'L3', 'DRAM'] as const).map((k) => (
              <Slider
                key={k}
                label={k}
                value={Math.log10(mine[k])}
                min={-0.5}
                max={2.6}
                step={0.01}
                onChange={(x) => setMine((m) => ({ ...m, [k]: Math.round(10 ** x * 100) / 100 }))}
                format={(x) => `${num(10 ** x, 10 ** x < 10 ? 2 : 1)} ns`}
                color="var(--viz-1)"
              />
            ))}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="Nivel" value={selRow.label} />
          <Readout label="Latencia" value={fmtNs(v)} emphasis />
          <Readout label={`Ciclos a ${num(ghz, 1)} GHz`} value={num(v * ghz, v * ghz < 10 ? 1 : 0)} />
          <Readout label="Si un ciclo durara 1 s" value={humanTime(v * ghz)} />
          <Readout label="Veces la latencia de L1" value={num(v / l1, v / l1 < 10 ? 1 : 0)} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label="Escalera logarítmica de latencias de la jerarquía de memoria" style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {TICKS.map((e) => (
            <g key={e}>
              <line x1={X(10 ** e)} x2={X(10 ** e)} y1={top - 6} y2={H - 6} stroke="var(--viz-grid)" strokeWidth={1} />
              {(!stacked || e % 2 === 1) && (
                <text x={X(10 ** e)} y={top - 12} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">
                  {tickLabel(e)}
                </text>
              )}
            </g>
          ))}
          {ROWS.map((r, i) => {
            const y0 = top + i * rowH;
            const yb = stacked ? y0 + 30 : y0 + rowH / 2;
            const val = valueOf(r)!;
            const isSel = r.key === sel;
            const color = r.key === 'reg' ? 'var(--viz-2)' : r.measured ? 'var(--viz-1)' : 'var(--ink-3)';
            const text = human ? humanTime(val * ghz) : fmtNs(val);
            const xv = X(val);
            const xEnd = r.measured && r.classic !== null ? Math.max(xv, X(r.classic) + 6) : xv;
            const textRight = xEnd < plotX1 - 70;
            return (
              <g key={r.key} onClick={() => setSel(r.key)} style={{ cursor: 'pointer' }}>
                <rect x={0} y={y0 + 1} width={w} height={rowH - 2} fill={isSel ? 'var(--accent-softer)' : 'transparent'} rx={4} />
                <text x={stacked ? 6 : labelW} y={stacked ? y0 + 14 : yb + 4} textAnchor={stacked ? 'start' : 'end'} fontSize={12} fontWeight={isSel ? 700 : 500} fill="var(--ink)">
                  {r.label}
                </text>
                <line x1={plotX0} x2={xv} y1={yb} y2={yb} stroke={color} strokeWidth={r.measured || r.key === 'reg' ? 7 : 4} strokeLinecap="round" opacity={r.measured || r.key === 'reg' ? 0.9 : 0.55} />
                {r.measured && r.classic !== null && (
                  <g>
                    <circle cx={X(r.classic)} cy={yb} r={5.5} fill="var(--surface)" stroke="var(--ink-2)" strokeWidth={1.8} />
                  </g>
                )}
                <text x={textRight ? xEnd + 8 : xv} y={textRight ? yb + 4 : yb - 8} textAnchor={textRight ? 'start' : 'end'} fontSize={11} fill="var(--ink-2)" fontWeight={600}>
                  {text}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: 'medido con pointer chasing (ejecución de referencia o tus valores)', color: 'var(--viz-1)', kind: 'line' },
            { label: 'un ciclo de reloj', color: 'var(--viz-2)', kind: 'line' },
            { label: 'cifra clásica de Dean y Norvig (hacia 2012)', color: 'var(--ink-3)', kind: 'line' },
            { label: 'cifra clásica para ese nivel de caché', color: 'var(--ink-2)', kind: 'dot' },
          ]}
        />
      </div>
      <Callout tone="info">
        <RichText
          text={`Entre un acierto en L1 y un viaje a DRAM hay un factor ${num(mine.DRAM / mine.L1, 0)}: a escala humana, de ${humanTime(mine.L1 * ghz)} a ${humanTime(mine.DRAM * ghz)}. Una lectura aleatoria de SSD serían ${humanTime(150e3 * ghz)}.`}
        />
      </Callout>
    </Widget>
  );
}
