import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  Curve,
  PointMark,
  Slider,
  Readout,
  Callout,
  Legend,
  RichText,
  Player,
  useStepper,
  ROLE,
} from '@/widgets/kit';
import { Bars, PlotText, panelTitle, twoCols, useNarrow, num, binomPmf, poisPmf, tvDistance, pow10Label } from './lib';

/*
  Interactivo 2 de m04-l09: de binomial a Poisson.
  Pregunta: ¿cuán deprisa Binomial(n, λ/n) se convierte en Poisson(λ), y cuánto de pesimista es la cota de Le Cam λ²/n?
  A la izquierda, la pmf binomial (barras) frente a la de Poisson (círculos). A la derecha, la distancia de variación
  total exacta en función de n en doble escala logarítmica, con la cota λ²/n y la cota afinada λ(1 − e^{−λ/n}).
*/

const N_LIST = [2, 3, 4, 5, 6, 8, 10, 13, 16, 20, 25, 32, 40, 50, 64, 80, 100, 130, 160, 200, 300, 500, 1000, 2000, 5000, 10000];
const INIT = 6; // n = 10
const kmaxFor = (lam: number) => Math.ceil(lam + 12 * Math.sqrt(lam) + 40);

function tvAt(n: number, lam: number): number {
  const p = Math.min(1, lam / n);
  return tvDistance((k) => binomPmf(n, p, k), (k) => poisPmf(lam, k), Math.max(kmaxFor(lam), n < 400 ? n : 0));
}

