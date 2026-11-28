import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  PointMark,
  Segment,
  Slider,
  Segmented,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  useNarrow,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { AreaPath, PlotText, VBand, simpson, lgamma, logGrid, sci, powTick } from './lib';

/*
  Interactivo 1 de m03-l13: el pico que se vuelve gaussiano.
  Pregunta: ¿por qué ∫ e^{n f(x)} dx acaba dependiendo solo del máximo de f y de su curvatura, y con qué error?
  El lector elige f y mueve n (escala logarítmica). Arriba, f; en el centro, el integrando normalizado e^{n(f − f*)}
  con la gaussiana de Laplace superpuesta; a la derecha, el error relativo |Laplace/exacto − 1| frente a n en escala
  log-log, con la recta de referencia c/n (c = 1/8 para cos x, 1/12 para ln t − t, que es la de Stirling).
  Casos que fallan: dos máximos de alturas parecidas (para n moderado el pico bajo y ancho tiene más masa que el alto
  y estrecho), máximo en la frontera (Laplace sin corregir da el doble) y máximo degenerado f''(x*) = 0 (la gaussiana
  tiene varianza infinita; la corrección cuártica da un error que cae como n^{-1/2}).
*/

type CaseKey = 'cos' | 'gamma' | 'two' | 'edge' | 'quartic';

interface Peak {
  x: number;
  f: number;
  /** −f''(x*) (0 si es degenerado) */
  a: number;
}

interface CaseSpec {
  f: (x: number) => number;
  /** dominio de integración */
  dom: [number, number];
  /** ventana del dibujo */
  view: [number, number];
  /** rango vertical del panel de f */
  fRange: [number, number];
  peaks: Peak[];
  /** Z_n e^{−n f*} exacto o por cuadratura */
  exact: (n: number) => number;
  /** término principal de Laplace sin corregir, normalizado por e^{n f*} (Infinity si no existe) */
  naive: (n: number) => number;
  /** aproximación corregida (null si coincide con la ingenua) */
  corrected: ((n: number) => number) | null;
  /** recta de referencia del error */
  ref: { c: number; p: number; label: string };
  tex: string;
}

const logaddexp = (u: number, v: number) => {
  const m = Math.max(u, v);
  return m + Math.log(Math.exp(u - m) + Math.exp(v - m));
};

const fTwo = (x: number) => logaddexp(-4 * (x + 2) ** 2, -0.05 - 0.25 * (x - 2) ** 2);

/** máximo local por Newton con derivadas por diferencias centradas */
function newtonMax(f: (x: number) => number, x0: number): Peak {
  let x = x0;
  const h = 1e-4;
  for (let i = 0; i < 60; i++) {
    const d1 = (f(x + h) - f(x - h)) / (2 * h);
    const d2 = (f(x + h) - 2 * f(x) + f(x - h)) / (h * h);
    const step = d1 / d2;
    x -= step;
    if (Math.abs(step) < 1e-13) break;
  }
  const a = -(f(x + h) - 2 * f(x) + f(x - h)) / (h * h);
  return { x, f: f(x), a };
}

const gauss = (n: number, a: number) => Math.sqrt((2 * Math.PI) / (n * a));
const quad = (f: (x: number) => number, dom: [number, number], fstar: number, n: number, N = 12000) => simpson((x) => Math.exp(n * (f(x) - fstar)), dom[0], dom[1], N);

const TWO_PEAKS = [newtonMax(fTwo, -2), newtonMax(fTwo, 2)];
const TWO_FSTAR = Math.max(TWO_PEAKS[0].f, TWO_PEAKS[1].f);
const GAMMA_QUARTER = Math.exp(lgamma(0.25));

