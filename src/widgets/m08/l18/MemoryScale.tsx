import { useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, useWidth } from '@/widgets/kit';
import { MEM, fmtBytesShort, fmtCountEs, px } from './lib';

/*
  Interactivo 2 de m08-l18: «Memoria según el tamaño y la densidad».
  Pregunta: ¿cuándo una representación deja de caber en memoria, y cuándo la matriz vuelve a ser razonable?
  Barras en escala logarítmica con la cantidad de bytes de cada representación para un grafo de n vértices y grado medio d.
*/

const RAM = 16e9;
const NAMES: Record<number, string> = {
  2: '100',
  3: '1 000',
  4: '10 000',
  5: '100 000',
  6: '1 millón',
  7: '10 millones',
  8: '100 millones',
};

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

const LO = 3; // 10^3 B = 1 KB
const HI = 17; // 10^17 B
const SHORT: Record<string, string> = { mat: 'Matriz', bit: 'Bits', py: 'Listas', csr: 'CSR' };

export default function MemoryScale({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [k, setK] = useState(6);
  const [j, setJ] = useState(4);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const n = 10 ** k;
  const d = Math.min(2 ** j, n - 1);
  const m = n * d;
  const rows = [
    { key: 'mat', label: (en?"Byte matrix":"Matriz de bytes"), short: (en?"Matrix (bytes)":"Matriz (bytes)"), bytes: MEM.matrix(n), formula: 'n²' },
    { key: 'bit', label: (en?"Bit matrix":"Matriz de bits"), short: (en?"Matrix (bits)":"Matriz (bits)"), bytes: MEM.bitMatrix(n), formula: 'n²/8' },
    { key: 'py', label: (en?"Python lists":"Listas de Python"), short: (en?"Python lists":"Listas Python"), bytes: MEM.pyLists(n, m), formula: '64n + 36m' },
    { key: 'csr', label: 'CSR (int32)', short: 'CSR int32', bytes: MEM.csr32(n, m), formula: '4(n + 1 + m)' },
  ];
  const best = rows.reduce((a, b) => (b.bytes < a.bytes ? b : a));
  const csr = rows[3].bytes;
  const py = rows[2].bytes;
  const bit = rows[1].bytes;

  const compact = W < 440;
  const labW = compact ? 92 : 128;
  const left = 8 + labW;
  const right = W - (compact ? 62 : 74);
  const xOf = (b: number) => px(left + ((Math.log10(Math.max(b, 10)) - LO) / (HI - LO)) * (right - left));
  const rowH = 34;
  const top = 26;
  const H = top + rows.length * rowH + 40;
  const ticks = [3, 6, 9, 12, 15];
  const tickName: Record<number, string> = { 3: '1 KB', 6: '1 MB', 9: '1 GB', 12: '1 TB', 15: '1 PB' };

  const fits = rows.filter((r) => r.bytes <= RAM).map((r) => r.label);
  const text = (() => {
    if (en) return `With n = ${n.toLocaleString('en-US')} and mean degree ${d} (m = ${m.toLocaleString('en-US')} edges), CSR uses ${fmtBytesShort(csr)}, ${(py / csr).toFixed(1)} times less than Python lists${csr < bit ? ` and less than the bit matrix (${fmtBytesShort(bit)})` : `; here the bit matrix (${fmtBytesShort(bit)}) is already smaller`}. ${fits.length ? `Fit in 16 GB: ${fits.join(', ')}.` : 'None fit in 16 GB.'}`;
    const bits = `Con n = ${NAMES[k]} y grado medio ${d} (m = ${fmtCountEs(m)}${m >= 1e6 ? ' de' : ''} aristas), el CSR ocupa ${fmtBytesShort(csr)}`;
    const vsLists = `, ${(py / csr).toFixed(1)} veces menos que las listas de Python`;
    const vsMat = csr < bit ? ` y menos que la matriz de bits (${fmtBytesShort(bit)})` : `; aquí la matriz de bits (${fmtBytesShort(bit)}) ya es más pequeña`;
    return `${bits}${vsLists}${vsMat}. ${fits.length ? `Caben en 16 GB: ${fits.join(', ')}.` : 'Ninguna cabe en 16 GB.'}`;
  })();

  return (
    <Widget
      onReset={() => {
        setK(6);
        setJ(4);
      }}
      hint={en?"The axis is logarithmic: each tick is a thousand times the previous one. The dashed line marks 16 GB of memory. Increase n with small degree to see the matrix outgrow memory first; increase degree to d ≈ n/32 to see the crossover with the bit matrix.":"El eje es logarítmico: cada marca es mil veces la anterior. La línea discontinua marca 16 GB de memoria. Sube n con grado pequeño para ver que la matriz muere primero; sube el grado hasta d ≈ n/32 para ver el cruce con la matriz de bits."}
      controls={
        <>
          <Slider label={en?"Number of vertices n":"Número de vértices n"} value={k} min={2} max={8} step={1} onChange={(x) => setK(Math.round(x))} format={(x) => en ? (10 ** Math.round(x)).toLocaleString("en-US") : NAMES[Math.round(x)]} />
          <Slider label={en?"Mean degree d":"Grado medio d"} value={j} min={0} max={12} step={1} onChange={(x) => setJ(Math.round(x))} format={(x) => String(Math.min(2 ** Math.round(x), n - 1))} />
        </>
      }
      readouts={
        <>
          <Readout label={en?"Edges m = n·d":"Aristas m = n·d"} value={en ? m.toLocaleString("en-US") : fmtCountEs(m)} />
          <Readout label={en?"Smallest":"Más pequeña"} value={`${en ? ({mat:"Matrix",bit:"Bits",py:"Lists",csr:"CSR"} as Record<string,string>)[best.key] : SHORT[best.key]} ${fmtBytesShort(best.bytes)}`} emphasis color="var(--viz-3)" />
          <Readout label={en?"Lists ÷ CSR":"Listas ÷ CSR"} value={`${(py / csr).toFixed(1)}×`} />
          <Readout label={en?"Bit-matrix crossover":"Cruce con bits"} value={`d ≈ ${en ? (n / 32).toLocaleString("en-US") : fmtCountEs(n / 32)}`} />
          <Callout tone={csr <= RAM ? 'good' : 'warn'}>
            <RichText text={text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en?"Bytes for each graph representation on a logarithmic scale":"Bytes de cada representación de un grafo, en escala logarítmica"} style={{ display: 'block', maxWidth: '100%' }}>
          {ticks.map((t) => (
            <g key={`t${t}`}>
              <line x1={xOf(10 ** t)} x2={xOf(10 ** t)} y1={top - 6} y2={top + rows.length * rowH} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={xOf(10 ** t)} y={top + rows.length * rowH + 14} textAnchor="middle" style={txt}>
                {tickName[t]}
              </text>
            </g>
          ))}
          <line x1={xOf(RAM)} x2={xOf(RAM)} y1={top - 8} y2={top + rows.length * rowH} stroke="var(--viz-8)" strokeWidth={1.6} strokeDasharray="4 3" />
          <text x={xOf(RAM)} y={top - 11} textAnchor="middle" style={{ ...txt, fill: 'var(--viz-8)', fontWeight: 700 }}>
            16 GB
          </text>
          {rows.map((r, i) => {
            const y = top + i * rowH;
            const ok = r.bytes <= RAM;
            const col = r.key === 'csr' ? 'var(--viz-1)' : r.key === 'py' ? 'var(--viz-2)' : 'var(--viz-5)';
            return (
              <g key={r.key}>
                <text x={8} y={px(y + 15)} style={{ ...txt, fontSize: 11, fontWeight: 700, fill: 'var(--ink)' }}>
                  {compact ? r.short : r.label}
                </text>
                <text x={8} y={px(y + 28)} style={{ ...txt, fontSize: 9.5 }}>
                  {r.formula}
                </text>
                <rect x={left} y={y + 6} width={Math.max(2, px(xOf(r.bytes) - left))} height={20} rx={3} fill={col} opacity={ok ? 0.85 : 0.42} />
                {!ok && <rect x={left} y={y + 6} width={Math.max(2, px(xOf(r.bytes) - left))} height={20} rx={3} fill="none" stroke="var(--viz-8)" strokeWidth={1.4} strokeDasharray="3 2" />}
                <text x={px(xOf(r.bytes) + 6)} y={px(y + 20)} style={{ ...txt, fontSize: 10.5, fontWeight: 700, fill: 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3.5, strokeLinejoin: 'round' }}>
                  {fmtBytesShort(r.bytes)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </Widget>
  );
}
