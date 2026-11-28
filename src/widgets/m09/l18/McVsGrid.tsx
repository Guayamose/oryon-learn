import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, LineChart, rng, useNarrow, fmtCount } from '@/widgets/kit';
import { I1, sigmaRel, trap1, gauss1, productRelErr } from './lib';

/*
  Interactivo 2 de m09-l18: Monte Carlo frente a la rejilla según la dimensión.
  Pregunta: ¿por qué la pendiente de la rejilla se aplana con d y la de Monte Carlo no?
  Modelo exacto: f(x) = exp(−|x|²) en [0, 1]^d, I = I1^d. Como f es separable, la regla producto con n puntos por eje
  da exactamente Q_n^d (Q_n, la regla 1D calculada aquí), con error relativo |(Q_n/I1)^d − 1|. Monte Carlo: error
  cuadrático medio relativo σ_rel(d)/√N con σ_rel² = (E[g²]/I1²)^d − 1 exacta, y una ejecución real con rng(seed)
  hasta N = 2^19 muestras. Nada está ajustado a mano.
*/

const NMAX = 1e7;
const MC_LOG2 = 19;
const FLOOR = 1e-15;
const C_TRAP = 'var(--viz-2)';
const C_GAUSS = 'var(--viz-3)';
const C_MC = 'var(--viz-5)';

/** Enteros n ≥ 2 con n^d ≤ NMAX, como mucho unos 40 repartidos en escala logarítmica. */
function nGrid(d: number, nmin: number, nmaxCap: number): number[] {
  const top = Math.min(nmaxCap, Math.floor(NMAX ** (1 / d) + 1e-9));
  const out = new Set<number>();
  for (let j = 0; j <= 40; j++) out.add(Math.round(nmin * (top / nmin) ** (j / 40)));
  return [...out].filter((n) => n >= nmin && n <= top && n ** d <= NMAX).sort((a, b) => a - b);
}

/** Pendiente por mínimos cuadrados de log10(err) frente a log10(N). */
function slope(pts: [number, number][]): number {
  const xs = pts.map((p) => Math.log10(p[0]));
  const ys = pts.map((p) => Math.log10(p[1]));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let sxy = 0;
  let sxx = 0;
  xs.forEach((x, i) => {
    sxy += (x - mx) * (ys[i] - my);
    sxx += (x - mx) ** 2;
  });
  return sxy / sxx;
}

const sci = (v: number) => {
  if (!Number.isFinite(v)) return '·';
  const e = Math.floor(Math.log10(v));
  const m = v / 10 ** e;
  return `${m.toFixed(1)}·10${String(e).replace('-', '⁻').replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c])}`;
};

