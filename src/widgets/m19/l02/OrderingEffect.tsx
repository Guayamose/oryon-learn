import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Segmented, Slider, Widget, fmt, rng } from '@/widgets/kit';

type Order = 'xy' | 'yx';
type View = 'modelo' | 'muestras';

const X = [-3, -2, -1, 0, 1, 2, 3];
const Y = [0, 1, 2, 3];
const NOISE = 0.1;
const FLOOR = 0.05;
const SAMPLE_COUNT = 200;

// P(X=x)=1/7; P(Y=y|X=x)=0.9·1[y=|x|]+0.1/4.
const TARGET = X.map((x) => Y.map((y) => ((Math.abs(x) === y ? 1 - NOISE : 0) + NOISE / Y.length) / X.length));

/** Máxima verosimilitud poblacional entre mezclas de hasta K átomos y un fondo uniforme fijo.
 * En este ejemplo los K mayores permanecen por encima del suelo. El resto queda en FLOOR/n;
 * entre los seleccionados la masa restante es proporcional a sus probabilidades objetivo.
 */
function fitConditional(p: number[], components: number): number[] {
  const n = p.length;
  const k = Math.min(components, n);
  const floor = FLOOR / n;
  const indices = p.map((_, i) => i).sort((a, b) => p[b] - p[a] || a - b).slice(0, k);
  const selectedMass = indices.reduce((sum, i) => sum + p[i], 0);
  const remaining = 1 - (n - k) * floor;
  const result = Array(n).fill(floor) as number[];
  for (const i of indices) result[i] = remaining * p[i] / selectedMass;
  return result;
}

function fitJoint(order: Order, components: number): number[][] {
  const result = X.map(() => Y.map(() => 0));
  if (order === 'xy') {
    for (let i = 0; i < X.length; i++) {
      const marginal = TARGET[i].reduce((sum, p) => sum + p, 0);
      const conditional = fitConditional(TARGET[i].map((p) => p / marginal), components);
      for (let j = 0; j < Y.length; j++) result[i][j] = marginal * conditional[j];
    }
  } else {
    for (let j = 0; j < Y.length; j++) {
      const marginal = TARGET.reduce((sum, row) => sum + row[j], 0);
      const conditional = fitConditional(TARGET.map((row) => row[j] / marginal), components);
      for (let i = 0; i < X.length; i++) result[i][j] = marginal * conditional[i];
    }
  }
  return result;
}

function sampleCounts(joint: number[][]): number[][] {
  const random = rng(1927);
  const counts = X.map(() => Y.map(() => 0));
  for (let draw = 0; draw < SAMPLE_COUNT; draw++) {
    const u = random.uniform();
    let cumulative = 0;
    let found = false;
    for (let i = 0; i < X.length && !found; i++) {
      for (let j = 0; j < Y.length; j++) {
        cumulative += joint[i][j];
        if (u < cumulative || (i === X.length - 1 && j === Y.length - 1)) {
          counts[i][j]++;
          found = true;
          break;
        }
      }
    }
  }
  return counts;
}

function Heatmap({ title, matrix, counts = false, locale = 'es' }: { title: string; matrix: number[][]; counts?: boolean; locale?: Locale }) {
 const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontWeight: 650, color: 'var(--ink)', fontSize: 'var(--text-sm)', marginBottom: '0.4rem' }}>{title}</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1.2rem repeat(7, minmax(0, 1fr))', gap: '0.18rem', alignItems: 'stretch' }}>
        {[...Y].reverse().map((y) => <div key={`row-${y}`} style={{ display: 'contents' }}>
          <span style={{ alignSelf: 'center', textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{y}</span>
          {X.map((x, i) => {
            const value = matrix[i][y];
            const p = counts ? value / SAMPLE_COUNT : value;
            const intensity = Math.min(70, Math.round(5 + 65 * p / 0.14));
            const label = counts ? String(value) : fmt(100 * value, 1);
            return <div key={`${x}-${y}`} aria-label={`x ${x}, y ${y}: ${label}${counts ? (en ? ' samples' : ' muestras') : (en ? ' percent' : ' por ciento')}`} style={{
              minWidth: 0, aspectRatio: '1 / 1', display: 'grid', placeItems: 'center',
              borderRadius: '0.2rem', border: '1px solid var(--line)',
              background: `color-mix(in srgb, var(--viz-1) ${intensity}%, var(--surface))`,
              color: 'var(--ink)', fontSize: '0.7rem', fontVariantNumeric: 'tabular-nums',
            }}>{label}</div>;
          })}
        </div>)}
        <span aria-hidden="true" />
        {X.map((x) => <span key={x} style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{x < 0 ? `−${-x}` : x}</span>)}
      </div>
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.3rem' }}>{tr("Filas: y. Columnas: x.")} {counts ? tr("Cada número cuenta muestras; más azul indica mayor frecuencia.") : tr("Cada número es porcentaje de probabilidad; más azul indica más probabilidad.")}</div>
    </div>
  );
}

