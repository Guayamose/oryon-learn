import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
import data from './cifar_control.json';

const classNames = ['avión', 'automóvil', 'pájaro', 'gato', 'ciervo', 'perro', 'rana', 'caballo', 'barco', 'camión'];
const classNamesEn = ['airplane', 'automobile', 'bird', 'cat', 'deer', 'dog', 'frog', 'horse', 'ship', 'truck'];

type Kind = 'test' | 'shift' | 'color';
type Metric = 'pixel' | 'pooled' | 'shift';
type Count = '1000' | '50000';
type Row = { kind: string; query: number; count: number; metric: string; n1: number; d1: number; n2: number; d2: number };

const rowsAll = data.rows as Row[];
const neighbors = data.neighbors as Record<string, string>;
const labels = data.labels as Record<string, number>;
const kindText: Record<Kind, string> = { test: 'Test real', shift: 'Copia desplazada', color: 'Copia recoloreada' };
const kindTextEn: Record<Kind, string> = { test: 'Real test', shift: 'Shifted copy', color: 'Recolored copy' };

// Coordenadas de la tira de puntos (viewBox 400 × 100). Vecinos y originales son imágenes de train.
const X0 = 64, X1 = 388;
const px = (v: number, max: number) => Math.round((X0 + (X1 - X0) * Math.min(v, max) / max) * 100) / 100;

function Strip({ y, values, max, line, lineLabel, current, flag, label }: {
  y: number; values: number[]; max: number; line: number; lineLabel: string; current: number; flag: (v: number) => boolean; label: string;
}) {
  return <g>
    <text x={2} y={y + 5} fontSize={14} fill="var(--ink-2)">{label}</text>
    <line x1={X0} x2={X1} y1={y} y2={y} stroke="var(--viz-axis)" strokeWidth={1} />
    <text x={X0} y={y + 20} fontSize={12} fill="var(--ink-3)" textAnchor="middle">0</text>
    <text x={X1} y={y + 20} fontSize={12} fill="var(--ink-3)" textAnchor="middle">{num(max, max < 1 ? 1 : 0)}</text>
    <line x1={px(line, max)} x2={px(line, max)} y1={y - 12} y2={y + 8} stroke="var(--viz-2)" strokeWidth={2} strokeDasharray="4 3" />
    <text x={px(line, max)} y={y - 15} fontSize={12} fill="var(--viz-2)" textAnchor="middle">{lineLabel}</text>
    {values.map((v, i) => <circle key={i} cx={px(v, max)} cy={y} r={i === current ? 6.5 : 4.5}
      fill={flag(v) ? 'var(--viz-2)' : 'var(--viz-1)'} stroke={i === current ? 'var(--ink)' : 'none'} strokeWidth={1.5} opacity={0.9} />)}
  </g>;
}

function Tile({ title, src, alt, caption, frame }: { title: string; src: string; alt: string; caption: string; frame: string }) {
  return <figure style={{ minWidth: 0, margin: 0 }}>
    <figcaption style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginBottom: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><strong>{title}</strong></figcaption>
    <img src={src} alt={alt} style={{ display: 'block', width: '100%', imageRendering: 'pixelated', outline: `3px solid ${frame}`, outlineOffset: -3 }} />
    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: 4, overflowWrap: 'anywhere' }}>{caption}</div>
  </figure>;
}