export default function McVsGrid({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [d, setD] = useState(6);
  const [showGauss, setShowGauss] = useState(false);
  const [seed, setSeed] = useState(3);

  const trap = useMemo(() => {
    // en d = 1 el trapecio llega al redondeo con n ~ 10⁵; no hace falta ir más allá
    const ns = nGrid(d, 2, d === 1 ? 200_000 : Infinity);
    return ns.map((n) => [n ** d, Math.max(FLOOR, productRelErr(trap1(n), d))] as [number, number]);
  }, [d]);

  const gauss = useMemo(() => {
    const ns = nGrid(d, 1, 20);
    return ns.map((n) => [n ** d, Math.max(FLOOR, productRelErr(gauss1(n), d))] as [number, number]);
  }, [d]);

  const sr = sigmaRel(d);
  const mcTheory: [number, number][] = [1, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7].map((N) => [N, sr / Math.sqrt(N)]);

  const mcRun = useMemo(() => {
    const r = rng(1000 + seed);
    const pts: [number, number][] = [];
    const Id = I1 ** d;
    let s = 0;
    let next = 1;
    for (let n = 1; n <= 2 ** MC_LOG2; n++) {
      let q = 0;
      for (let k = 0; k < d; k++) {
        const u = r.uniform();
        q += u * u;
      }
      s += Math.exp(-q);
      if (n === next) {
        pts.push([n, Math.max(FLOOR, Math.abs(s / n / Id - 1))]);
        next *= 2;
      }
    }
    return pts;
  }, [d, seed]);

  // cruce: primer N de la rejilla en el que el trapecio ya es mejor que el error típico de Monte Carlo
  const cross = trap.find(([N, e]) => e < sr / Math.sqrt(N));
  const tail = trap.filter(([, e]) => e > 1e-13).slice(-Math.max(3, Math.floor(trap.length / 2)));
  const sTrap = tail.length >= 2 ? slope(tail) : NaN;
  const sMC = slope(mcRun.slice(4));
  const at = (N: number) => {
    const p = [...trap].reverse().find(([n]) => n <= N);
    return p;
  };
  const t1e6 = at(1e6);
  // eje vertical: desde una década por debajo del menor error visible hasta 10
  const shownMin = Math.min(...trap.map((p) => p[1]), ...(showGauss ? gauss.map((p) => p[1]) : []), ...mcRun.map((p) => p[1]), ...mcTheory.map((p) => p[1]));
  const yLo = Math.max(FLOOR, 10 ** (Math.floor(Math.log10(shownMin)) - 1));

  return (
    <Widget locale={locale}
      onReset={() => {
        setD(6);
        setShowGauss(false);
        setSeed(3);
      }}
      hint={tr("Sube d de 1 a 10: la recta naranja (rejilla) se aplana como −2/d; la magenta discontinua (Monte Carlo) mantiene −1/2 y solo sube por σ. En d = 4 las dos pendientes coinciden.", "Raise d from 1 to 10: the orange line (grid) flattens as −2/d; the dashed magenta line (Monte Carlo) stays at −1/2 and rises only due to σ. At d = 4 both slopes coincide.")}
      controls={
        <>
          <Slider label={tr("Dimensión $d$", "Dimension $d$")} value={d} min={1} max={10} step={1} onChange={(v) => setD(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Toggle label={tr("Gauss-Legendre producto", "Product Gauss-Legendre")} checked={showGauss} onChange={setShowGauss} color={C_GAUSS} />
          <Slider label={tr("Semilla de la ejecución real", "Actual run seed")} value={seed} min={1} max={20} step={1} onChange={(v) => setSeed(Math.round(v))} format={(v) => String(Math.round(v))} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Pendiente teórica de la rejilla, −2/d", "Theoretical grid slope, −2/d")} value={(-2 / d).toFixed(3).replace('-', '−')} color={C_TRAP} />
          <Readout label={tr("Pendiente medida del trapecio", "Measured trapezoid slope")} value={Number.isFinite(sTrap) ? sTrap.toFixed(3).replace('-', '−') : '·'} color={C_TRAP} />
          <Readout label={tr("Pendiente medida de Monte Carlo (una ejecución)", "Measured Monte Carlo slope (one run)")} value={sMC.toFixed(2).replace('-', '−')} color={C_MC} />
          <Readout label={tr("σ relativa exacta de Monte Carlo", "Exact relative Monte Carlo σ")} value={sr.toFixed(3)} color={C_MC} />
          <Callout tone="info">
            <RichText
              text={
                locale === 'en' ? ((t1e6 ? `With about $10^6$ evaluations ($n = ${Math.round(t1e6[0] ** (1 / d))}$ per axis): trapezoid ${sci(t1e6[1])}, Monte Carlo ${sci(sr / Math.sqrt(t1e6[0]))}. ` : '') + (d > 4 ? 'The grid slope $-2/d$ is less than $1/2$ in absolute value: Monte Carlo wins beyond a certain $N$, sooner for larger $d$.' : d === 4 ? 'Both slopes are $-1/2$: the constant decides, and here the trapezoid constant is slightly smaller.' : `The grid slope is $${(-2 / d).toFixed(2)}$, steeper than $-1/2$${cross ? ` and already better from $N = ${fmtCount(cross[0])}$` : ''}: the grid wins in low dimensions.`)) : (t1e6 ? `Con unas $10^6$ evaluaciones ($n = ${Math.round(t1e6[0] ** (1 / d))}$ por eje): trapecio ${sci(t1e6[1])}, Monte Carlo ${sci(sr / Math.sqrt(t1e6[0]))}. ` : '') +
                (d > 4
                  ? 'La pendiente de la rejilla, $-2/d$, es menor que $1/2$ en valor absoluto: a partir de cierto $N$ gana Monte Carlo, y cuanto mayor es $d$, antes.'
                  : d === 4
                    ? 'Las dos pendientes valen $-1/2$: decide la constante, y aquí la del trapecio es algo menor.'
                    : `La rejilla tiene pendiente $${(-2 / d).toFixed(2)}$, más empinada que $-1/2$${cross ? ` y ya es mejor desde $N = ${fmtCount(cross[0])}$` : ''}: en dimensión baja gana la rejilla.`)
              }
            />
          </Callout>
        </>
      }
    >
      <LineChart
        height={narrow ? 280 : 340}
        series={[
          { name: tr("Trapecio producto", "Product trapezoid"), points: trap, color: C_TRAP },
          ...(showGauss ? [{ name: tr("Gauss producto", "Product Gauss"), points: gauss, color: C_GAUSS }] : []),
          { name: 'Monte Carlo, σ/√N', points: mcTheory, color: C_MC, dashed: true },
          { name: tr("Monte Carlo, una ejecución", "Monte Carlo, one run"), points: mcRun, color: 'var(--viz-1)' },
        ]}
        x={{ label: tr("evaluaciones N", "evaluations N"), log: true, domain: [1, NMAX] }}
        y={{ label: tr("error relativo", "relative error"), log: true, domain: [yLo, 10] }}
      />
    </Widget>
  );
}
