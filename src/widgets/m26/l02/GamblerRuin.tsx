import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Curve, Legend, LiveTex, Plot, PointMark, Readout, Segmented, Slider, Tex, Widget, num, pct, type Vec2 } from '@/widgets/kit';

type View = 'arbol' | 'sistema';

/**
 * Probabilidad de llegar a N antes que a 0. La solución de primer paso es
 * h_k = sum_{j<k} r^j / sum_{j<N} r^j, r=(1-p)/p. Se restan los mayores
 * exponentes antes de exponenciar para evitar desbordamiento y cancelación
 * cerca de p=1/2. Los extremos p=0 y p=1 no forman parte del control.
 */
function successProbabilities(N: number, p: number): number[] {
  const logRatio = Math.log1p(-p) - Math.log(p);
  const maxExponent = Math.max(0, (N - 1) * logRatio);
  const weights = Array.from({ length: N }, (_, j) => Math.exp(j * logRatio - maxExponent));
  const total = weights.reduce((sum, w) => sum + w, 0);
  let cumulative = 0;
  const values = [0];
  for (const weight of weights) {
    cumulative += weight;
    values.push(cumulative / total);
  }
  values[N] = 1;
  return values;
}

function percentage(x: number): string {
  return x > 0 && x < 0.0001 ? '< 0.01 %' : pct(x, 2);
}

/** El árbol de una apuesta conduce a las ecuaciones que gobiernan toda la curva de absorción. */
export default function GamblerRuin({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [N, setN] = useState(10);
  const [k, setK] = useState(3);
  const [winPercent, setWinPercent] = useState(48);
  const [view, setView] = useState<View>('arbol');
  const p = winPercent / 100;
  const q = 1 - p;
  const h = useMemo(() => successProbabilities(N, p), [N, p]);
  // Reflejar el paseo evita perder una probabilidad de ruina minúscula al restar h de 1.
  const ruin = useMemo(() => successProbabilities(N, q)[N - k], [N, q, k]);
  const curve: Vec2[] = h.map((value, i) => [i, value]);
  const leftTerm = q * h[k - 1];
  const rightTerm = p * h[k + 1];

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Cambia p, el capital inicial y el objetivo; compara el árbol con el sistema y prueba p = 50 %.")}
      onReset={() => { setN(10); setK(3); setWinPercent(48); setView('arbol'); }}
      controls={
        <>
          <Slider label={tr("Probabilidad de ganar una apuesta")} value={winPercent} min={5} max={95} step={1} onChange={setWinPercent} format={(v) => `${v} %`} />
          <Slider label={tr("Objetivo N")} value={N} min={5} max={30} step={1} onChange={(v) => { setN(v); setK((current) => Math.min(current, v - 1)); }} />
          <Slider label={tr("Capital inicial k")} value={k} min={1} max={N - 1} step={1} onChange={setK} />
          <Segmented label={tr("Primer paso")} value={view} onChange={setView} options={[
            { value: 'arbol', label: tr("Árbol") },
            { value: 'sistema', label: tr("Sistema") },
          ]} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Llegar a N antes que a 0")} value={percentage(h[k])} color="var(--viz-1)" emphasis />
          <Readout label={tr("Ruina antes de alcanzar N")} value={percentage(ruin)} />
          <Readout label={tr("Referencia con moneda justa")} value={percentage(k / N)} />
        </>
      }
    >
      <Plot x={[0, N]} y={[-0.04, 1.04]} equal={false} height={235} margin={{ left: 40, right: 18, bottom: 24, top: 10 }} xLabel={tr("capital inicial")} yLabel="h" ariaLabel={tr("Probabilidad de alcanzar el objetivo antes de la ruina según el capital inicial")}>
        <Curve points={[[0, 0], [N, 1]]} color="var(--ink-2)" dashed width={1.5} />
        <Curve points={curve} color="var(--viz-1)" width={3} />
        <PointMark at={[k, h[k]]} color="var(--viz-1)" r={5} />
      </Plot>
      <Legend items={[
        { label: tr("Probabilidad de alcanzar N"), color: 'var(--viz-1)', kind: 'line' },
        { label: tr("Moneda justa: k / N"), color: 'var(--ink-2)', kind: 'dash' },
      ]} />

      {view === 'arbol' ? (
        <div style={{ padding: '0.8rem 0.5rem 0.3rem', textAlign: 'center' }}>
          <div style={{ color: 'var(--ink)', fontWeight: 650 }}>{""}{tr("Capital inicial")}{" "}{k}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem', marginTop: '0.6rem' }}>
            <div style={{ minWidth: 0, padding: '0.5rem', border: '1px solid var(--line)', borderRadius: '0.5rem' }}>
              <div style={{ color: 'var(--ink-2)' }}>{""}{tr("↙ Pierde con")}{" "}{percentage(q)}</div>
              <div>Capital {k - 1}</div>
              <div>{""}{tr("Alcanza N después:")}{" "}{percentage(h[k - 1])}</div>
            </div>
            <div style={{ minWidth: 0, padding: '0.5rem', border: '1px solid var(--line)', borderRadius: '0.5rem' }}>
              <div style={{ color: 'var(--ink-2)' }}>{""}{tr("↘ Gana con")}{" "}{percentage(p)}</div>
              <div>Capital {k + 1}</div>
              <div>{""}{tr("Alcanza N después:")}{" "}{percentage(h[k + 1])}</div>
            </div>
          </div>
          <div style={{ marginTop: '0.6rem', color: 'var(--ink-2)' }}>
            {"\n            "}{tr("Aportaciones al éxito:")}{" "}{percentage(leftTerm)} + {percentage(rightTerm)} ≈ {percentage(h[k])}.
          </div>
        </div>
      ) : (
        <div style={{ padding: '0.8rem 0.5rem 0.3rem', textAlign: 'center' }}>
          <LiveTex tex={String.raw`h_0=0,\qquad h_N=1`} />
          <LiveTex tex={String.raw`h_i=(1-p)h_{i-1}+ph_{i+1}`} caption={en ? String.raw`For $1\le i<N$.` : String.raw`Para $1\le i<N$.`} />
          <div style={{ color: 'var(--ink-2)', marginTop: '0.35rem' }}>
            {"\n            "}{tr("Una ecuación por capital interior: la fila seleccionada es")}{" "}<Tex>{String.raw`h_{${k}}=${num(q, 2)}h_{${k - 1}}+${num(p, 2)}h_{${k + 1}}`}</Tex>.
          </div>
        </div>
      )}
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.5rem 0' }}>
        {"\n        "}{tr("Cada apuesta cambia el capital en una unidad y 0 y N son absorbentes. La curva se calcula exactamente a partir de las ecuaciones de primer paso, no mediante simulación.")}{"\n      "}</p>
    </Widget>
  );
}
