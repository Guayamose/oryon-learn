import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Readout, Callout, Legend, RichText, type Vec2 } from '@/widgets/kit';
import { AxisTicks, sci, num, linspace, useNarrow } from './lib';

/*
  Interactivo 4 de m04-l13: mismos momentos, distinta ley.
  Pregunta: ¿determinan los momentos la ley? La densidad log-normal f se perturba a f_a(x) = f(x)(1 + a sin(ω log x)).
  Con u = log X, la perturbación es una sinusoide de frecuencia ω sobre una gaussiana. Como e^{ku} φ(u) = e^{k²/2} φ(u − k),
  el momento de orden k vale e^{k²/2}(1 + a e^{−ω²/2} sin(ωk)): se queda idéntico a la log-normal para todo k entero
  cuando ω es múltiplo de π, y cambia en caso contrario. La función característica, en cambio, sí distingue las dos leyes.
  Los momentos de la tabla se calculan por cuadratura, no con la fórmula.
*/

const COL_F = 'var(--viz-1)';
const COL_A = 'var(--viz-5)';
const SQ2PI = Math.sqrt(2 * Math.PI);
const gauss = (u: number) => Math.exp((-u * u) / 2) / SQ2PI;
const A_INIT = 0.9;
const W_INIT = 2; // en múltiplos de π
const T_MAXC = 15;

const U_MOM = (() => {
  const h = 0.01;
  return Array.from({ length: 2401 }, (_, i) => -8 + i * h);
})();
const U_CF = Array.from({ length: 3501 }, (_, i) => -7 + i * 0.003);
const T_GRID = linspace(0, T_MAXC, 76);

