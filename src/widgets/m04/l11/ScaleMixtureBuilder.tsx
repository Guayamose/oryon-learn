import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Toggle, Button, Readout, Legend, RichText, ROLE, rng, type Vec2 } from '@/widgets/kit';
import { Phi, phi, EdgeTicks, tPdf, tCdf, lgamma, gammaSample, panelTitle, cols, useNarrow, num } from './lib';

/**
 * Interactivo 4 de m04-l11: la t de Student como mezcla de gaussianas.
 * Pregunta: ¿de dónde salen las colas pesadas? Se sortean precisiones W_k ~ Gamma(ν/2, tasa ν/2) y se dibujan las
 * gaussianas N(0, 1/W_k); su promedio converge a la densidad t_ν. Cada curva fina es una gaussiana muy normal; el
 * promedio de K de ellas tiene colas pesadas porque unas pocas tienen una varianza enorme. El eje logarítmico las deja a la vista.
 */

const KMAX = 2000;
const XS = Array.from({ length: 241 }, (_, i) => -6 + i * 0.05);
const FLOOR = 1e-6;

const gammaPdf = (w: number, a: number, b: number) => (w <= 0 ? 0 : Math.exp(a * Math.log(b) + (a - 1) * Math.log(w) - b * w - lgamma(a)));

