import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, Slider, Readout, Legend, Callout, RichText, ROLE, num, useNarrow, type Vec2 } from '@/widgets/kit';
import { PlotText, sci, wilkinsonRoots, wilkinsonStart, wilkDeriv, useMounted, type Cx } from './lib';

/*
  Interactivo 2 de m09-l03: las raíces de Wilkinson se dispersan.
  Pregunta: ¿puede un problema de aspecto inocente (las raíces 1, 2, ..., 20) estar pésimamente condicionado?
  El lector fija ε, el cambio del coeficiente de x¹⁹: p_ε(x) = (x − 1)(x − 2)···(x − 20) − ε x¹⁹ (Wilkinson usó
  ε = 2⁻²³). Las raíces se calculan con el método de Aberth evaluando p_ε en forma de producto (no a partir de los
  coeficientes, que en float64 ya estarían redondeados), por continuación desde ε = 10⁻¹⁴, y se dibuja su
  trayectoria. Con ε = 2⁻²³ salen los pares complejos de Wilkinson (16.73 ± 2.81i, ...), comprobados con mpmath.
  El lector elige una raíz k y compara su desplazamiento real con la predicción lineal ε k¹⁹ / |p'(k)|.
*/

const EPS_W = 2 ** -23;
const LOG_MIN = -14;
const LOG_MAX = Math.log10(EPS_W); // ≈ −6.92