const CASES: Record<CaseKey, CaseSpec> = {
  cos: {
    f: Math.cos,
    dom: [-Math.PI, Math.PI],
    view: [-Math.PI, Math.PI],
    fRange: [-1.15, 1.25],
    peaks: [{ x: 0, f: 1, a: 1 }],
    exact: (n) => quad(Math.cos, [-Math.PI, Math.PI], 1, n, 8000),
    naive: (n) => gauss(n, 1),
    corrected: null,
    ref: { c: 1 / 8, p: 1, label: '1/(8n)' },
    tex: 'f(x) = \\cos x \\text{ en } (-\\pi, \\pi)',
  },
  gamma: {
    f: (t) => (t > 0 ? Math.log(t) - t : -Infinity),
    dom: [0, 40],
    view: [0, 4],
    fRange: [-4.3, -0.55],
    peaks: [{ x: 1, f: -1, a: 1 }],
    // ∫₀^∞ e^{n(ln t − t)} dt = Γ(n + 1)/n^{n+1}; normalizado por e^{−n}
    exact: (n) => Math.exp(lgamma(n + 1) - (n + 1) * Math.log(n) + n),
    naive: (n) => gauss(n, 1),
    corrected: null,
    ref: { c: 1 / 12, p: 1, label: '1/(12n)' },
    tex: 'f(t) = \\ln t - t \\text{ en } (0, \\infty)',
  },
  two: {
    f: fTwo,
    dom: [-9, 13],
    view: [-5, 7],
    fRange: [-3.2, 0.45],
    peaks: TWO_PEAKS,
    exact: (n) => quad(fTwo, [-9, 13], TWO_FSTAR, n),
    naive: (n) => {
      const g = TWO_PEAKS[0].f >= TWO_PEAKS[1].f ? TWO_PEAKS[0] : TWO_PEAKS[1];
      return gauss(n, g.a);
    },
    corrected: (n) => TWO_PEAKS.reduce((s, p) => s + Math.exp(n * (p.f - TWO_FSTAR)) * gauss(n, p.a), 0),
    ref: { c: 0, p: 1, label: '' },
    tex: 'f(x) = \\log\\big(e^{-4(x+2)^2} + e^{-0.05 - (x-2)^2/4}\\big)',
  },
  edge: {
    f: Math.cos,
    dom: [0, Math.PI],
    view: [-1.4, Math.PI],
    fRange: [-1.15, 1.25],
    peaks: [{ x: 0, f: 1, a: 1 }],
    exact: (n) => quad(Math.cos, [0, Math.PI], 1, n, 6000),
    naive: (n) => gauss(n, 1),
    corrected: (n) => gauss(n, 1) / 2,
    ref: { c: 1 / 8, p: 1, label: '1/(8n)' },
    tex: 'f(x) = \\cos x \\text{ en } [0, \\pi)',
  },
  quartic: {
    f: (x) => -((1 - Math.cos(x)) ** 2),
    dom: [-Math.PI, Math.PI],
    view: [-Math.PI, Math.PI],
    fRange: [-4.4, 0.6],
    peaks: [{ x: 0, f: 0, a: 0 }],
    exact: (n) => quad((x) => -((1 - Math.cos(x)) ** 2), [-Math.PI, Math.PI], 0, n, 8000),
    naive: () => Infinity,
    // f ≈ −x⁴/4: ∫ e^{−n x⁴/4} dx = Γ(1/4) / (2 (n/4)^{1/4})
    corrected: (n) => GAMMA_QUARTER / (2 * (n / 4) ** 0.25),
    ref: { c: 0.085, p: 0.5, label: '∝ 1/√n' },
    tex: 'f(x) = -(1 - \\cos x)^2 \\approx -x^4/4',
  },
};

const NGRID = logGrid(1, 1000, 49);

const fmtN = (n: number) => (n < 10 ? num(n, 1) : String(Math.round(n)));
const fmtErr = (e: number) => (Number.isFinite(e) ? `${e < 0 ? '−' : '+'}${Math.abs(e) >= 0.001 ? num(Math.abs(e) * 100, 2) : (Math.abs(e) * 100).toPrecision(2)} %` : '∞');