export default function ScaleMixtureBuilder({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [nu, setNu] = useState(3);
  const [K, setK] = useState(12);
  const [logY, setLogY] = useState(false);
  const [seed, setSeed] = useState(3);

  // precisiones sorteadas: W_i = Gamma(ν/2) / (ν/2), una por componente, deterministas en (semilla, i)
  const ws = useMemo(() => {
    const a = nu / 2;
    const w = new Float64Array(KMAX);
    for (let i = 0; i < KMAX; i++) w[i] = gammaSample(a, rng(seed * 100003 + i * 7 + 1)) / a;
    return w;
  }, [nu, seed]);

  const shown = Math.min(K, 40);
  const ty = (d: number) => (logY ? Math.log10(Math.max(d, FLOOR)) : d);

  const mix = useMemo(() => {
    const dens = new Float64Array(XS.length);
    for (let j = 0; j < XS.length; j++) {
      let s = 0;
      for (let i = 0; i < K; i++) {
        const sd = 1 / Math.sqrt(ws[i]);
        s += phi(XS[j] / sd) / sd;
      }
      dens[j] = s / K;
    }
    return dens;
  }, [ws, K]);

  const exact = useMemo(() => XS.map((x) => tPdf(x, nu)), [nu]);
  const l1 = useMemo(() => {
    let s = 0;
    for (let j = 0; j < XS.length; j++) s += Math.abs(mix[j] - exact[j]) * 0.05;
    return s;
  }, [mix, exact]);

  const thin = useMemo(() => {
    const out: Vec2[][] = [];
    for (let i = 0; i < shown; i++) {
      const sd = 1 / Math.sqrt(ws[i]);
      out.push(XS.map((x) => [x, ty(phi(x / sd) / sd)] as Vec2));
    }
    return out;
  }, [ws, shown, logY]); // eslint-disable-line react-hooks/exhaustive-deps

  const mixPts = useMemo(() => XS.map((x, j) => [x, ty(mix[j])] as Vec2), [mix, logY]); // eslint-disable-line react-hooks/exhaustive-deps
  const tPts = useMemo(() => XS.map((x, j) => [x, ty(exact[j])] as Vec2), [exact, logY]); // eslint-disable-line react-hooks/exhaustive-deps
  const nPts = useMemo(() => XS.map((x) => [x, ty(phi(x))] as Vec2), [logY]); // eslint-disable-line react-hooks/exhaustive-deps

  // P(|X| > 4): exacta de la t, de la normal y estimada con las K gaussianas (promedio de colas condicionales)
  const tail = useMemo(() => {
    let s = 0;
    for (let i = 0; i < K; i++) s += 2 * (1 - Phi(4 * Math.sqrt(ws[i])));
    return { mix: s / K, t: 2 * tCdf(-4, nu), n: 2 * (1 - Phi(4)) };
  }, [ws, K, nu]);

  // precisiones de las primeras componentes y densidad gamma
  const gamma = useMemo(() => {
    const a = nu / 2;
    const pts: Vec2[] = [];
    for (let i = 1; i <= 120; i++) {
      const w = (3 * i) / 120;
      pts.push([w, Math.min(gammaPdf(w, a, a), 2.2)]);
    }
    return pts;
  }, [nu]);

  const varT = nu > 2 ? nu / (nu - 2) : Infinity;
  const kurtT = nu > 4 ? 6 / (nu - 4) : Infinity;
  // el margen bajo cero deja sitio a las marcas del eje x sin que las tapen las curvas
  const yDom: [number, number] = logY ? [-4.95, -0.2] : [-0.045, 0.62];
  const yTicksL = logY ? [-4, -3, -2, -1] : [0.1, 0.2, 0.3, 0.4, 0.5];
  const H = narrow ? 250 : 320;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setNu(3);
        setK(12);
        setLogY(false);
        setSeed(3);
      }}
      hint={en ? "Raise $K$ and see the average (magenta) approach the $t$ (dashed). Turn on the log axis to see tails and lower $\\nu$: the widest Gaussians (small precisions $w$) sustain the tail." : "Sube $K$ y mira cómo el promedio (magenta) se pega a la $t$ (discontinua). Activa el eje logarítmico para ver las colas, y baja $\\nu$: las gaussianas más anchas (precisiones $w$ pequeñas) son las que sostienen la cola."}
      controls={
        <>
          <Slider label={en ? "Degrees of freedom $\\nu$" : "Grados de libertad $\\nu$"} value={nu} min={1} max={30} step={0.5} onChange={setNu} />
          <Slider label={en ? "Gaussians in the mixture $K$" : "Gaussianas en la mezcla $K$"} value={Math.log10(K)} min={0} max={Math.log10(KMAX)} step={0.02} onChange={(v) => setK(Math.max(1, Math.round(Math.pow(10, v))))} format={() => String(K)} />
          <Toggle label={en ? "Logarithmic axis (tails)" : "Eje logarítmico (colas)"} checked={logY} onChange={setLogY} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New precisions" : "Nuevas precisiones"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$L^1$ distance on $[-6, 6]$ between the mixture and $t$" : "Distancia $L^1$ en $[-6, 6]$ entre la mezcla y la $t$"} value={num(l1, 4)} color={ROLE.w} emphasis />
          <Readout label={en ? "$\\Pr(\\abs{X} > 4)$: mixture / $t_\\nu$ / normal" : "$\\Pr(\\abs{X} > 4)$: mezcla / $t_\\nu$ / normal"} value={`${num(100 * tail.mix, 3)} % / ${num(100 * tail.t, 3)} % / ${num(100 * tail.n, 4)} %`} />
          <Readout label={en ? "Variance of $t$, $\\nu/(\\nu - 2)$" : "Varianza de la $t$, $\\nu/(\\nu - 2)$"} value={Number.isFinite(varT) ? num(varT, 3) : '∞'} />
          <Readout label={en ? "Excess kurtosis, $6/(\\nu - 4)$" : "Curtosis en exceso, $6/(\\nu - 4)$"} value={Number.isFinite(kurtT) ? num(kurtT, 3) : '∞'} />
        </>
      }
    >
      <div style={cols(narrow, 'minmax(0, 1.55fr) minmax(0, 1fr)')}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={logY ? (en ? "$\\log_{10}$ density: tails in view" : '$\\log_{10}$ de la densidad: las colas a la vista') : (en ? "Densities: each thin curve is $\\mathrm{N}(0, 1/w_k)$" : 'Densidades: cada curva fina es $\\mathrm{N}(0, 1/w_k)$')} />
          </div>
          <Plot x={[-6, 6]} y={yDom} equal={false} height={H} grid="major" axes={false} ticks={false} xStep={2} yStep={logY ? 1 : 0.1} ariaLabel={en ? "Gaussians with random variance, their average and t density" : "Gaussianas de varianza aleatoria, su promedio y la densidad t"}>
            <EdgeTicks xTicks={[-4, -2, 0, 2, 4]} fmt={(v) => num(v, 0)} />
            <EdgeTicks yTicks={yTicksL} fmt={(v) => (logY ? `1e${num(v, 0)}` : num(v, 1))} />
            {thin.map((pts, i) => (
              <Curve key={i} points={pts} color={ROLE.u} width={1.1} opacity={0.3} />
            ))}
            <Curve points={nPts} color={ROLE.e2} width={1.6} dashed opacity={0.9} />
            <Curve points={tPts} color={ROLE.truth} width={2.2} dashed />
            <Curve points={mixPts} color={ROLE.w} width={3} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Precisions $w_k$ come from Gamma$(\\nu/2, \\nu/2)$" : "Las precisiones $w_k$ salen de una Gamma$(\\nu/2, \\nu/2)$"} />
          </div>
          <Plot x={[0, 3]} y={[-0.3, 2.2]} equal={false} height={H} grid="major" axes={false} ticks={false} xStep={1} yStep={0.5} ariaLabel={en ? "Gamma density of precision and sampled precisions" : "Densidad gamma de la precisión y precisiones sorteadas"}>
            <EdgeTicks xTicks={[0.5, 1, 1.5, 2, 2.5]} yTicks={[1, 2]} fmt={(v) => num(v, 1)} />
            <Curve points={gamma} color={ROLE.e1} width={2.5} />
            {Array.from({ length: shown }, (_, i) => {
              const w = Math.min(ws[i], 2.98);
              return <Segment key={i} from={[w, 0]} to={[w, 0.16]} color={ROLE.u} width={2} opacity={0.65} />;
            })}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: (en ? "Gaussians $\\mathrm{N}(0, 1/w_k)$" : 'gaussianas $\\mathrm{N}(0, 1/w_k)$'), color: ROLE.u, kind: 'line' },
            { label: (en ? "average of the $K$" : 'promedio de las $K$'), color: ROLE.w, kind: 'line' },
            { label: (en ? "exact $t_\\nu$ density" : 'densidad $t_\\nu$ exacta'), color: ROLE.truth, kind: 'dash' },
            { label: '$\\mathrm{N}(0, 1)$', color: ROLE.e2, kind: 'dash' },
            { label: (en ? "density of $W$ and sampled precisions" : 'densidad de $W$ y precisiones sorteadas'), color: ROLE.e1, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