export default function OrderingEffect({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [order, setOrder] = useState<Order>('xy');
  const [components, setComponents] = useState(1);
  const [view, setView] = useState<View>('modelo');
  const model = useMemo(() => fitJoint(order, components), [order, components]);
  const samples = useMemo(() => sampleCounts(model), [model]);
  let expectedLog = 0;
  let entropy = 0;
  for (let i = 0; i < X.length; i++) for (let j = 0; j < Y.length; j++) {
    expectedLog += TARGET[i][j] * Math.log(model[i][j]);
    entropy -= TARGET[i][j] * Math.log(TARGET[i][j]);
  }
  const divergence = Math.max(0, -entropy - expectedLog);

  return (
    <Widget locale={locale}
      hint={tr("Compara los dos órdenes con un componente y después aumenta K. En «Muestras» observa la variación de 200 extracciones reproducibles.")}
      onReset={() => { setOrder('xy'); setComponents(1); setView('modelo'); }}
      controls={<>
        <Segmented label={tr("Orden")} value={order} onChange={setOrder} options={[
          { value: 'xy', label: tr("X primero") }, { value: 'yx', label: tr("Y primero") },
        ]} />
        <Slider label={tr("Componentes de cada condicional K")} value={components} min={1} max={7} step={1} onChange={setComponents} />
        <Segmented label={tr("Mostrar")} value={view} onChange={setView} options={[
          { value: 'modelo', label: tr("Modelo") }, { value: 'muestras', label: tr("Muestras") },
        ]} />
      </>}
      readouts={<div style={{ display: 'grid', gap: '0.5rem', color: 'var(--ink)', fontSize: 'var(--text-sm)', minWidth: 0 }}>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Log-verosimilitud esperada")}{""}</span><br /><strong>{fmt(expectedLog, 3)} {" "}{tr("nats por par")}{""}</strong></div>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("KL del objetivo al modelo")}{""}</span><br /><strong>{fmt(divergence, 3)} nats</strong></div>
      </div>}
    >
      <div style={{ padding: '0.25rem', minWidth: 0 }}>
        <p style={{ margin: '0 0 0.8rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("El objetivo elige X uniformemente de −3 a 3; después Y coincide con |X| con probabilidad 0.9 y es uniforme entre 0 y 3 con probabilidad 0.1.")}{"\n        "}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 14rem), 1fr))', gap: '1rem' }}>
          <Heatmap locale={locale} title={tr("Distribución objetivo")} matrix={TARGET} />
          <Heatmap locale={locale} title={view === 'modelo' ? tr("Distribución ajustada") : tr("200 muestras del modelo")} matrix={view === 'modelo' ? model : samples} counts={view === 'muestras'} />
        </div>
        <p style={{ margin: '0.8rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
          {"\n          "}{tr("La primera marginal se ajusta exactamente. Cada condicional combina un fondo uniforme de peso 0.05 con hasta K átomos; elegimos los K valores más probables y optimizamos sus pesos sobre la distribución completa. El orden y la capacidad cambian la mejor distribución representable. Las cifras son expectativas exactas bajo este ejemplo, no resultados de entrenamiento ni de datos de test.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
