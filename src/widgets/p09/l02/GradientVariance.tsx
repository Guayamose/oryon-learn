import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Legend, num, r2, rng } from '@/widgets/kit';

// Bandido explícito: A ~ N(0,1), r(A) = c + kA, score = (A, A² − 1).
// Cada punto promedia N acciones; ambas nubes emplean exactamente las mismas acciones.
const C = 4;
const K = 1;
const CLOUD_SIZE = 120;
const INITIAL_SEED = 42;
// Escala fija basada en la traza sin baseline para el lote inicial de ocho.
const LIMIT = Math.ceil(3 * Math.sqrt((3 * C * C + 12 * K * K) / 8));
type Point = { x: number; y: number };

function clouds(batch: number, seed: number) {
  const random = rng(seed);
  const without: Point[] = [];
  const withBaseline: Point[] = [];
  for (let i = 0; i < CLOUD_SIZE; i++) {
    let x0 = 0, y0 = 0, x1 = 0, y1 = 0;
    for (let j = 0; j < batch; j++) {
      const a = random.normal();
      const scoreScale = a * a - 1;
      const reward = C + K * a;
      x0 += reward * a;
      y0 += reward * scoreScale;
      x1 += (reward - C) * a;
      y1 += (reward - C) * scoreScale;
    }
    without.push({ x: x0 / batch, y: y0 / batch });
    withBaseline.push({ x: x1 / batch, y: y1 / batch });
  }
  return { without, withBaseline };
}

