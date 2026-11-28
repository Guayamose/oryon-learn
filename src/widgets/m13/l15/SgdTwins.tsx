import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Slider,
  Segmented,
  Readout,
  Callout,
  RichText,
  LineChart,
  rng,
  num,
} from '@/widgets/kit';
import { twinSgd } from './lib';

/*
  Interactivo 5 de m13-l15: dos SGD gemelos.
  Pregunta: ¿por qué SGD con pocas pasadas es uniformemente estable y qué papel juega la condición α ≤ 2/β?
  Modelo explícito: n puntos de R⁵ con xᵢ ~ N(0, I) normalizados a ‖xᵢ‖ ≤ 1 y etiquetas yᵢ ∈ {±1} de un modelo
  logístico fijo (semilla 7). Pérdida logística: L = 1 (pues |ℓ'| ≤ 1 y ‖x‖ ≤ 1) y β = 1/4, así que 2/β = 8.
  S' es S con el ejemplo 0 sustituido por (−x₀, y₀). Las dos ejecuciones de SGD (con reemplazo, paso constante α)
  usan la misma sucesión de índices; δ_t = ‖w_t − w'_t‖. Se promedian 96 sucesiones de índices y se dibuja también
  una trayectoria concreta. La cota de Hardt, Recht y Singer para E[δ_t] es 2Lαt/n.
*/

const D = 5;
const NS = ['50', '100', '200', '400'] as const;
type NOpt = (typeof NS)[number];

function makeData(n: number) {
  const r = rng(7);
  const wst = [1.5, -1, 0.5, 0, 0];
  const X: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = Array.from({ length: D }, () => r.normal());
    const nx = Math.hypot(...x);
    const xs = x.map((v) => v / Math.max(1, nx));
    X.push(xs);
    const m = xs.reduce((s, v, j) => s + v * wst[j], 0);
    y.push(r.uniform() < 1 / (1 + Math.exp(-2 * m)) ? 1 : -1);
  }
  return { X, y };
}

const C_MEAN = 'var(--viz-1)';
const C_SAMPLE = 'var(--viz-3)';
const C_BOUND = 'var(--ink-2)';

export default function SgdTwins({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [nOpt, setNOpt] = useState<NOpt>('100');
  const [la, setLa] = useState(0); // log2 α
  const [epochs, setEpochs] = useState(5);
  const n = Number(nOpt);
  const alpha = 2 ** la;
  const T = epochs * n;

  const data = useMemo(() => makeData(n), [n]);
  const res = useMemo(() => {
    const xAlt = data.X[0].map((v) => -v);
    return twinSgd(data.X, data.y, xAlt, data.y[0], alpha, T, 96, rng(11).uniform);
  }, [data, alpha, T]);

  const series = useMemo(() => {
    const every = Math.max(1, Math.floor(T / 400));
    const mean: [number, number][] = [];
    const bound: [number, number][] = [];
    for (let t = 1; t <= T; t += every) {
      mean.push([t, res.mean[t] > 0 ? res.mean[t] : NaN]);
      bound.push([t, (2 * alpha * t) / n]);
    }
    const sample: [number, number][] = [];
    for (let t = 1; t <= T; t++) sample.push([t, res.sample[t] > 0 ? res.sample[t] : NaN]);
    return { mean, bound, sample };
  }, [res, T, alpha, n]);

  const bT = (2 * alpha * T) / n;
  const mT = res.mean[T];
  const ymax = Math.max(bT, ...res.sample.slice(1)) * 2;
  const ymin = Math.max(1e-4, Math.min(...series.mean.filter((p) => Number.isFinite(p[1])).map((p) => p[1])) / 2);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setNOpt('100');
        setLa(0);
        setEpochs(5);
      }}
      hint={tr("Sube el paso $\\alpha$ por encima de $2/\\beta = 8$ y mira la fracción de pasos expansivos. Cambia $n$ y el número de pasadas.", "Increase step $\\alpha$ above $2/\\beta = 8$ and observe the fraction of expansive steps. Change $n$ and the number of passes.")}
      controls={
        <>
          <Slider label={tr("Paso $\\alpha$", "Step $\\alpha$")} value={la} min={-2} max={5} step={0.25} onChange={setLa} format={(v) => num(2 ** v, 2)} />
          <Slider label={tr("Pasadas por los datos", "Passes over the data")} value={epochs} min={1} max={10} step={1} onChange={setEpochs} format={(v) => String(v)} />
          <Segmented label={tr("Tamaño $n$ de la muestra", "Sample size $n$")} value={nOpt} onChange={setNOpt} options={NS.map((v) => ({ value: v, label: v }))} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Pasos $T$ = pasadas × $n$", "Steps $T$ = passes × $n$")} value={String(T)} />
          <Readout label={tr("Cota $2L\\alpha T/n$ para $\\mathbb{E}[\\delta_T]$", "Bound $2L\\alpha T/n$ for $\\mathbb{E}[\\delta_T]$")} value={num(bT, 3)} color={C_BOUND} />
          <Readout label={tr("$\\mathbb{E}[\\delta_T]$ estimada (96 ejecuciones)", "Estimated $\\mathbb{E}[\\delta_T]$ (96 runs)")} value={num(mT, 4)} emphasis color={C_MEAN} />
          <Readout label={tr("Medido / cota", "Measured / bound")} value={num(mT / bT, 3)} />
          <Readout label={tr("Pasos con el mismo ejemplo en que $\\delta$ creció", "Steps with the same example in which $\\delta$ increased")} value={`${num(100 * res.expansiveFrac, 2)} %`} />
          {alpha > 8 ? (
            <Callout tone="warn">
              <RichText text={tr("$\\alpha > 2/\\beta = 8$: la actualización ya no es no expansiva y $\\delta_t$ puede crecer aunque las dos ejecuciones usen el mismo ejemplo. La demostración deja de valer.", "$\\alpha > 2/\\beta = 8$: the update is no longer nonexpansive and $\\delta_t$ can grow even when both runs use the same example. The proof no longer applies.")} />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText text={tr("$\\alpha \\le 2/\\beta = 8$: con el mismo ejemplo, la actualización es no expansiva. $\\delta_t$ solo sube cuando se elige el ejemplo distinto (los saltos de la curva verde).", "$\\alpha \\le 2/\\beta = 8$: with the same example, the update is nonexpansive. $\\delta_t$ increases only when the differing example is selected (the jumps in the green curve).")} />
            </Callout>
          )}
        </>
      }
    >
      <LineChart
        height={300}
        hover={false}
        endDots={false}
        series={[
          { name: tr("una ejecución: $\\delta_t = \\|\\vb{w}_t - \\vb{w}'_t\\|$", "one run: $\\delta_t = \\|\\vb{w}_t - \\vb{w}'_t\\|$"), points: series.sample, color: C_SAMPLE },
          { name: tr("media sobre 96 ejecuciones", "mean over 96 runs"), points: series.mean, color: C_MEAN },
          { name: tr("cota $2L\\alpha t/n$", "bound $2L\\alpha t/n$"), points: series.bound, color: C_BOUND, dashed: true },
        ]}
        x={{ label: tr("paso t de SGD", "SGD step t"), domain: [0, T] }}
        y={{ label: tr("distancia entre gemelos", "distance between twins"), log: true, domain: [ymin, ymax] }}
      />
    </Widget>
  );
}