export default function NearestNeighborAudit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names = en ? classNamesEn : classNames;
  const kinds = en ? kindTextEn : kindText;
  const [kind, setKind] = useState<Kind>('shift');
  const [metric, setMetric] = useState<Metric>('pixel');
  const [count, setCount] = useState<Count>('50000');
  const [query, setQuery] = useState(0);
  const [threshold, setThreshold] = useState(0.15);
  const reset = () => { setKind('shift'); setMetric('pixel'); setCount('50000'); setQuery(0); setThreshold(0.15); };

  const rows = rowsAll.filter(r => r.kind === kind && r.count === Number(count) && r.metric === metric).sort((a, b) => a.query - b.query);
  const row = rows[query];
  const meta = data.queries.find(q => q.kind === kind && q.query === query)!;
  const ratios = rows.map(r => r.d1 / r.d2);
  const below = rows.filter(r => r.d1 <= threshold).length;
  const ratioHits = ratios.filter(v => v < 1 / 3).length;
  const isCopy = kind !== 'test';
  const recovered = rows.filter(r => r.n1 === r.query).length;
  const alert = row.d1 <= threshold;
  const neutral = 'var(--line-strong)';

  return <Widget onReset={reset}
    hint={en ? "Copies come from known training images. Find which distance recovers the original and which threshold would separate copies from test images." : "Las copias proceden de imágenes de entrenamiento conocidas. Busca con qué distancia vuelve a aparecer el original y qué umbral separaría copias de imágenes de test."}
    controls={<>
      <Segmented label={en ? "Query" : "Consulta"} value={kind} onChange={setKind} options={[{ value: 'test', label: en ? 'Real test' : 'Test real' }, { value: 'shift', label: en ? 'Shifted 2 px' : 'Desplazada 2 px' }, { value: 'color', label: en ? 'Recolored' : 'Recoloreada' }]} />
      <Segmented label={en ? "Distance" : "Distancia"} value={metric} onChange={setMetric} options={[{ value: 'pixel', label: en ? 'Pixels' : 'Píxeles' }, { value: 'pooled', label: en ? '8×8 blocks' : 'Bloques 8×8' }, { value: 'shift', label: en ? 'Pixels ±2 px' : 'Píxeles ±2 px' }]} />
      <Segmented label={en ? "Reference images" : "Imágenes de referencia"} value={count} onChange={setCount} options={[{ value: '1000', label: en ? '1,000' : '1.000' }, { value: '50000', label: en ? '50,000' : '50.000' }]} />
      <Slider label={en ? "Query number" : "Consulta número"} value={query} min={0} max={7} step={1} onChange={setQuery} />
      <Slider label={en ? "Distance threshold δ" : "Umbral de distancia δ"} value={threshold} min={0} max={0.3} step={0.01} onChange={setThreshold} format={v => num(v, 2)} />
    </>}
    readouts={<>
      <Readout label={en ? "d₁ (nearest neighbor)" : "d₁ (vecino más cercano)"} value={num(row.d1, 3)} emphasis />
      <Readout label="d₁/d₂" value={num(row.d1 / row.d2, 2)} />
      <Readout label="d₁ ≤ δ" value={`${below} ${en ? 'of' : 'de'} 8`} color="var(--viz-2)" />
      <Readout label="d₁/d₂ < 1/3" value={`${ratioHits} ${en ? 'of' : 'de'} 8`} />
      {isCopy && <Readout label={en ? "Original recovered" : "Original recuperado"} value={`${recovered} ${en ? 'of' : 'de'} 8`} />}
    </>}>
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${isCopy ? 3 : 2},minmax(0,1fr))`, gap: 12, maxWidth: isCopy ? 480 : 330, margin: '0 auto' }}>
      <Tile title={`${en ? 'Query' : 'Consulta'} #${query}`} src={meta.image} alt={`${en ? 'Query' : 'Consulta'}: ${kinds[kind]} ${query}`}
        caption={`${kinds[kind]} · ${names[meta.label]}`} frame={neutral} />
      <Tile title={`${en ? 'Neighbor' : 'Vecino'} #${row.n1}`} src={neighbors[String(row.n1)]} alt={`${en ? 'Nearest neighbor, training' : 'Vecino más cercano, entrenamiento'} ${row.n1}`}
        caption={`${names[labels[String(row.n1)]]}${isCopy ? (row.n1 === query ? (en ? ' · is the original' : ' · es el original') : (en ? ' · is not the original' : ' · no es el original')) : ''}`}
        frame={alert ? 'var(--viz-2)' : neutral} />
      {isCopy && <Tile title={`Original #${query}`} src={neighbors[String(query)]} alt={`${en ? 'Original training image' : 'Imagen original de entrenamiento'} ${query}`}
        caption={names[labels[String(query)]]} frame={neutral} />}
    </div>
    <svg viewBox="0 0 400 100" style={{ display: 'block', width: '100%', maxWidth: 560, margin: '14px auto 0' }} role="img"
      aria-label={en ? "Distances d1 and ratios d1/d2 for eight queries against the threshold and 1/3 criterion" : "Distancias d1 y cocientes d1/d2 de las ocho consultas frente al umbral y al criterio 1/3"}>
      <Strip y={28} label="d₁" values={rows.map(r => r.d1)} max={0.3} line={threshold} lineLabel={`δ=${num(threshold, 2)}`} current={query} flag={v => v <= threshold} />
      <Strip y={76} label="d₁/d₂" values={ratios} max={1} line={1 / 3} lineLabel="1/3" current={query} flag={v => v < 1 / 3} />
    </svg>
  </Widget>;
}
