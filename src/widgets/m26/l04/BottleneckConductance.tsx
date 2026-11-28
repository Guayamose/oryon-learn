import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, num, pct, r2, useNarrow } from '@/widgets/kit';

const N = 6;
const EPS = 0.25;
const LIMIT = 10000;
type Point = [number, number];

/** Dos triángulos de peso 1 unidos por una arista de peso w; paseo perezoso 1/2. */
function graph(w: number) {
  const W = Array.from({ length: N }, () => Array<number>(N).fill(0));
  for (const group of [[0, 1, 2], [3, 4, 5]]) {
    for (const i of group) for (const j of group) if (i !== j) W[i][j] = 1;
  }
  W[2][3] = w;
  W[3][2] = w;
  const degree = W.map((row) => row.reduce((a, b) => a + b, 0));
  const volume = degree.reduce((a, b) => a + b, 0);
  const pi = degree.map((d) => d / volume);
  const P = W.map((row, i) => row.map((v, j) => (i === j ? 0.5 : 0) + v / (2 * degree[i])));

  // Busca TODOS los subconjuntos no vacíos con masa estacionaria <= 1/2.
  let conductance = Infinity;
  let cutMask = 0;
  for (let mask = 1; mask < (1 << N) - 1; mask++) {
    let vol = 0;
    let boundary = 0;
    for (let i = 0; i < N; i++) if ((mask & (1 << i)) !== 0) {
      vol += degree[i];
      for (let j = 0; j < N; j++) if ((mask & (1 << j)) === 0) boundary += W[i][j];
    }
    if (vol > volume / 2 + 1e-10) continue;
    const phi = boundary / (2 * vol); // el factor 1/2 es la pereza
    if (phi < conductance - 1e-12) { conductance = phi; cutMask = mask; }
  }

  // La semejanza D^{1/2} P D^{-1/2} es simétrica. Al intercambiar islas y
  // permutar los dos vértices no puente de cada triángulo se reduce a dos bloques 2x2.
  const b = w / (2 + w);
  const delta = Math.sqrt((0.5 + b) ** 2 + 4 / (2 + w));
  const oddPlus = (0.5 - b + delta) / 2;
  const oddMinus = (0.5 - b - delta) / 2;
  const evenOther = (w - 2) / (2 * (w + 2));
  const eigenvalues = [1, 0.25, 0.25, (1 + evenOther) / 2, (1 + oddPlus) / 2, (1 + oddMinus) / 2].sort((a, b) => b - a);
  const gap = Math.max(0, 1 - eigenvalues[1]);
  return { W, pi, P, volume, conductance, cutMask, gap };
}

/** Distribuciones desde todos los inicios y distancia máxima, sin simulación. */
function dynamics(P: number[][], pi: number[], horizon: number, disconnected: boolean) {
  let rows = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => Number(i === j)));
  let mix: number | null = null;
  const worst: Point[] = [];
  const fromOne: Point[] = [];
  let final = [...rows[0]];
  for (let n = 0; n <= LIMIT; n++) {
    const distances = rows.map((row) => 0.5 * row.reduce((s, x, j) => s + Math.abs(x - pi[j]), 0));
    const maximum = Math.max(...distances);
    if (n <= horizon) {
      worst.push([n, maximum]);
      fromOne.push([n, distances[0]]);
    }
    if (n === horizon) final = [...rows[0]];
    if (mix === null && maximum <= EPS) mix = n;
    if (n >= horizon && (mix !== null || disconnected)) break;
    rows = rows.map((row) => P[0].map((_, j) => row.reduce((sum, x, i) => sum + x * P[i][j], 0)));
  }
  return { worst, fromOne, mix, final };
}

