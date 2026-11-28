import type { Locale } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { LineChart, Slider, Widget, num, type Series } from '@/widgets/kit';

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const grid = Array.from({ length: 401 }, (_, i) => sigmoid(-8 + i * 16 / 400));
const losses: (Series & { nameEn: string })[] = [
  { name: 'Saturante: log(1 − D)', nameEn: 'Saturating: log(1 − D)', color: 'var(--viz-1)', points: grid.map(d => [d, Math.log1p(-d)]) },
  { name: 'No saturante: −log D', nameEn: 'Non-saturating: −log D', color: 'var(--viz-2)', points: grid.map(d => [d, -Math.log(d)]) },
];
const slopes: (Series & { nameEn: string })[] = [
  { name: 'Saturante: −D', nameEn: 'Saturating: −D', color: 'var(--viz-1)', points: grid.map(d => [d, -d]) },
  { name: 'No saturante: D − 1', nameEn: 'Non-saturating: D − 1', color: 'var(--viz-2)', points: grid.map(d => [d, d - 1]) },
];

/** Compara las pérdidas del generador y sus derivadas respecto al logit del discriminador. */
export default function GanGradients({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [logit, setLogit] = useState(-4);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const d = sigmoid(logit);
  return <Widget locale={locale}
    hint={en ? "Lower the logit and compare the losses with their slopes with respect to the logit." : "Reduce el logit y compara la altura de las pérdidas con sus pendientes respecto al logit."}
    layout="bottom"
    onReset={() => setLogit(-4)}
    controls={<Slider label={en ? "Logit a for a fake sample" : "Logit a de una muestra falsa"} value={logit} min={-8} max={8} step={0.1} onChange={setLogit} />}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>D = σ(a)</span><br /><strong>{num(d, 4)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Saturating slope" : "Pendiente saturante"}</span><br /><strong>{num(-d, 4)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Non-saturating slope" : "Pendiente no saturante"}</span><br /><strong>{num(d - 1, 4)}</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ margin: '0 0 0.5rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? "For a fake sample, D = σ(a). The vertical line marks the selected value." : "Para una muestra falsa, D = σ(a). La línea vertical marca el valor seleccionado."}</p>
      {mounted ? <>
        <LineChart series={losses.map(({ nameEn, ...s }) => ({ ...s, name: en ? nameEn : s.name }))} x={{ label: 'D', domain: [0, 1] }} y={{ label: (en ? "Loss" : "Pérdida"), domain: [-8.1, 8.1] }} marker={d} height={230} endDots={false} hover={false} />
        <div style={{ marginTop: '0.8rem' }}>
          <LineChart series={slopes.map(({ nameEn, ...s }) => ({ ...s, name: en ? nameEn : s.name }))} x={{ label: 'D', domain: [0, 1] }} y={{ label: 'dL/da', domain: [-1, 0] }} marker={d} height={230} endDots={false} hover={false} />
        </div>
      </> : <div style={{ minHeight: 490 }} />}
      <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
        {en ? "Both losses are minimized with respect to the generator. Their derivatives with respect to logit a are −D and D−1. As D approaches zero, the first slope tends to zero and the second tends to −1. These derivatives include the derivative of the sigmoid. The generator parameter gradient also multiplies by ∂a/∂θ, which itself can be small or zero." : "Ambas pérdidas se minimizan respecto al generador. Sus derivadas respecto al logit a son −D y D−1, respectivamente. Cuando D se aproxima a cero, la primera pendiente tiende a cero y la segunda a −1. Estas no son pendientes respecto a D: incluyen la derivada de la sigmoide. El gradiente de los parámetros del generador multiplica además por ∂a/∂θ, que también puede ser pequeño o nulo."}
      </p>
    </div>
  </Widget>;
}
