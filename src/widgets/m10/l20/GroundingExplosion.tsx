import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, Legend, RichText, useWidth, useNarrow, r2, VIZ, fmtCount, fmtBytes } from '@/widgets/kit';
import { BYTES_PER_ACTION } from './data';

/*
  Interactivo 3 de m10-l20: la explosión del grounding.
  Pregunta: ¿cuántas acciones instanciadas produce el dominio de logística, y cuántas sobreviven a la poda por
  alcanzabilidad relajada?
  Modelo explícito (el mismo que la lección deduce y que una celda comprueba contra el grounding real):
  C ciudades con L lugares cada una (uno es el aeropuerto), un camión por ciudad, A aviones y P paquetes.
  Objetos O = C(L + 2) + A + P. Sin tipos, un esquema de k parámetros da O^k instancias; con tipos, el producto de
  los dominios; tras la poda, solo las alcanzables: camiones dentro de su ciudad y aviones entre aeropuertos.
  La memoria multiplica por los bytes por acción medidos en Pyodide por la celda de grounding (data.ts).
*/

type Drive = 'four' | 'three';

function counts(C: number, L: number, P: number, A: number, drive: Drive) {
  const O = C * (L + 2) + A + P;
  const Pl = C * L;
  const rows = [
    { name: 'load-truck', k: 3, typed: P * C * Pl, reach: P * C * L },
    { name: 'unload-truck', k: 3, typed: P * C * Pl, reach: P * C * L },
    { name: 'load-airplane', k: 3, typed: P * A * Pl, reach: P * A * C },
    { name: 'unload-airplane', k: 3, typed: P * A * Pl, reach: P * A * C },
    drive === 'four' ? { name: 'drive-truck', k: 4, typed: C * Pl * Pl * C, reach: C * L * L } : { name: 'drive-truck', k: 3, typed: C * Pl * Pl, reach: C * L * L },
    { name: 'fly-airplane', k: 3, typed: A * C * C, reach: A * C * C },
  ].map((r) => ({ ...r, untyped: O ** r.k }));
  const tot = (key: 'untyped' | 'typed' | 'reach') => rows.reduce((t, r) => t + r[key], 0);
  return { O, rows, total: { untyped: tot('untyped'), typed: tot('typed'), reach: tot('reach') } };
}

const WHY: Record<string, string> = {
  'load-truck': 'cada camión solo carga en los lugares de su ciudad',
  'unload-truck': 'cada camión solo descarga en los lugares de su ciudad',
  'load-airplane': 'un avión solo está en aeropuertos',
  'unload-airplane': 'un avión solo está en aeropuertos',
  'drive-truck': 'un camión nunca sale de su ciudad',
  'fly-airplane': 'no se poda nada: un avión vuela entre dos aeropuertos cualesquiera',
};

const KINDS = [
  { key: 'untyped' as const, label: 'sin tipos', color: VIZ(8) },
  { key: 'typed' as const, label: 'con tipos', color: VIZ(2) },
  { key: 'reach' as const, label: 'alcanzables', color: VIZ(1) },
];