export default function BottleneckConductance({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [weight, setWeight] = useState(0.5);
  const [horizon, setHorizon] = useState(80);
  const narrow = useNarrow();
  const model = useMemo(() => graph(weight), [weight]);
  const evolution = useMemo(() => dynamics(model.P, model.pi, horizon, weight === 0), [model, horizon, weight]);
  const points: Point[] = narrow
    ? [[65, 65], [255, 65], [160, 135], [160, 265], [65, 335], [255, 335]]
    : [[55, 65], [55, 195], [185, 130], [375, 130], [505, 65], [505, 195]];
  const edges: [number, number][] = [[0, 1], [0, 2], [1, 2], [3, 4], [3, 5], [4, 5], [2, 3]];
  const cutNodes = Array.from({ length: N }, (_, i) => i + 1).filter((i) => (model.cutMask & (1 << (i - 1))) !== 0).join(', ');
  const mixing = evolution.mix === null ? (weight === 0 ? '∞' : `>${LIMIT}`) : String(evolution.mix);
  const probability = weight / model.volume; // flujo en ambas direcciones por paso, en π
  const lastWorst = evolution.worst[horizon][1];

  return (
    <Widget locale={locale}
      hint={tr("Reduce el peso del puente y observa la distancia máxima. Luego engrosa el puente: el corte que minimiza la conductancia puede cambiar.")}
      onReset={() => { setWeight(0.5); setHorizon(80); }}
      controls={
        <>
          <Slider label={tr("Peso de la arista puente")} value={weight} min={0} max={8} step={0.05} onChange={setWeight} format={(v) => num(v, 2)} />
          <Slider label={tr("Paso observado")} value={horizon} min={10} max={500} step={5} onChange={setHorizon} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Conductancia mínima Φ")} value={num(model.conductance, 4)} emphasis />
          <Readout label={tr("Hueco espectral 1 − λ₂")} value={num(model.gap, 4)} />
          <Readout label={tr("Tiempo de mezcla, ε = 0.25")} value={mixing} />
          <Readout label={tr("Distancia máxima en este paso")} value={num(lastWorst, 4)} />
          <Readout label={tr("Cruces esperados por 100 pasos en estacionaria")} value={num(100 * probability, 2)} />
        </>
      }
    >
      <div style={{ minWidth: 0, padding: '0.25rem' }}>
        <svg viewBox={narrow ? '0 0 340 400' : '0 0 560 260'} role="img" aria-label={tr("Dos triángulos conectados por un puente de peso ajustable; el anillo naranja marca un corte de conductancia mínima y el tamaño de cada nodo muestra su probabilidad en el paso seleccionado.")} style={{ display: 'block', width: '100%', height: 'auto' }}>
          {edges.map(([i, j], k) => <line key={k} x1={points[i][0]} y1={points[i][1]} x2={points[j][0]} y2={points[j][1]} stroke={k === 6 ? 'var(--viz-8)' : 'var(--ink-3)'} opacity={k === 6 ? 1 : 0.65} strokeWidth={k === 6 ? (weight === 0 ? 0 : r2(1.5 + 2 * Math.sqrt(weight))) : 2} />)}
          {points.map(([x, y], i) => <g key={i}>
            <circle cx={x} cy={y} r={r2(10 + 22 * Math.sqrt(evolution.final[i]))} fill={i < 3 ? 'var(--viz-1)' : 'var(--viz-5)'} stroke={(model.cutMask & (1 << i)) !== 0 ? 'var(--viz-2)' : 'var(--viz-surface)'} strokeWidth={(model.cutMask & (1 << i)) !== 0 ? 3 : 2} />
            <text x={x > 480 || (!narrow && i === 3) ? x - 18 : x + 18} y={y <= 65 || (narrow && i === 3) ? y - 24 : y + 36} textAnchor={x > 480 || (!narrow && i === 3) ? 'end' : 'start'} fill="var(--ink-2)" fontSize="12">{i + 1}: {pct(evolution.final[i], 1)}</text>
          </g>)}
        </svg>
        <p style={{ margin: '0.4rem 0 0.7rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Los anillos marcan un conjunto minimizador:")}{" "}{cutNodes}{""}{tr(". El tamaño muestra la ley tras")}{" "}{horizon} {" "}{tr("pasos desde el nodo 1. Si hay varios cortes mínimos se muestra uno.")}{" "}{weight === 0 ? tr("Con el puente cortado, las islas son clases cerradas; la distribución proporcional al grado es estacionaria, pero no es la única.") : tr("La distribución estacionaria es proporcional al grado ponderado.")}
        </p>
        <LineChart series={[
          { name: tr("Máximo sobre los inicios"), points: evolution.worst, color: 'var(--viz-1)' },
          { name: tr("Inicio en el nodo 1"), points: evolution.fromOne, color: 'var(--viz-5)', dashed: true },
        ]} x={{ label: tr("pasos"), domain: [0, horizon] }} y={{ label: tr("distancia total"), domain: [0, 1] }} height={230} endDots={false} hover={false} />
        <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Cada arista interna tiene peso 1; en cada paso el paseo permanece quieto con probabilidad 1/2 y, si se mueve, elige un vecino según su peso. La conductancia se calcula enumerando los subconjuntos con masa estacionaria hasta 1/2; el tiempo de mezcla usa la distancia máxima exacta a esa ley y umbral 0.25. Los cruces son una esperanza teórica en estacionaria, no un conteo simulado.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