export default function PoissonLimit({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [lam, setLam] = useState(3);
  const stepper = useStepper(N_LIST.length, { interval: 650 });
  useEffect(() => {
    stepper.setStep(INIT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const nRaw = N_LIST[stepper.step];
  const n = Math.max(nRaw, Math.ceil(lam));
  const p = lam / n;

  const tv = useMemo(() => tvAt(n, lam), [n, lam]);
  const curve = useMemo(() => {
    const pts: [number, number][] = [];
    const n0 = Math.max(2, Math.ceil(lam));
    for (let i = 0; i <= 56; i++) {
      const m = Math.round(Math.pow(10, Math.log10(n0) + ((4 - Math.log10(n0)) * i) / 56));
      pts.push([Math.log10(m), Math.log10(Math.max(1e-9, tvAt(m, lam)))]);
    }
    return pts;
  }, [lam]);

  const K = Math.max(9, Math.ceil(lam + 4.5 * Math.sqrt(lam) + 3));
  const ks = Array.from({ length: K + 1 }, (_, k) => k);
  const bars = ks.map((k) => ({ x0: k - 0.4, x1: k + 0.4, h: binomPmf(n, p, k) }));
  const ymax = Math.max(0.1, ...ks.map((k) => Math.max(binomPmf(n, p, k), poisPmf(lam, k)))) * 1.18;

  const leCam = Math.min(1, (lam * lam) / n);
  const sharp = Math.min(1, lam * (1 - Math.exp(-lam / n)));
  const L10 = Math.log10(Math.max(2, Math.ceil(lam)));
  const plotH = narrow ? 240 : 280;
  const lx = (n0: number) => Math.log10(n0);
  const status = (() => {
    if (n <= lam + 0.5) return { tone: 'warn' as const, text: (en ? "With $n \\approx \\lambda$ the success probability $p = \\lambda/n$ is nearly $1$: this is not the rare-event regime and the approximation is poor." : 'Con $n \\approx \\lambda$ la probabilidad de éxito $p = \\lambda/n$ es casi $1$: no es el régimen de sucesos raros y la aproximación es mala.') };
    if (tv < 0.01) return { tone: 'good' as const, text: (en ? "At this scale the two pmfs are visually indistinguishable, yet total variation still falls like $1/n$: the exact curve runs parallel to and below the bound." : 'A esta escala las dos pmf ya son indistinguibles a simple vista, y sin embargo la distancia total sigue bajando como $1/n$: la curva exacta corre paralela a la cota, siempre por debajo.') };
    return null;
  })();

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setLam(3);
        stepper.setPlaying(false);
        stepper.setStep(INIT);
      }}
      hint={en ? "Press play (or drag the timeline) to increase $n$ with $np = \\lambda$ fixed. Change $\\lambda$ and see how the curve on the right moves." : "Pulsa reproducir (o arrastra la línea de tiempo) para aumentar $n$ con $np = \\lambda$ fijo. Cambia $\\lambda$ y mira cómo se desplaza la curva de la derecha."}
      controls={
        <>
          <Slider label={en ? "Rate $\\lambda = np$" : "Tasa $\\lambda = np$"} value={lam} min={0.5} max={12} step={0.5} onChange={setLam} color={ROLE.e1} />
          <Player locale={localeOverride} stepper={stepper} label={() => `n = ${n}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$n$ and $p = \\lambda/n$" : "$n$ y $p = \\lambda/n$"} value={`${n}  ${en ? "and" : "y"}  ${num(p, 4)}`} emphasis color={ROLE.u} />
          <Readout label={en ? "Exact total variation distance" : "Distancia de variación total exacta"} value={num(tv, tv < 0.001 ? 6 : 4)} emphasis color={ROLE.w} />
          <Readout label={en ? "Le Cam bound $\\lambda^2/n$" : "Cota de Le Cam $\\lambda^2/n$"} value={num(leCam, 4)} color={ROLE.v} />
          <Readout label={en ? "Refined bound $\\lambda(1 - e^{-\\lambda/n})$" : "Cota afinada $\\lambda(1 - e^{-\\lambda/n})$"} value={num(sharp, 4)} />
          <Readout label={en ? "Exact / bound $\\lambda^2/n$" : "Exacta / cota $\\lambda^2/n$"} value={leCam > 0 ? num(tv / leCam, 3) : '-'} />
          <Readout label={en ? "$\\Pr(X = 0)$: binomial and Poisson" : "$\\Pr(X = 0)$: binomial y Poisson"} value={`${num(binomPmf(n, p, 0), 4)}  ${en ? "and" : "y"}  ${num(poisPmf(lam, 0), 4)}`} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Binomial$(n, \\lambda/n)$ (bars) versus Poisson$(\\lambda)$ (circles)" : "Binomial$(n, \\lambda/n)$ (barras) frente a Poisson$(\\lambda)$ (círculos)"} />
          </div>
          <Plot x={[-0.9, K + 0.9]} y={[-0.13 * ymax, ymax]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Binomial and Poisson probabilities" : "Probabilidades binomial y de Poisson"}>
            {ks.filter((k) => k % (K > 16 ? 2 : 1) === 0).map((k) => (
              <PlotText key={k} at={[k, -0.065 * ymax]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                {String(k)}
              </PlotText>
            ))}
            <Segment from={[-0.9, 0]} to={[K + 0.9, 0]} color="var(--viz-axis)" width={1.25} />
            <Bars bars={bars} color={ROLE.u} opacity={0.5} />
            {ks.map((k) => (
              <PointMark key={k} at={[k, poisPmf(lam, k)]} color={ROLE.w} r={4.2} hollow />
            ))}
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: 'binomial $\\Pr(X = k)$', color: ROLE.u, kind: 'area' },
                { label: 'Poisson $e^{-\\lambda}\\lambda^k/k!$', color: ROLE.w, kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Total variation distance versus $n$ (log-log)" : "Distancia de variación total frente a $n$ (log-log)"} />
          </div>
          <Plot x={[L10 - 0.1, 4.25]} y={[-5.4, 0.45]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Total variation distance versus n" : "Distancia de variación total frente a n"}>
            {[1, 2, 3, 4].filter((e) => e >= L10 - 0.05).map((e) => (
              <g key={e}>
                <Segment from={[e, -5]} to={[e, 0.15]} color="var(--viz-grid)" width={1} />
                <PlotText at={[e, -5.3]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {String(Math.round(Math.pow(10, e)))}
                </PlotText>
              </g>
            ))}
            {[0, -1, -2, -3, -4, -5].map((e) => (
              <g key={e}>
                <Segment from={[L10 - 0.1, e]} to={[4.25, e]} color="var(--viz-grid)" width={1} />
                <PlotText at={[L10 - 0.08, e]} anchor="start" offset={[0, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {pow10Label(e)}
                </PlotText>
              </g>
            ))}
            <Curve points={curve} color={ROLE.w} width={2.75} />
            <Curve
              points={Array.from({ length: 40 }, (_, i) => {
                const e = L10 + ((4 - L10) * i) / 39;
                return [e, Math.log10(Math.min(1, (lam * lam) / Math.pow(10, e)))] as [number, number];
              })}
              color={ROLE.v}
              width={2}
              dashed
            />
            <Segment from={[lx(n), -5]} to={[lx(n), 0.15]} color={ROLE.u} width={1.25} opacity={0.5} />
            <PointMark at={[lx(n), Math.log10(Math.max(1e-9, tv))]} color={ROLE.w} r={6} />
            <PointMark at={[lx(n), Math.log10(Math.max(1e-9, leCam))]} color={ROLE.v} r={4.5} hollow />
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "Exact TV" : 'TV exacta'), color: ROLE.w, kind: 'line' },
                { label: (en ? "bound $\\lambda^2/n$" : 'cota $\\lambda^2/n$'), color: ROLE.v, kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