export default function GradientVariance({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [batch, setBatch] = useState(8);
  const [baseline, setBaseline] = useState(true);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const data = useMemo(() => clouds(batch, seed), [batch, seed]);
  const points = baseline ? data.withBaseline : data.without;
  const meanX = points.reduce((s, p) => s + p.x, 0) / points.length;
  const meanY = points.reduce((s, p) => s + p.y, 0) / points.length;
  const omitted = points.filter(p => Math.abs(p.x) > LIMIT || Math.abs(p.y) > LIMIT).length;
  const varianceWithout = (3 * C * C + 12 * K * K) / batch;
  const varianceWith = 12 * K * K / batch;
  const left = 57, right = 409, top = 20, bottom = 350;
  const x = (v: number) => r2(left + (right - left) * (v + LIMIT) / (2 * LIMIT));
  const y = (v: number) => r2(bottom - (bottom - top) * (v + LIMIT) / (2 * LIMIT));
  const ticks = [-LIMIT, 0, LIMIT];

  return <Widget layout="bottom"
    hint={en ? "Toggle the baseline and vary the batch size. Each point is the mean gradient of an independent batch. The fixed axis scale lets you compare the spread." : "Activa la línea base y cambia el tamaño de lote: cada punto es un gradiente medio de un lote independiente. La escala permanece fija para que puedas comparar la dispersión."}
    onReset={() => { setBatch(8); setBaseline(true); setSeed(INITIAL_SEED); }}
    controls={<>
      <Toggle label={en ? "Subtract the baseline b = 4" : "Restar la línea base b = 4"} checked={baseline} onChange={setBaseline} />
      <Slider label={en ? "Actions per batch" : "Acciones por lote"} value={batch} min={1} max={64} step={1} onChange={setBatch} format={v => String(v)} />
      <Button onClick={() => setSeed(s => s + 1)}>{en ? "Another reproducible sample" : "Otra muestra reproducible"}</Button>
    </>}
    readouts={<>
      <Readout label={en ? "True gradient (mean, log standard deviation)" : "Gradiente verdadero (media, log desviación)"} value="(1.00, 0.00)" color="var(--ink)" emphasis />
      <Readout label={en ? "Center of simulated cloud" : "Centro de la nube simulada"} value={`(${num(meanX, 2)}, ${num(meanY, 2)})`} color="var(--viz-1)" />
      <Readout label={en ? "Theoretical trace with baseline" : "Traza teórica con línea base"} value={num(varianceWith, 2)} color="var(--viz-3)" />
      <Readout label={en ? "Theoretical trace without baseline" : "Traza teórica sin línea base"} value={num(varianceWithout, 2)} color="var(--viz-2)" />
      <Readout label={en ? "Theoretical ratio without / with" : "Cociente teórico sin / con"} value={num(varianceWithout / varianceWith, 2)} />
      <Readout label={en ? "Points outside the plot" : "Puntos fuera del recuadro"} value={(en ? `${omitted} of ${CLOUD_SIZE}` : `${omitted} de ${CLOUD_SIZE}`)} />
    </>}>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.82rem', lineHeight: 1.5 }}>
      {en ? "A toy bandit with A standard normal, r = 4 + A, and score (A, A² − 1). Since E[A] = E[A³] = 0 and E[A²] = 1, the expectations of (4 + A)A and (4 + A)(A² − 1) are 1 and 0. The plot samples 120 batches and clips points outside the axes." : "Simulación de un bandido, no de InvertedPendulum: A es normal estándar, r = 4 + A y el score es (A, A² − 1).\n      Como E[A] = E[A³] = 0 y E[A²] = 1, las esperanzas de (4 + A)A y (4 + A)(A² − 1) son 1 y 0.\n      Se representan 120 lotes; los puntos fuera del recuadro no se dibujan."}
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', maxWidth: 600, margin: '0.45rem auto 0' }}>{en ? "Vertical axis: gradient with respect to log standard deviation" : "Eje vertical: gradiente respecto a log desviación"}</div>
    <svg viewBox="0 0 440 395" role="img" aria-label={(en ? `Gradient cloud ${baseline ? 'with' : 'without'} baseline, batch size ${batch}, true gradient (1, 0)` : `Nube de gradientes ${baseline ? 'con' : 'sin'} línea base, tamaño de lote ${batch}, gradiente verdadero (1, 0)`)} style={{ display: 'block', width: '100%', maxWidth: 600, margin: '0 auto' }}>
      <defs><clipPath id="p09l02-gradient-cloud"><rect x={left} y={top} width={right - left} height={bottom - top} /></clipPath></defs>
      {ticks.map(t => <g key={t}>
        <line x1={x(t)} y1={top} x2={x(t)} y2={bottom} stroke="var(--viz-grid)" />
        <line x1={left} y1={y(t)} x2={right} y2={y(t)} stroke="var(--viz-grid)" />
        <text x={x(t)} y={bottom + 19} textAnchor="middle" fontSize="14" fill="var(--ink-2)">{num(t, 0)}</text>
        <text x={left - 7} y={y(t) + 5} textAnchor="end" fontSize="14" fill="var(--ink-2)">{num(t, 0)}</text>
      </g>)}
      <line x1={x(0)} y1={top} x2={x(0)} y2={bottom} stroke="var(--viz-axis)" />
      <line x1={left} y1={y(0)} x2={right} y2={y(0)} stroke="var(--viz-axis)" />
      <g clipPath="url(#p09l02-gradient-cloud)">
        {points.map((p, i) => <circle key={i} cx={x(p.x)} cy={y(p.y)} r="3.2" fill={baseline ? 'var(--viz-3)' : 'var(--viz-2)'} opacity="0.72" />)}
        <circle cx={x(meanX)} cy={y(meanY)} r="5.5" fill="var(--viz-1)" stroke="var(--surface)" strokeWidth="1.5" />
        <path d={`M ${x(K) - 7} ${y(0)} L ${x(K) + 7} ${y(0)} M ${x(K)} ${y(0) - 7} L ${x(K)} ${y(0) + 7}`} stroke="var(--ink)" strokeWidth="2.5" />
      </g>
      <text x={(left + right) / 2} y="389" textAnchor="middle" fontSize="15" fill="var(--ink-2)">{en ? "Gradient with respect to the mean" : "Gradiente respecto a la media"}</text>
    </svg>
    <Legend items={[
      { label: (en ? `Batches ${baseline ? 'with' : 'without'} baseline` : `Lotes ${baseline ? 'con' : 'sin'} línea base`), color: baseline ? 'var(--viz-3)' : 'var(--viz-2)', kind: 'dot' },
      { label: (en ? "Cloud center" : "Centro de la nube"), color: 'var(--viz-1)', kind: 'dot' },
      { label: (en ? "True gradient" : "Gradiente verdadero"), color: 'var(--ink)', kind: 'line' },
    ]} />
    <div style={{ color: 'var(--ink-2)', fontSize: '0.82rem', lineHeight: 1.5, marginTop: '0.5rem' }}>
      {en ? "In this model the covariance trace is (3c² + 12k²)/N without a baseline and 12k²/N with b = c, where c = 4 and k = 1. The plotted cloud is a finite sample, so its center can differ from the exact value." : "Con este modelo, la traza de la covarianza es (3c² + 12k²)/N sin línea base y 12k²/N con b = c,\n      donde c = 4 y k = 1. La nube concreta es una muestra finita y su centro puede diferir del valor exacto."}
    </div>
  </Widget>;
}
