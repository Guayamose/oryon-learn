import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { LineChart, Slider, Widget, num, pct, rng, type Series } from '@/widgets/kit';

const N = 1000;

/** Histograma reproducible: muestra de una mezcla conocida, redondeada y recortada a [0,255]. */
function makeHistogram(): number[] {
  const random = rng(1919);
  const counts = Array(256).fill(0) as number[];
  for (let i = 0; i < N; i++) {
    const left = random.uniform() < 0.6;
    const u = Math.max(Number.EPSILON, random.uniform());
    const x = (left ? 60 : 190) + (left ? 12 : 18) * Math.log(u / (1 - u));
    counts[Math.max(0, Math.min(255, Math.round(x)))]++;
  }
  return counts;
}

const HISTOGRAM = makeHistogram();
const SOFTMAX_NLL = -HISTOGRAM.reduce((sum, count) => count > 0 ? sum + (count / N) * Math.log(count / N) : sum, 0);

function softplus(x: number): number {
  return x > 0 ? x + Math.log1p(Math.exp(-x)) : Math.log1p(Math.exp(x));
}
const logSigmoid = (x: number) => -softplus(-x);

/** Log de la masa exacta tras redondear y recortar, sin restar dos sigmoides cercanas. */
function logMass(x: number, mu: number, scale: number): number {
  const a = (x + 0.5 - mu) / scale;
  const b = (x - 0.5 - mu) / scale;
  if (x === 0) return logSigmoid(a);
  if (x === 255) return logSigmoid(-b);
  return logSigmoid(a) + logSigmoid(-b) + Math.log(-Math.expm1(b - a));
}

function mixtureLogMass(x: number, mu1: number, scale1: number, mu2: number, scale2: number, weight: number): number {
  const a = Math.log(weight) + logMass(x, mu1, scale1);
  const b = Math.log1p(-weight) + logMass(x, mu2, scale2);
  const max = Math.max(a, b);
  return max + Math.log(Math.exp(a - max) + Math.exp(b - max));
}

export default function DiscretizedLogistic({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [mu1, setMu1] = useState(100);
  const [scale1, setScale1] = useState(24);
  const [mu2, setMu2] = useState(155);
  const [scale2, setScale2] = useState(24);
  const [weight, setWeight] = useState(0.5);
  const [selected, setSelected] = useState(128);
  const logs = useMemo(() => Array.from({ length: 256 }, (_, x) => mixtureLogMass(x, mu1, scale1, mu2, scale2, weight)), [mu1, scale1, mu2, scale2, weight]);
  const probs = useMemo(() => logs.map(Math.exp), [logs]);
  const modelNll = -HISTOGRAM.reduce((sum, count, x) => sum + (count / N) * logs[x], 0);
  const sum = probs.reduce((total, value) => total + value, 0);
  const series: Series[] = [
    { name: tr("Histograma y softmax empírica (límite)"), color: 'var(--ink-2)', points: HISTOGRAM.map((count, x) => [x, 100 * count / N]) },
    { name: tr("Mezcla logística discretizada"), color: 'var(--viz-1)', points: probs.map((p, x) => [x, 100 * p]) },
  ];

  return (
    <Widget locale={locale}
      hint={tr("Mueve las medias, escalas y el peso; selecciona una intensidad. Acerca una media a 0 o 255 para observar la masa de las colas.")}
      onReset={() => { setMu1(100); setScale1(24); setMu2(155); setScale2(24); setWeight(0.5); setSelected(128); }}
      controls={<>
        <Slider label={tr("Media del componente 1")} value={mu1} min={0} max={255} step={1} onChange={setMu1} color="var(--viz-2)" />
        <Slider label={tr("Escala del componente 1")} value={scale1} min={1} max={60} step={1} onChange={setScale1} color="var(--viz-2)" />
        <Slider label={tr("Media del componente 2")} value={mu2} min={0} max={255} step={1} onChange={setMu2} color="var(--viz-3)" />
        <Slider label={tr("Escala del componente 2")} value={scale2} min={1} max={60} step={1} onChange={setScale2} color="var(--viz-3)" />
        <Slider label={tr("Peso del componente 1")} value={weight} min={0} max={1} step={0.01} onChange={setWeight} format={(v) => pct(v, 0)} />
        <Slider label={tr("Intensidad seleccionada")} value={selected} min={0} max={255} step={1} onChange={setSelected} />
      </>}
      readouts={<div style={{ display: 'grid', gap: '0.5rem', minWidth: 0, fontSize: 'var(--text-sm)' }}>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Masa de la mezcla en")}{" "}{selected}</span><br /><strong>{pct(probs[selected], 3)}</strong></div>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Masa en 0 / 255")}{""}</span><br /><strong>{pct(probs[0], 3)} / {pct(probs[255], 3)}</strong></div>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Suma de las 256 masas")}{""}</span><br /><strong>{num(sum, 6)}</strong></div>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("NLL de la mezcla")}{""}</span><br /><strong>{num(modelNll, 3)} {" "}{tr("nats por intensidad")}{""}</strong></div>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("NLL de la softmax empírica")}{""}</span><br /><strong>{num(SOFTMAX_NLL, 3)} {" "}{tr("nats por intensidad")}{""}</strong></div>
      </div>}
    >
      <div style={{ padding: '0.25rem', minWidth: 0 }}>
        <p style={{ margin: '0 0 0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("La curva azul asigna masa a cada una de las 256 intensidades; la gris muestra sus frecuencias en un histograma reproducible.")}{"\n        "}</p>
        <LineChart series={series} x={{ label: tr("Intensidad"), domain: [0, 255] }} y={{ label: tr("Masa (%)"), domain: [0, Math.max(0.01, 100 * Math.max(...probs, ...HISTOGRAM.map((v) => v / N)) * 1.1)] }} height={270} marker={selected} endDots={false} />
        <p style={{ margin: '0.3rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
          {"\n          "}{tr("El histograma contiene 1000 extracciones con semilla fija de dos logísticas de medias 60 y 190, escalas 12 y 18 y pesos 0.6 y 0.4, redondeadas y recortadas a [0, 255]. La distribución de frecuencias minimiza la NLL en ese mismo histograma. Como algunas frecuencias son cero, una softmax de logits finitos solo alcanza este óptimo en el límite, llevando sus logits a menos infinito. Esta comparación no mide generalización. Las probabilidades de 0 y 255 incluyen las colas completas, no solo el intervalo de anchura 1.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