export default function GroundingExplosion() {
  const [C, setC] = useState(5);
  const [L, setL] = useState(4);
  const [P, setP] = useState(20);
  const [A, setA] = useState(2);
  const [drive, setDrive] = useState<Drive>('four');
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const { O, rows, total } = counts(C, L, P, A, drive);
  const all = [...rows, { name: 'total', k: 0, ...total }];
  const top = rows.reduce((b, r) => (r.typed / r.reach > b.typed / b.reach ? r : b), rows[0]);
  const maxV = Math.max(...all.map((r) => r.untyped));
  const decades = Math.max(2, Math.ceil(Math.log10(maxV)));
  const labelW = narrow ? 92 : 118;
  const valW = narrow ? 44 : 54;
  const barX0 = labelW + 4;
  const barW = width - barX0 - valW - 4;
  const bh = narrow ? 7 : 8;
  const rowH = 3 * bh + 12;
  const H = 18 + all.length * rowH + 8;
  const xOf = (v: number) => barX0 + (Math.log10(Math.max(1, v)) / decades) * barW;

  return (
    <Widget
      onReset={() => {
        setC(5);
        setL(4);
        setP(20);
        setA(2);
        setDrive('four');
      }}
      hint="Mueve los tamaños y compara las tres barras de cada esquema. La escala es logarítmica: cada marca es un factor 10."
      controls={
        <>
          <Slider label="Ciudades $C$" value={C} min={1} max={30} step={1} onChange={setC} format={(v) => String(v)} />
          <Slider label="Lugares por ciudad $L$" value={L} min={1} max={10} step={1} onChange={setL} format={(v) => String(v)} />
          <Slider label="Paquetes $P$" value={P} min={1} max={200} step={1} onChange={setP} format={(v) => String(v)} />
          <Slider label="Aviones $A$" value={A} min={1} max={10} step={1} onChange={setA} format={(v) => String(v)} />
          <Segmented
            label="Parámetros de drive-truck"
            value={drive}
            options={[
              { value: 'four', label: '4 (con ?city)' },
              { value: 'three', label: '3 (same-city)' },
            ]}
            onChange={setDrive}
          />
        </>
      }
      readouts={
        <>
          <Readout label="Objetos" value={fmtCount(O)} />
          <Readout label="Sin tipos" value={`${fmtCount(total.untyped)} acciones`} color={VIZ(8)} />
          <Readout label="Con tipos" value={`${fmtCount(total.typed)} acciones`} color={VIZ(2)} />
          <Readout label="Alcanzables" value={`${fmtCount(total.reach)} acciones`} color={VIZ(1)} emphasis />
          <Readout label="Memoria: con tipos → alcanzables" value={`${fmtBytes(total.typed * BYTES_PER_ACTION)} → ${fmtBytes(total.reach * BYTES_PER_ACTION)}`} />
          <Callout tone={total.typed / total.reach > 20 ? 'warn' : 'info'}>
            <RichText text={`La poda deja ${(100 * total.reach / total.typed).toFixed(total.reach / total.typed < 0.01 ? 2 : 1)} % de las acciones con tipos. Lo que más se poda ahora es ${top.name} (factor ${fmtCount(Math.round(top.typed / top.reach))}): ${WHY[top.name]}.`} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block' }} role="img" aria-label="Acciones instanciadas por esquema en escala logarítmica">
          {Array.from({ length: decades + 1 }, (_, d) => d)
            .filter((d) => decades <= 10 || d % 2 === 0)
            .map((d) => (
              <g key={d}>
                <line x1={r2(xOf(10 ** d))} x2={r2(xOf(10 ** d))} y1={14} y2={H - 6} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={r2(xOf(10 ** d))} y={10} textAnchor="middle" style={{ font: '9.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
                  {d === 0 ? '1' : `10${String(d).replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c])}`}
                </text>
              </g>
            ))}
          {all.map((r, i) => {
            const y0 = 18 + i * rowH;
            const isTot = r.name === 'total';
            return (
              <g key={r.name}>
                {isTot && <line x1={0} x2={width} y1={r2(y0 - 4)} y2={r2(y0 - 4)} stroke="var(--line)" />}
                <text x={labelW} y={r2(y0 + 1.5 * bh + 5)} textAnchor="end" style={{ font: `${isTot ? 700 : 500} ${narrow ? 10 : 11}px var(--font-mono)`, fill: 'var(--ink)' }}>
                  {r.name}
                </text>
                {!isTot && (
                  <text x={labelW} y={r2(y0 + 3 * bh + 9)} textAnchor="end" style={{ font: '9px var(--font-sans)', fill: 'var(--ink-3)' }}>
                    {`${r.k} parámetros`}
                  </text>
                )}
                {KINDS.map((k, j) => {
                  const v = r[k.key];
                  const y = y0 + j * (bh + 1);
                  return (
                    <g key={k.key}>
                      <rect x={barX0} y={r2(y)} width={r2(Math.max(1, xOf(v) - barX0))} height={bh} rx={1.5} fill={k.color} fillOpacity={0.85} />
                      <text x={r2(Math.min(xOf(v) + 3, width - valW + 2))} y={r2(y + bh - 0.5)} style={{ font: '9px var(--font-sans)', fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
                        {fmtCount(v)}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend items={KINDS.map((k) => ({ label: k.label, color: k.color, kind: 'area' as const }))} />
        </div>
      </div>
    </Widget>
  );
}