export default function LognormalMomentProblem({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [a, setA] = useState(A_INIT);
  const [wp, setWp] = useState(W_INIT);
  const narrow = useNarrow();
  const w = wp * Math.PI;

  // momentos por cuadratura trapezoidal en u = log x
  const moments = useMemo(() => {
    const h = 0.01;
    return [1, 2, 3, 4, 5, 6].map((k) => {
      let m0 = 0;
      let m1 = 0;
      for (const u of U_MOM) {
        const g = Math.exp(k * u) * gauss(u);
        m0 += g;
        m1 += g * Math.sin(w * u);
      }
      return { k, exact: Math.exp((k * k) / 2), base: m0 * h, sinPart: m1 * h };
    });
  }, [w]);

  // |φ_a(t) − φ_0(t)| = a |∫ e^{it e^u} φ(u) sin(ωu) du|
  const dphi1 = useMemo(
    () =>
      T_GRID.map((t) => {
        let re = 0;
        let im = 0;
        for (const u of U_CF) {
          const wgt = gauss(u) * Math.sin(w * u);
          const ph = t * Math.exp(u);
          re += wgt * Math.cos(ph);
          im += wgt * Math.sin(ph);
        }
        return Math.hypot(re, im) * 0.003;
      }),
    [w],
  );

  const tv = useMemo(() => {
    let s = 0;
    for (let u = -8; u <= 8; u += 0.005) s += gauss(u) * Math.abs(Math.sin(w * u));
    return 0.5 * 0.005 * s; // TV = (a/2) ∫ φ|sin| du
  }, [w]);

  const xs = useMemo(() => linspace(Math.log(0.03), Math.log(5), 700).map((u) => Math.exp(u)), []);
  const f0 = (x: number) => gauss(Math.log(x)) / x;
  const fa = (x: number) => f0(x) * (1 + a * Math.sin(w * Math.log(x)));
  const us = useMemo(() => linspace(-4, 4, 400), []);

  const integer = Math.abs(wp - Math.round(wp)) < 1e-9;
  const maxDphi = a * Math.max(...dphi1);
  const rows = moments.map((m) => {
    const ma = m.base + a * m.sinPart;
    return { k: m.k, exact: m.exact, ma, rel: Math.abs(ma / m.base - 1) };
  });
  const big = (x: number) => (x < 1e4 ? num(x, 3) : sci(x, 3));

  const reset = () => {
    setA(A_INIT);
    setWp(W_INIT);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Sube $a$: la ley cambia mucho (la distancia en variación total llega a $0.3$) y la tabla de momentos no se mueve. Después saca $\\omega$ de los múltiplos enteros de $\\pi$ y mira aparecer la diferencia.", "Increase $a$: the law changes substantially (total variation distance reaches $0.3$) while the moment table stays fixed. Then move $\\omega$ away from integer multiples of $\\pi$ and see the difference appear.")}
      controls={
        <>
          <Slider label={tr("Amplitud $a$ de la perturbación", "Perturbation amplitude $a$")} value={a} min={0} max={1} step={0.01} onChange={setA} color={COL_A} />
          <Slider label={tr("Frecuencia $\\omega / \\pi$ en $\\sin(\\omega \\log x)$", "Frequency $\\omega / \\pi$ in $\\sin(\\omega \\log x)$")} value={wp} min={0.5} max={4} step={0.25} onChange={setWp} format={(v) => v.toFixed(2)} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("distancia en variación total $\\operatorname{TV}(f, f_a)$", "total variation distance $\\operatorname{TV}(f, f_a)$")} value={num(a * tv, 3)} emphasis color={COL_A} />
          <Readout label={tr("mayor $\\abs{\\varphi_{f_a}(t) - \\varphi_f(t)}$, $t \\in [0, 15]$", "maximum $\\abs{\\varphi_{f_a}(t) - \\varphi_f(t)}$, $t \\in [0, 15]$")} value={num(maxDphi, 3)} />
          <Callout tone={integer ? 'good' : 'warn'}>
            <RichText
              text={
                integer
                  ? tr("$\\omega$ es múltiplo de $\\pi$: $\\sin(\\omega k) = 0$ para todo entero $k$ y los seis momentos coinciden con los de la log-normal salvo el error de cuadratura. Dos leyes distintas, los mismos momentos.", "$\\omega$ is a multiple of $\\pi$: $\\sin(\\omega k) = 0$ for every integer $k$, and all six moments agree with the log-normal up to quadrature error. Different laws, same moments.")
                  : tr("$\\omega$ no es múltiplo de $\\pi$: $\\sin(\\omega k) \\neq 0$ y los momentos se separan en $a\\,e^{-\\omega^2/2}\\sin(\\omega k)$. Para que se parezcan hace falta $\\omega \\in \\pi\\mathbb{Z}$.", "$\\omega$ is not a multiple of $\\pi$: $\\sin(\\omega k) \\neq 0$ and moments differ by $a\\,e^{-\\omega^2/2}\\sin(\\omega k)$. Agreement requires $\\omega \\in \\pi\\mathbb{Z}$.")
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem 0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: 2 }}>
            <RichText text={tr("Densidad de $X$ en la escala $x$", "Density of $X$ on the $x$ scale")} />
          </div>
          <Plot x={[0, 5]} y={[-0.08, 1.55]} equal={false} height={narrow ? 220 : 250} grid={false} axes={false} margin={{ bottom: 26, right: 14, left: 12 }} ariaLabel={tr("Densidad log-normal y su perturbación", "Log-normal density and its perturbation")}>
            <Segment from={[0, 0]} to={[5, 0]} color="var(--ink-3)" width={1} />
            <AxisTicks xs={[0, 1, 2, 3, 4, 5].map((v) => [v, String(v)] as [number, string])} />
            <Curve points={xs.map((x) => [x, f0(x)] as Vec2)} color="var(--ink-2)" width={1.8} dashed />
            <Curve points={xs.map((x) => [x, fa(x)] as Vec2)} color={COL_A} width={2.3} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: 2 }}>
            <RichText text={tr("Densidad de $U = \\log X$: una gaussiana con una sinusoide", "Density of $U = \\log X$: a Gaussian with a sinusoid")} />
          </div>
          <Plot x={[-4, 4]} y={[-0.06, 0.8]} equal={false} height={narrow ? 220 : 250} grid={false} axes={false} margin={{ bottom: 26, right: 14, left: 12 }} ariaLabel={tr("Densidad de log X", "Density of log X")}>
            <Segment from={[-4, 0]} to={[4, 0]} color="var(--ink-3)" width={1} />
            <AxisTicks xs={[-4, -2, 0, 2, 4].map((v) => [v, v < 0 ? `−${-v}` : String(v)] as [number, string])} />
            <Curve points={us.map((u) => [u, gauss(u)] as Vec2)} color="var(--ink-2)" width={1.8} dashed />
            <Curve points={us.map((u) => [u, gauss(u) * (1 + a * Math.sin(w * u))] as Vec2)} color={COL_A} width={2.3} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: 2 }}>
            <RichText text={tr("La función característica sí los distingue: $\\abs{\\varphi_{f_a}(t) - \\varphi_f(t)}$", "The characteristic function does distinguish them: $\\abs{\\varphi_{f_a}(t) - \\varphi_f(t)}$")} />
          </div>
          <Plot x={[0, T_MAXC]} y={[-0.02, 0.26]} equal={false} height={narrow ? 200 : 210} grid={false} axes={false} margin={{ bottom: 26, right: 14, left: 12 }} ariaLabel={tr("Diferencia de las funciones características", "Difference between characteristic functions")}>
            <Segment from={[0, 0]} to={[T_MAXC, 0]} color="var(--ink-3)" width={1} />
            <AxisTicks xs={[0, 5, 10, 15].map((v) => [v, String(v)] as [number, string])} />
            <Curve points={T_GRID.map((t, i) => [t, a * dphi1[i]] as Vec2)} color={COL_A} width={2.2} />
          </Plot>
        </div>
        <div style={{ minWidth: 0, overflowX: 'auto' }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: 2 }}>
            <RichText text={tr("Momentos $\\E[X^k]$: log-normal y perturbada", "Moments $\\E[X^k]$: log-normal and perturbed")} />
          </div>
          <table style={{ borderCollapse: 'collapse', width: '100%', font: '500 0.74rem var(--font-sans)', fontVariantNumeric: 'tabular-nums', color: 'var(--ink-2)' }}>
            <thead>
              <tr style={{ color: 'var(--ink-3)', textAlign: 'right' }}>
                <th style={{ textAlign: 'left', padding: '2px 6px 2px 0' }}>k</th>
                <th style={{ padding: '2px 6px' }}>e^(k²/2)</th>
                <th style={{ padding: '2px 6px' }}>{tr("con a", "with a")}</th>
                <th style={{ padding: '2px 0 2px 6px' }}>{tr("dif. rel.", "rel. diff.")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.k} style={{ textAlign: 'right', borderTop: '1px solid var(--viz-grid)' }}>
                  <td style={{ textAlign: 'left', padding: '2px 6px 2px 0' }}>{r.k}</td>
                  <td style={{ padding: '2px 6px' }}>{big(r.exact)}</td>
                  <td style={{ padding: '2px 6px', color: COL_A }}>{big(r.ma)}</td>
                  <td style={{ padding: '2px 0 2px 6px', color: r.rel > 1e-9 ? 'var(--viz-8)' : 'var(--ink-2)' }}>{sci(r.rel, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: 'log-normal $f$', color: 'var(--ink-2)', kind: 'dash' },
            { label: tr("perturbada $f_a = f\\,(1 + a\\sin(\\omega\\log x))$", "perturbed $f_a = f\\,(1 + a\\sin(\\omega\\log x))$"), color: COL_A, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
