import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Segment, Polygon, Slider, Readout, Callout, RichText, Legend, LiveTex, usePlot, useNarrow, num, r2 } from '@/widgets/kit';
import { sci, sup } from './lib';

/*
  Interactivo 4 de m09-l08: el condicionamiento de una raíz y el criterio |f| < tol.
  Pregunta: ¿cuánto se puede fiar uno de |f(x)| pequeño como prueba de estar cerca de la raíz?
  f(x) = (x − 1)^m, pero evaluada como lo haría un programa que solo tiene sus coeficientes desarrollados:
  Horner en float64 (los números de JavaScript son exactamente los dobles IEEE de NumPy, sin FMA). Los puntos son
  los valores calculados; la curva, el valor exacto. Para m ≥ 2 aparece una nube de ruido de redondeo de tamaño
  ε_f alrededor de x = 1 en la que el signo calculado es aleatorio, de radio ≈ ε_f^{1/m}. Y la franja |f| ≤ tol
  acepta puntos a distancia tol^{1/m} de la raíz: con m = 7 y tol = 1e-10, a casi 0.04.
*/

const U = 2 ** -53;
const SAMPLES = 480;

function binomCoef(m: number): number[] {
  // coeficientes de (x − 1)^m de mayor a menor grado, enteros exactos
  const c = [1];
  for (let k = 1; k <= m; k++) c.push((-c[k - 1] * (m - k + 1)) / k);
  return c;
}
const horner = (a: number[], x: number) => {
  let p = 0;
  for (const c of a) p = p * x + c;
  return p;
};

function Dots({ pts, color }: { pts: [number, number][]; color: string }) {
  const { sx, sy, yDomain } = usePlot();
  return (
    <g>
      {pts.map(([x, y], i) => (y >= yDomain[0] && y <= yDomain[1] ? <circle key={i} cx={r2(sx(x))} cy={r2(sy(y))} r={1.7} fill={color} opacity={0.85} /> : null))}
    </g>
  );
}