export default function LaplacePeak({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<CaseKey>('cos');
  const [ln, setLn] = useState(Math.log10(8));
  const narrow = useNarrow();
  const n = 10 ** ln;
  const C = CASES[key];
  const fstar = Math.max(...C.peaks.map((p) => p.f));
  const top = C.peaks.find((p) => p.f === fstar) ?? C.peaks[0];

  // curvas de error frente a n (se calculan una vez por caso)
  const curves = useMemo(() => {
    const naive: [number, number][] = [];
    const corr: [number, number][] = [];
    const ref: [number, number][] = [];
    for (const m of NGRID) {
      const Z = C.exact(m);
      const en = C.naive(m) / Z - 1;
      if (Number.isFinite(en)) naive.push([m, Math.max(1e-7, Math.abs(en))]);
      if (C.corrected) corr.push([m, Math.max(1e-7, Math.abs(C.corrected(m) / Z - 1))]);
      if (C.ref.c > 0) ref.push([m, C.ref.c / m ** C.ref.p]);
    }
    return { naive, corr, ref };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const Z = C.exact(n);
  const Lnaive = C.naive(n);
  const Lcorr = C.corrected ? C.corrected(n) : null;
  const errNaive = Lnaive / Z - 1;
  const errCorr = Lcorr !== null ? Lcorr / Z - 1 : null;
  const best = errCorr ?? errNaive;

  // masa del pico ancho (dos máximos): se separa por el mínimo entre ambos
  let wideShare = 0;
  if (key === 'two') {
    const split = simpson((x) => Math.exp(n * (fTwo(x) - TWO_FSTAR)), C.dom[0], -0.6, 8000);
    wideShare = 1 - split / Z;
  }

  const g = (x: number) => Math.exp(n * (C.f(x) - fstar));
  const integrandPts: Vec2[] = [];
  const lo = Math.max(C.view[0], C.dom[0]);
  const hi = Math.min(C.view[1], C.dom[1]);
  for (let i = 0; i <= 500; i++) {
    const x = lo + ((hi - lo) * i) / 500;
    integrandPts.push([x, g(x)]);
  }
  const gaussNaive = (x: number) => (top.a > 0 ? Math.exp(-0.5 * n * top.a * (x - top.x) ** 2) : 1);
  const gaussSum = (x: number) => C.peaks.reduce((s, p) => s + Math.exp(n * (p.f - fstar) - 0.5 * n * p.a * (x - p.x) ** 2), 0);
  const quartic = (x: number) => Math.exp((-n * x ** 4) / 4);

  const scaled = key === 'quartic' ? Math.sqrt(n) * best : n * best;
  const plotH = narrow ? 170 : 200;
  const fH = narrow ? 92 : 104;

  const status = (() => {
    switch (key) {
      case 'cos':
        return { tone: 'good' as const, text: `Máximo interior y no degenerado: el error relativo es $\\approx -1/(8n)$. Con $n = ${fmtN(n)}$, $n\\cdot$error $= ${num(n * errNaive, 4)}$ frente a $-0.125$.` };
      case 'gamma':
        return { tone: 'good' as const, text: `Es la integral de $\\Gamma(n + 1)$ tras el cambio $x = nt$: el cociente Laplace/exacto es el de Stirling, $n!_{\\text{Stirling}}/n!$, con error $\\approx -1/(12n)$.` };
      case 'two':
        return wideShare > 0.5
          ? { tone: 'warn' as const, text: `El pico ancho, más bajo, tiene el ${num(100 * wideShare, 1)} % de la masa: el término principal del máximo global falla por completo. Sube $n$ hasta que la diferencia de alturas, $\\Delta f = ${num(TWO_PEAKS[0].f - TWO_PEAKS[1].f, 3)}$, gane a la anchura.` }
          : { tone: 'info' as const, text: `El pico estrecho ya domina (el ancho conserva el ${num(100 * wideShare, 1)} %), pero la contribución del otro solo se extingue como $e^{-n\\,\\Delta f}$. Sumar las dos gaussianas arregla el error para todo $n$.` };
      case 'edge':
        return { tone: 'warn' as const, text: 'El máximo está en el borde $x = 0$ con $f\'(0) = 0$: solo existe la mitad derecha de la gaussiana. El término principal sin corregir da el doble (error $\\to 100\\,\\%$); con el factor $1/2$ el error vuelve a ser $1/(8n)$.' };
      case 'quartic':
        return { tone: 'warn' as const, text: '$f\'\'(0) = 0$: la gaussiana tendría varianza infinita y Laplace da $\\infty$. La masa decae como $n^{-1/4}$, no como $n^{-1/2}$; la corrección cuártica $\\Gamma(1/4)/(2(n/4)^{1/4})$ tiene un error que solo cae como $n^{-1/2}$.' };
    }
  })();

  const englishStatus = key === 'cos'
    ? `Interior nondegenerate maximum: relative error is $\\approx -1/(8n)$. At $n = ${fmtN(n)}$, $n\\cdot$error $= ${num(n * errNaive, 4)}$ versus $-0.125$.`
    : key === 'gamma'
      ? `This is the integral for $\\Gamma(n + 1)$ after the substitution $x = nt$: the Laplace/exact ratio is the Stirling ratio $n!_{\\text{Stirling}}/n!$, with error $\\approx -1/(12n)$.`
      : key === 'two'
        ? wideShare > 0.5
          ? `The lower, wider peak holds ${num(100 * wideShare, 1)}% of the mass: the leading term at the global maximum fails. Increase $n$ until the height difference $\\Delta f = ${num(TWO_PEAKS[0].f - TWO_PEAKS[1].f, 3)}$ overcomes the width.`
          : `The narrow peak now dominates (the wide peak retains ${num(100 * wideShare, 1)}%), but the other contribution disappears only as $e^{-n\\,\\Delta f}$. Adding both Gaussians fixes the error for all $n$.`
        : key === 'edge'
          ? "The maximum is at the boundary $x = 0$ with $f'(0) = 0$: only the right half of the Gaussian exists. The uncorrected leading term doubles the answer (error $\\to 100\\,\\%$); the $1/2$ factor restores error $1/(8n)$."
          : "$f''(0) = 0$: the Gaussian would have infinite variance and Laplace gives $\\infty$. Mass decays as $n^{-1/4}$, not $n^{-1/2}$; the quartic correction $\\Gamma(1/4)/(2(n/4)^{1/4})$ has error decreasing only as $n^{-1/2}$.";

  const series = [
    ...(curves.naive.length ? [{ name: C.corrected ? (en ? 'Uncorrected Laplace' : 'Laplace sin corregir') : 'Laplace', points: curves.naive, color: ROLE.model }] : []),
    ...(C.corrected ? [{ name: key === 'two' ? (en ? 'sum of both peaks' : 'suma de los dos picos') : key === 'edge' ? (en ? 'with factor 1/2' : 'con el factor 1/2') : (en ? 'quartic correction' : 'corrección cuártica'), points: curves.corr, color: ROLE.e2 }] : []),
    ...(curves.ref.length ? [{ name: C.ref.label, points: curves.ref, color: 'var(--ink-3)', dashed: true }] : []),
  ];

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setKey('cos');
        setLn(Math.log10(8));
      }}
      hint={en ? "Increase $n$ and watch the integrand narrow toward the Gaussian. Then try cases where the method fails." : "Sube $n$ y mira cómo el integrando se estrecha hacia la gaussiana. Después prueba los casos que rompen el método."}
      controls={
        <div style={{ gridColumn: '1 / -1', minWidth: 0, display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: '0.6rem 2rem', alignItems: 'end' }}>
          <div style={{ minWidth: 0 }}>
            <Segmented
              label={en ? "Function $f$" : "Función $f$"}
              value={key}
              options={[
                { value: 'cos', label: 'cos x' },
                { value: 'gamma', label: 'ln t − t' },
                { value: 'two', label: en ? 'two peaks' : 'dos picos' },
                { value: 'edge', label: en ? 'boundary' : 'frontera' },
                { value: 'quartic', label: en ? 'degenerate' : 'degenerado' },
              ]}
              onChange={setKey}
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <Slider label={en ? "Parameter $n$" : "Parámetro $n$"} value={ln} min={0} max={3} step={0.01} onChange={setLn} format={(v) => fmtN(10 ** v)} color={ROLE.u} />
          </div>
        </div>
      }
      readouts={
        <div style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '0.3rem 1.75rem' }}>
            <Readout label={en ? "Exact $e^{-nf^*}\\!\\int e^{nf}$" : "Exacto $e^{-nf^*}\\!\\int e^{nf}$"} value={sci(Z, 4)} color={ROLE.u} />
            <Readout label={C.corrected ? (en ? 'Laplace, uncorrected' : 'Laplace, sin corregir') : 'Laplace $\\sqrt{2\\pi/(n|f\'\'|)}$'} value={Number.isFinite(Lnaive) ? sci(Lnaive, 4) : '∞'} color={ROLE.model} />
            {Lcorr !== null ? (
              <Readout label={en ? "Corrected Laplace" : "Laplace corregido"} value={sci(Lcorr, 4)} color={ROLE.e2} />
            ) : (
              <Readout label={en ? "Maximum $x^*$ and curvature $-f''(x^*)$" : "Máximo $x^*$ y curvatura $-f''(x^*)$"} value={`${num(top.x, 3)} · ${num(top.a, 3)}`} />
            )}
            <Readout label={C.corrected ? (en ? 'Relative error, corrected' : 'Error relativo, corregido') : (en ? 'Relative error' : 'Error relativo')} value={fmtErr(best)} emphasis />
            <Readout label={key === 'quartic' ? '$\\sqrt{n}\\cdot$ error' : '$n\\cdot$ error'} value={num(scaled, 4)} />
            {key === 'two' && <Readout label={en ? "Mass of the wide peak" : "Masa del pico ancho"} value={`${num(100 * wideShare, 1)} %`} color={ROLE.e2} />}
          </div>
          {status && (
            <Callout tone={status.tone}>
              <RichText text={en ? englishStatus : status.text} />
            </Callout>
          )}
        </div>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
            <RichText text={`$${C.tex}$`} />
          </div>
          <Plot x={C.view} y={C.fRange} equal={false} height={fH} grid={false} ticks={false} margin={{ left: 8, right: 8, top: 6, bottom: 4 }} ariaLabel={en ? "The function f" : "La función f"}>
            {C.dom[0] > C.view[0] && <VBand x0={C.view[0]} x1={C.dom[0]} fill="var(--ink-3)" opacity={0.12} />}
            <FunctionGraph f={C.f} domain={[Math.max(C.view[0], C.dom[0] + 1e-3), Math.min(C.view[1], C.dom[1])]} color="var(--ink)" width={1.75} samples={400} />
            {C.peaks.map((p, i) => (
              <PointMark key={i} at={[p.x, p.f]} color={p.f === fstar ? ROLE.model : ROLE.e2} r={4} />
            ))}
          </Plot>
          <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0.35rem 0 0.1rem 0.25rem' }}>
            <RichText text={en ? `Normalized integrand $e^{n(f(x) - f^*)}$ with $n = ${fmtN(n)}$` : `Integrando normalizado $e^{n(f(x) - f^*)}$ con $n = ${fmtN(n)}$`} />
          </div>
          <Plot x={C.view} y={[-0.04, 1.12]} equal={false} height={plotH} grid="major" yStep={0.5} xStep={key === 'gamma' ? 1 : key === 'two' ? 2 : 1} margin={{ left: 28, right: 8, top: 6, bottom: 20 }} ariaLabel={en ? "Normalized integrand and Laplace Gaussian" : "Integrando normalizado y gaussiana de Laplace"}>
            {C.dom[0] > C.view[0] && <VBand x0={C.view[0]} x1={C.dom[0]} fill="var(--ink-3)" opacity={0.12} />}
            {C.dom[0] > C.view[0] && (
              <PlotText at={[(C.view[0] + C.dom[0]) / 2, 1.02]} style={{ fontWeight: 500, fontSize: 10.5 }}>
                fuera del dominio
              </PlotText>
            )}
            <AreaPath pts={integrandPts} fill={ROLE.u} opacity={0.22} />
            <FunctionGraph f={g} domain={[lo + 1e-6, hi]} color={ROLE.u} width={2.25} samples={500} />
            {key !== 'quartic' && <FunctionGraph f={gaussNaive} domain={C.view} color={ROLE.model} width={2} dashed samples={400} />}
            {key === 'two' && <FunctionGraph f={gaussSum} domain={C.view} color={ROLE.e2} width={1.75} dashed samples={500} />}
            {key === 'quartic' && <FunctionGraph f={quartic} domain={C.view} color={ROLE.e2} width={2} dashed samples={400} />}
            {key === 'quartic' && <Segment from={[C.view[0], 1]} to={[C.view[1], 1]} color={ROLE.model} width={1.5} dashed opacity={0.8} />}
            {key === 'quartic' && (
              <PlotText at={[C.view[0], 1.07]} anchor="start" offset={[4, 0]} color={ROLE.model} style={{ fontWeight: 500, fontSize: 10.5 }}>
                gaussiana con f″ = 0: plana
              </PlotText>
            )}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
            <RichText text={en ? "Relative error $|\\text{Laplace}/\\text{exact} - 1|$" : "Error relativo $|\\text{Laplace}/\\text{exacto} - 1|$"} />
          </div>
          <LineChart
            height={narrow ? 230 : fH + plotH + 4}
            series={series}
            x={{ label: 'n', domain: [1, 1000], log: true }}
            y={{ log: true, domain: [1e-5, 2], format: powTick }}
            marker={n}
            endDots={false}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'exact integrand' : 'integrando exacto', color: ROLE.u, kind: 'area' },
            ...(key !== 'quartic' ? [{ label: en ? 'Laplace Gaussian at the global maximum' : 'gaussiana de Laplace en el máximo global', color: ROLE.model, kind: 'dash' as const }] : []),
            ...(key === 'two' ? [{ label: en ? 'sum of Gaussians at both peaks' : 'suma de las gaussianas de los dos picos', color: ROLE.e2, kind: 'dash' as const }] : []),
            ...(key === 'quartic' ? [{ label: en ? '$e^{-nx^4/4}$, the quartic approximation' : '$e^{-nx^4/4}$, la aproximación cuártica', color: ROLE.e2, kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