export default function WilkinsonRoots({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const mounted = useMounted();
  const [logEps, setLogEps] = useState(LOG_MAX);
  const [sel, setSel] = useState(16);
  const eps = logEps === LOG_MAX ? EPS_W : 10 ** logEps; // exactamente 2⁻²³ en el extremo

  // trayectorias por continuación: 90 pasos logarítmicos de 10^LOG_MIN a ε
  const traj = useMemo(() => {
    if (!mounted) return null;
    const steps = 90;
    let z: Cx[] = wilkinsonStart();
    z = wilkinsonRoots(10 ** LOG_MIN, z);
    const paths: Vec2[][] = z.map((w) => [[w[0], w[1]]]);
    for (let s = 1; s <= steps; s++) {
      const e = s === steps ? eps : 10 ** (LOG_MIN + ((logEps - LOG_MIN) * s) / steps);
      // empujón imaginario mínimo para que dos raíces reales que chocan puedan salir del eje
      const kick = z.map((w, i) => [w[0], Math.abs(w[1]) < 1e-9 ? (i % 2 === 0 ? 1e-6 : -1e-6) : w[1]] as Cx);
      z = wilkinsonRoots(e, kick);
      z.forEach((w, i) => paths[i].push([w[0], w[1]]));
    }
    // identifica cada raíz final con la raíz inicial k = i + 1 (orden de partida)
    return { paths, roots: z };
  }, [logEps, mounted]);

  const roots = traj?.roots ?? [];
  const isReal = (w: Cx) => Math.abs(w[1]) < 1e-6;
  const nComplex = roots.filter((w) => !isReal(w)).length;
  const maxIm = roots.reduce((m, w) => Math.max(m, Math.abs(w[1])), 0);
  const k = sel;
  const kappaK = (210 * k ** 18) / Math.abs(wilkDeriv(k)); // κ de la raíz k respecto a a19 = −210
  const predicted = (eps * k ** 19) / Math.abs(wilkDeriv(k)); // desplazamiento lineal
  const actual = traj ? Math.hypot(roots[k - 1][0] - k, roots[k - 1][1]) : NaN;

  const reset = () => {
    setLogEps(LOG_MAX);
    setSel(16);
  };

  const h = narrow ? 300 : 380;

  if (!mounted) return <div style={{ minHeight: 620 }} aria-hidden="true" />;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={english ? 'Move $\\varepsilon$ from $10^{-14}$ and see when the first roots collide. Choose a root to compare its displacement with the linear prediction.' : 'Mueve $\\varepsilon$ desde $10^{-14}$ y mira cuándo chocan las primeras raíces. Elige una raíz para comparar su desplazamiento con la predicción lineal.'}
      controls={
        <>
          <Slider label={english ? 'Perturbation $\\varepsilon$ of coefficient of $x^{19}$' : 'Perturbación $\\varepsilon$ del coeficiente de $x^{19}$'} value={logEps} min={LOG_MIN} max={LOG_MAX} step={0.02} onChange={setLogEps} format={(v) => (Math.abs(v - LOG_MAX) < 1e-9 ? '2⁻²³' : sci(10 ** v, 2))} />
          <Slider label={english ? 'Tracked root $k$' : 'Raíz seguida $k$'} value={sel} min={1} max={20} step={1} onChange={(v) => setSel(Math.round(v))} format={(v) => String(Math.round(v))} color={ROLE.e1} />
        </>
      }
      readouts={
        <>
          <Readout label="$\varepsilon$" value={sci(eps, 3)} />
          <Readout label={english ? 'Relative coefficient change, $\\varepsilon/210$' : 'Cambio relativo del coeficiente, $\\varepsilon/210$'} value={sci(eps / 210, 2)} />
          <Readout label={english ? 'Roots no longer real' : 'Raíces que ya no son reales'} value={`${nComplex} ${english ? 'of' : 'de'} 20`} emphasis={nComplex > 0} />
          <Readout label={english ? 'Largest imaginary part' : 'Mayor parte imaginaria'} value={num(maxIm, 3)} />
          <Readout label={english ? `$\\kappa$ of root ${k} relative to $a_{19}$` : `$\\kappa$ de la raíz ${k} respecto a $a_{19}$`} value={sci(kappaK, 3)} color={ROLE.e1} />
          <Readout label={english ? "Predicted displacement $\\varepsilon k^{19}/\\abs{p'(k)}$" : "Desplazamiento predicho $\\varepsilon k^{19}/\\abs{p'(k)}$"} value={sci(predicted, 3)} />
          <Readout label={english ? 'Actual displacement' : 'Desplazamiento real'} value={Number.isFinite(actual) ? sci(actual, 3) : '…'} />
          {traj && nComplex > 0 && (
            <Callout tone="warn">
              <RichText text={english ? `A relative change of ${sci(eps / 210, 2)} in one coefficient has turned ${nComplex} real roots into ${nComplex / 2} complex pairs.` : `Un cambio relativo de ${sci(eps / 210, 2)} en un coeficiente ha convertido ${nComplex} raíces reales en ${nComplex / 2} pares complejos.`} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[0, 22]} y={[-3.4, 3.4]} equal={false} height={h} grid="major" xStep={2} yStep={1} ticks={!narrow} ariaLabel={english ? 'Complex plane with roots of the perturbed Wilkinson polynomial' : 'Plano complejo con las raíces del polinomio de Wilkinson perturbado'}>
        <Segment from={[0, 0]} to={[22, 0]} color="var(--viz-axis)" width={1.25} />
        {traj?.paths.map((p, i) => (
          <Curve key={i} points={p} color={i + 1 === k ? ROLE.e1 : ROLE.u} width={i + 1 === k ? 2 : 1.25} opacity={i + 1 === k ? 0.9 : 0.45} />
        ))}
        {Array.from({ length: 20 }, (_, i) => (
          <PointMark key={`o${i}`} at={[i + 1, 0]} color="var(--ink-3)" r={3} hollow />
        ))}
        {roots.map((w, i) => (
          <PointMark key={`r${i}`} at={[w[0], w[1]]} color={i + 1 === k ? ROLE.e1 : ROLE.w} r={i + 1 === k ? 5.5 : 4} />
        ))}
        {!narrow && (
          <>
            <PlotText at={[1, 0]} offset={[0, 14]} style={{ fontSize: 10.5, fontWeight: 400 }}>
              1
            </PlotText>
            <PlotText at={[20, 0]} offset={[0, 14]} style={{ fontSize: 10.5, fontWeight: 400 }}>
              20
            </PlotText>
          </>
        )}
        {!traj && (
          <PlotText at={[11, 2]} style={{ fontWeight: 400 }}>
            {english ? 'calculating roots…' : 'calculando raíces…'}
          </PlotText>
        )}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: english ? 'unperturbed roots $1, 2, \\dots, 20$' : 'raíces sin perturbar $1, 2, \\dots, 20$', color: 'var(--ink-3)', kind: 'dot' },
            { label: english ? 'roots of $p_\\varepsilon$' : 'raíces de $p_\\varepsilon$', color: ROLE.w, kind: 'dot' },
            { label: english ? 'trajectory from $\\varepsilon = 10^{-14}$' : 'trayectoria desde $\\varepsilon = 10^{-14}$', color: ROLE.u, kind: 'line' },
            { label: english ? 'tracked root $k$ and trajectory' : 'raíz seguida $k$ y su trayectoria', color: ROLE.e1, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