export default function RootConditioning({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [m, setM] = useState(7);
  const [lw, setLw] = useState(Math.log10(0.015));
  const [lt, setLt] = useState(-10);
  const narrow = useNarrow();
  const w = 10 ** lw;
  const tol = 10 ** lt;
  const a = useMemo(() => binomCoef(m), [m]);

  const pts = useMemo(() => {
    const out: [number, number][] = [];
    for (let i = 0; i < SAMPLES; i++) {
      const x = 1 - w + (2 * w * (i + 0.5)) / SAMPLES;
      out.push([x, horner(a, x)]);
    }
    return out;
  }, [a, w]);

  // radio de la nube medido en una rejilla fina propia (independiente de la vista) y ruido máximo
  const cloud = useMemo(() => {
    if (m === 1) return { radius: 0, noise: 0 };
    const R = 3 * (2 * m * U * 2 ** m) ** (1 / m);
    let radius = 0;
    let noise = 0;
    const n = 8000;
    for (let i = 0; i <= n; i++) {
      const x = 1 - R + (2 * R * i) / n;
      const fx = horner(a, x);
      const ex = (x - 1) ** m;
      noise = Math.max(noise, Math.abs(fx - ex));
      if (ex !== 0 && Math.sign(fx) !== Math.sign(ex)) radius = Math.max(radius, Math.abs(x - 1));
    }
    return { radius, noise };
  }, [a, m]);

  const yMax = useMemo(() => {
    let v = Math.max(w ** m, 3 * cloud.noise, 1e-300);
    for (const [, y] of pts) v = Math.max(v, Math.abs(y));
    return 1.15 * v;
  }, [pts, w, m, cloud.noise]);

  const tolWidth = tol ** (1 / m);
  const predicted = cloud.noise > 0 ? cloud.noise ** (1 / m) : 0;
  const bandLo = Math.max(1 - w, 1 - tolWidth);
  const bandHi = Math.min(1 + w, 1 + tolWidth);
  const yBase = -0.94 * yMax;
  // el eje vertical se dibuja en unidades de 10^k para que las marcas no se redondeen todas a 0
  const ek = Math.floor(Math.log10(yMax));
  const S = 10 ** ek;
  const ys = (v: number) => v / S;

  return (
    <Widget locale={locale}
      onReset={() => {
        setM(7);
        setLw(Math.log10(0.015));
        setLt(-10);
      }}
      hint={tr("Sube la multiplicidad y acerca la vista hasta ver la nube de ruido. Después baja la tolerancia: la franja aceptada encoge como $\\mathrm{tol}^{1/m}$, no como tol.", "Increase multiplicity and zoom in until the noise cloud appears. Then lower tolerance: the accepted band shrinks as $\\mathrm{tol}^{1/m}$, not tol.")}
      controls={
        <>
          <Slider label={tr("Multiplicidad $m$", "Multiplicity $m$")} value={m} min={1} max={8} step={1} onChange={(v) => setM(Math.round(v))} format={(v) => String(Math.round(v))} color="var(--viz-2)" />
          <Slider label={tr("Semiancho de la vista", "View half-width")} value={lw} min={-4} max={-0.5} step={0.05} onChange={setLw} format={(v) => sci(10 ** v, 2)} />
          <Slider label={tr("Tolerancia de $|f(x)| \\le \\mathrm{tol}$", "Tolerance for $|f(x)| \\le \\mathrm{tol}$")} value={lt} min={-14} max={-2} step={0.5} onChange={setLt} format={(v) => sci(10 ** v, 2)} color="var(--viz-8)" />
          <LiveTex tex={`f(x) = (x - 1)^{${m}}`} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Ruido de redondeo máximo $\\varepsilon_f$ cerca de 1", "Maximum rounding noise $\\varepsilon_f$ near 1")} value={m === 1 ? tr("0 (exacta)", "0 (exact)") : sci(cloud.noise, 2)} />
          <Readout label={tr("Radio medido de la nube (signo calculado erróneo)", "Measured cloud radius (incorrect computed sign)")} value={m === 1 ? '0' : sci(cloud.radius, 2)} emphasis />
          <Readout label={tr("Predicción $\\varepsilon_f^{1/m}$", "Prediction $\\varepsilon_f^{1/m}$")} value={m === 1 ? '0' : sci(predicted, 2)} />
          <Readout label={tr("$|f| \\le \\mathrm{tol}$ acepta $|x - 1|$ hasta $\\mathrm{tol}^{1/m}$", "$|f| \\le \\mathrm{tol}$ accepts $|x - 1|$ up to $\\mathrm{tol}^{1/m}$")} value={sci(tolWidth, 2)} color="var(--viz-8)" emphasis />
          <Callout tone={m === 1 ? 'good' : 'warn'}>
            <RichText
              text={
                locale === 'en' ? (m === 1 ? 'Simple root with $|f\'| = 1$: $|f(x)| \\le \\mathrm{tol}$ is equivalent to $|x - 1| \\le \\mathrm{tol}$. A small residual is a good certificate.' : `Root of multiplicity ${m}: no floating-point calculation can locate it more accurately than $\\approx ${sci(cloud.radius, 2)}$, and $|f| \\le ${sci(tol, 1)}$ accepts any $x$ at distance ${sci(tolWidth, 2)}.`) : m === 1
                  ? 'Raíz simple con $|f\'| = 1$: $|f(x)| \\le \\mathrm{tol}$ equivale a $|x - 1| \\le \\mathrm{tol}$. El residuo pequeño sí es un buen certificado.'
                  : `Raíz de multiplicidad ${m}: ninguna cuenta en coma flotante puede localizarla mejor que $\\approx ${sci(cloud.radius, 2)}$, y $|f| \\le ${sci(tol, 1)}$ da por buena cualquier $x$ a distancia ${sci(tolWidth, 2)}.`
              }
            />
          </Callout>
        </>
      }
    >
      <Plot x={[1 - w, 1 + w]} y={[ys(-yMax), ys(yMax)]} equal={false} height={narrow ? 260 : 330} grid ticks={!narrow} margin={{ left: 30 }} ariaLabel={tr("Valores calculados de (x−1)^m desarrollado cerca de x = 1", "Computed values of expanded (x−1)^m near x = 1")}>
        {tol < yMax && <Polygon points={[[1 - w, ys(-tol)], [1 + w, ys(-tol)], [1 + w, ys(tol)], [1 - w, ys(tol)]]} fill="var(--viz-8)" fillOpacity={0.12} width={0} />}
        <Segment from={[1 - w, 0]} to={[1 + w, 0]} color="var(--viz-axis)" width={1.25} />
        {bandHi > bandLo && <Segment from={[bandLo, ys(yBase)]} to={[bandHi, ys(yBase)]} color="var(--viz-8)" width={5} opacity={0.75} />}
        {m > 1 && cloud.radius > 0 && cloud.radius < w && (
          <>
            <Segment from={[1 - cloud.radius, ys(-yMax)]} to={[1 - cloud.radius, ys(yMax)]} color="var(--viz-2)" width={1} dashed />
            <Segment from={[1 + cloud.radius, ys(-yMax)]} to={[1 + cloud.radius, ys(yMax)]} color="var(--viz-2)" width={1} dashed />
          </>
        )}
        <FunctionGraph f={(x) => ys((x - 1) ** m)} color="var(--ink-2)" width={1.75} />
        <Dots pts={pts.map(([x, y]) => [x, ys(y)] as [number, number])} color="var(--viz-1)" />
      </Plot>
      <div style={{ font: '500 0.74rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.2rem 0 0 0.25rem' }}>{locale === 'en' ? `Vertical axis: f(x) in units of 10${sup(ek)}. Points are computed with Horner from the ${m + 1} coefficients of expanded (x − 1)^${m}.` : `Eje vertical: f(x) en unidades de 10${sup(ek)}. Los puntos se calculan por Horner desde los ${m + 1} coeficientes de (x − 1)^${m} desarrollado.`}</div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: tr("valor calculado en float64", "value computed in float64"), color: 'var(--viz-1)', kind: 'dot' },
            { label: tr("valor exacto $(x - 1)^m$", "exact value $(x - 1)^m$"), color: 'var(--ink-2)', kind: 'line' },
            { label: tr("radio de la nube de ruido", "noise cloud radius"), color: 'var(--viz-2)', kind: 'dash' },
            { label: tr('$|f| \\le \\mathrm{tol}$ y las $x$ que acepta', '$|f| \\le \\mathrm{tol}$ and accepted $x$ values'), color: 'var(--viz-8)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
