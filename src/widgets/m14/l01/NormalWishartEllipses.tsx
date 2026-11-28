import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  PointMark,
  Slider,
  Button,
  Toggle,
  Readout,
  Legend,
  Callout,
  RichText,
  rng,
  num,
  pct,
  useNarrow,
  ROLE,
} from '@/widgets/kit';
import type { Vec2 } from '@/widgets/kit';
import { ellipsePoints, inv2s, det2s, quadS, wishartSample2, t2Radius2, type Sym2 } from './lib';

/*
  Interactivo 3 de m14-l01: elipses que se aprenden.
  Pregunta: ¿qué dice un prior Normal-Wishart sobre la covarianza, cómo se concentra con los datos y cuánto más anchas son las
  colas de la predictiva t que las de la gaussiana con parámetros estimados?
  Modelo (convención de Bishop, d = 2): Λ ~ W(W0, ν0) con E[Λ] = ν0 W0, μ | Λ ~ N(m0, (κ0 Λ)⁻¹), m0 = 0.
  Se parametriza W0⁻¹ = ν0 Σ0 con Σ0 = s² [[1, ρ0], [ρ0, 1]]: así E[Λ] = Σ0⁻¹ y ν0 cuenta las pseudo-observaciones de covarianza.
  Datos: los de una reserva fija generada con rng(20) (semilla elegida porque sus primeros puntos son típicos de la verdad, sin un atípico de 3σ al principio) a partir de N(μ*, Σ*) con Σ* = [[1, 0.6], [0.6, 0.8]], más los clics del lector.
  Las nubes de elipses son muestras reales de la posterior (Λ por Bartlett y μ | Λ), con números aleatorios comunes.
*/

const D = 2;
const K = 30; // elipses de la nube
const MU_TRUE: Vec2 = [0.3, -0.2];
const SIG_TRUE: Sym2 = [1.0, 0.6, 0.8];
const POOL = 160;

// reservas deterministas
const g = rng(20);
const L11 = Math.sqrt(SIG_TRUE[0]);
const L21 = SIG_TRUE[1] / L11;
const L22 = Math.sqrt(SIG_TRUE[2] - L21 * L21);
const drawTrue = (): Vec2 => {
  const a = g.normal();
  const b = g.normal();
  return [MU_TRUE[0] + L11 * a, MU_TRUE[1] + L21 * a + L22 * b];
};
const DATA_POOL: Vec2[] = Array.from({ length: 60 }, drawTrue);
const TEST_POOL: Vec2[] = Array.from({ length: 3000 }, drawTrue);
const gs = rng(21);
const SAMPLES = Array.from({ length: K }, () => ({
  z1: Array.from({ length: POOL }, () => gs.normal()),
  z2: Array.from({ length: POOL }, () => gs.normal()),
  a21: gs.normal(),
  w: [gs.normal(), gs.normal()] as Vec2,
}));

interface Post {
  mn: Vec2;
  kn: number;
  nun: number;
  Wninv: Sym2;
}

/** Actualización Normal-Wishart con m0 = 0 (estadísticos suficientes: n, media y dispersión). */
function update(k0: number, nu0: number, W0inv: Sym2, pts: Vec2[]): Post & { xbar: Vec2; S: Sym2 } {
  const n = pts.length;
  const xbar: Vec2 = n ? [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n] : [0, 0];
  let S: Sym2 = [0, 0, 0];
  for (const p of pts) {
    const d0 = p[0] - xbar[0];
    const d1 = p[1] - xbar[1];
    S = [S[0] + d0 * d0, S[1] + d0 * d1, S[2] + d1 * d1];
  }
  const kn = k0 + n;
  const c = (k0 * n) / kn;
  const mn: Vec2 = [(n * xbar[0]) / kn, (n * xbar[1]) / kn];
  const Wninv: Sym2 = [W0inv[0] + S[0] + c * xbar[0] * xbar[0], W0inv[1] + S[1] + c * xbar[0] * xbar[1], W0inv[2] + S[2] + c * xbar[1] * xbar[1]];
  return { mn, kn, nun: nu0 + n, Wninv, xbar, S };
}

function cloud(m: Vec2, kappa: number, nu: number, Winv: Sym2): { mu: Vec2; Sigma: Sym2 }[] {
  const W = inv2s(Winv);
  return SAMPLES.map((s) => {
    const Lam = wishartSample2(W, nu, s.z1, s.z2, s.a21);
    const Sigma = inv2s(Lam);
    const l11 = Math.sqrt(Sigma[0]);
    const l21 = Sigma[1] / l11;
    const l22 = Math.sqrt(Math.max(Sigma[2] - l21 * l21, 1e-12));
    const sc = 1 / Math.sqrt(kappa);
    return { mu: [m[0] + sc * l11 * s.w[0], m[1] + sc * (l21 * s.w[0] + l22 * s.w[1])] as Vec2, Sigma };
  });
}

export default function NormalWishartEllipses({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [nu0, setNu0] = useState(3);
  const [k0, setK0] = useState(1);
  const [s0, setS0] = useState(1.0);
  const [rho0, setRho0] = useState(0);
  const [pts, setPts] = useState<Vec2[]>(() => DATA_POOL.slice(0, 4));
  const [used, setUsed] = useState(4); // cuántos puntos de la reserva se han usado
  const [showPrior, setShowPrior] = useState(false);
  const narrow = useNarrow();

  const Sigma0: Sym2 = [s0 * s0, rho0 * s0 * s0, s0 * s0];
  const W0inv: Sym2 = [nu0 * Sigma0[0], nu0 * Sigma0[1], nu0 * Sigma0[2]];
  const n = pts.length;
  const post = useMemo(() => update(k0, nu0, W0inv, pts), [k0, nu0, s0, rho0, pts]); // eslint-disable-line react-hooks/exhaustive-deps
  const postCloud = useMemo(() => cloud(post.mn, post.kn, post.nun, post.Wninv), [post]);
  const priorCloud = useMemo(() => (showPrior ? cloud([0, 0], k0, nu0, W0inv) : []), [showPrior, k0, nu0, s0, rho0]); // eslint-disable-line react-hooks/exhaustive-deps

  // predictiva t: grados nu_n − d + 1, escala (κ_n + 1) / (κ_n (ν_n − d + 1)) W_n⁻¹
  const dof = post.nun - D + 1;
  const scaleT = (post.kn + 1) / (post.kn * dof);
  const SigT: Sym2 = [scaleT * post.Wninv[0], scaleT * post.Wninv[1], scaleT * post.Wninv[2]];
  const r2t = t2Radius2(dof, 0.95);
  const r2g = -2 * Math.log(0.05); // χ²_2 al 95 %
  const havePlug = n >= 3;
  const Sml: Sym2 = [post.S[0] / n, post.S[1] / n, post.S[2] / n];

  const cover = useMemo(() => {
    const iT = inv2s(SigT);
    const iG = havePlug ? inv2s(Sml) : null;
    let cT = 0;
    let cG = 0;
    for (const p of TEST_POOL) {
      const dt: Vec2 = [p[0] - post.mn[0], p[1] - post.mn[1]];
      if (quadS(iT, dt) <= r2t) cT++;
      if (iG) {
        const dg: Vec2 = [p[0] - post.xbar[0], p[1] - post.xbar[1]];
        if (quadS(iG, dg) <= r2g) cG++;
      }
    }
    return { t: cT / TEST_POOL.length, g: iG ? cG / TEST_POOL.length : NaN };
  }, [post, havePlug]); // eslint-disable-line react-hooks/exhaustive-deps

  const areaT = Math.PI * r2t * Math.sqrt(det2s(SigT));
  const areaG = havePlug ? Math.PI * r2g * Math.sqrt(det2s(Sml)) : NaN;
  const eSig: Sym2 | null = post.nun > D + 1 ? [post.Wninv[0] / (post.nun - D - 1), post.Wninv[1] / (post.nun - D - 1), post.Wninv[2] / (post.nun - D - 1)] : null;


  return (
    <Widget locale={localeOverride}
      onReset={() => {
        setNu0(3);
        setK0(1);
        setS0(1.0);
        setRho0(0);
        setPts(DATA_POOL.slice(0, 4));
        setUsed(4);
        setShowPrior(false);
      }}
      hint={en ? "Click the plane to add points or use the buttons (which draw from $\\Normal(\\vb{\\mu}^*, \\mat{\\Sigma}^*)$ with a fixed seed). With few data, compare the 95 % t region (magenta) with the estimated Gaussian region (dashed red)." : "Haz clic en el plano para añadir puntos, o usa los botones (extraen de $\\Normal(\\vb{\\mu}^*, \\mat{\\Sigma}^*)$ con semilla fija). Con pocos datos, compara la región del 95 % de la t (magenta) con la de la gaussiana con parámetros estimados (roja discontinua)."}
      layout="side"
      controls={
        <>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              onClick={() => {
                if (used < DATA_POOL.length) {
                  setPts((p) => [...p, DATA_POOL[used]]);
                  setUsed(used + 1);
                }
              }}
            >
              {en ? '+1 point' : '+1 punto'}
            </Button>
            <Button
              onClick={() => {
                const k = Math.min(5, DATA_POOL.length - used);
                if (k > 0) {
                  setPts((p) => [...p, ...DATA_POOL.slice(used, used + k)]);
                  setUsed(used + k);
                }
              }}
            >
              +5
            </Button>
            <Button
              onClick={() => {
                setPts([]);
                setUsed(0);
              }}
            >
              {en ? 'Clear data' : 'Borrar datos'}
            </Button>
          </div>
          <Slider label={en ? "Covariance pseudo-observations $\\nu_0$" : "Pseudo-observaciones de covarianza $\\nu_0$"} value={nu0} min={2} max={30} step={1} onChange={setNu0} />
          <Slider label={en ? "Mean pseudo-observations $\\kappa_0$" : "Pseudo-observaciones de la media $\\kappa_0$"} value={k0} min={0.1} max={10} step={0.1} onChange={setK0} />
          <Slider label={en ? "Prior scale $s$ ($\\mat{\\Sigma}_0 = s^2[\\,1\\ \\rho_0;\\ \\rho_0\\ 1\\,]$)" : "Escala del prior $s$ ($\\mat{\\Sigma}_0 = s^2[\\,1\\ \\rho_0;\\ \\rho_0\\ 1\\,]$)"} value={s0} min={0.3} max={2.5} step={0.05} onChange={setS0} />
          <Slider label={en ? "Prior correlation $\\rho_0$" : "Correlación del prior $\\rho_0$"} value={rho0} min={-0.9} max={0.9} step={0.05} onChange={setRho0} />
          <Toggle label={en ? "Also show the prior cloud (gray)" : "Mostrar también la nube del prior (gris)"} checked={showPrior} onChange={setShowPrior} color="var(--ink-3)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Data $n$" : "Datos $n$"} value={String(n)} emphasis />
          <Readout label="$\nu_n = \nu_0 + n$" value={String(post.nun)} />
          <Readout label={en ? "t degrees of freedom: $\\nu_n - d + 1$" : "Grados de la t: $\\nu_n - d + 1$"} value={String(dof)} color={ROLE.w} emphasis />
          <Readout label={en ? "Actual 95 % coverage (t)" : "Cobertura real del 95 % (t)"} value={pct(cover.t, 1)} color={ROLE.w} />
          <Readout label={en ? "Actual 95 % coverage (estimated Gaussian)" : "Cobertura real del 95 % (gaussiana estimada)"} value={havePlug ? pct(cover.g, 1) : 'n ≥ 3'} color={ROLE.v} />
          <Readout label={en ? "Region area: t / Gaussian" : "Área de la región: t / gaussiana"} value={havePlug ? num(areaT / areaG, 2) : 'n ≥ 3'} />
          <Readout label={en ? "$\\mat{\\Sigma}^*$ true" : "$\\mat{\\Sigma}^*$ verdadera"} value="1 · 0.6 · 0.8" />
          <Readout label="$\E[\mat{\Sigma}]$ posterior" value={eSig ? `${num(eSig[0], 2)} · ${num(eSig[1], 2)} · ${num(eSig[2], 2)}` : en ? 'requires ν_n > 3' : 'requiere ν_n > 3'} />
          <Callout tone="info">
            <RichText text={en ? `Matrices are read as $\\Sigma_{11} \\cdot \\Sigma_{12} \\cdot \\Sigma_{22}$. Coverage uses 3000 new points from the true distribution and this one dataset, so it varies across datasets. The calibration cell calculates the average over many datasets.` : `Las matrices se leen $\\Sigma_{11} \\cdot \\Sigma_{12} \\cdot \\Sigma_{22}$. La cobertura se mide con 3000 puntos nuevos de la distribución verdadera y con este único conjunto de datos: fluctúa de un conjunto a otro. El promedio sobre muchos conjuntos se calcula en la celda de calibración.`} />
          </Callout>
        </>
      }
    >
      <Plot
        x={[-4.5, 4.5]}
        y={[-3.4, 3.4]}
        height={narrow ? 320 : 460}
        grid="major"
        xStep={1}
        yStep={1}
        onClick={(p) => setPts((q) => [...q, [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]])}
        ariaLabel={en ? "Covariance ellipses sampled from the Normal-Wishart posterior, data and 95 % predictive regions" : "Nube de elipses de covarianza muestreadas de la posterior Normal-Wishart, datos y regiones predictivas del 95 %"}
      >
        {priorCloud.map((c, i) => (
          <Curve key={`p${i}`} points={ellipsePoints(c.mu, c.Sigma, 1, 48)} color="var(--ink-3)" width={1} opacity={0.35} />
        ))}
        {postCloud.map((c, i) => (
          <Curve key={`q${i}`} points={ellipsePoints(c.mu, c.Sigma, 1, 48)} color="var(--viz-5)" width={1.1} opacity={0.38} />
        ))}
        <Curve points={ellipsePoints(MU_TRUE, SIG_TRUE, 1, 72)} color="var(--ink-2)" width={1.75} dashed />
        {havePlug && <Curve points={ellipsePoints(post.xbar, Sml, Math.sqrt(r2g), 96)} color={ROLE.v} width={2} dashed />}
        <Curve points={ellipsePoints(post.mn, SigT, Math.sqrt(r2t), 96)} color={ROLE.w} width={2.75} />
        {pts.map((p, i) => (
          <PointMark key={i} at={p} color={ROLE.u} r={3.8} />
        ))}
      </Plot>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? "data" : "datos"), color: ROLE.u, kind: 'dot' },
            { label: (en ? "1σ ellipses of posterior-sampled covariances" : "elipses 1σ de covarianzas muestreadas de la posterior"), color: 'var(--viz-5)', kind: 'line' },
            { label: (en ? "95 % t predictive region (thick line)" : "región del 95 % de la predictiva t (trazo grueso)"), color: ROLE.w, kind: 'line' },
            { label: (en ? "95 % Gaussian region with $\\bar{\\vb{x}}$ and $\\mat{S}/n$" : "región del 95 % de la gaussiana con $\\bar{\\vb{x}}$ y $\\mat{S}/n$"), color: ROLE.v, kind: 'dash' },
            { label: (en ? "true covariance $\\mat{\\Sigma}^*$ (1σ)" : "covarianza verdadera $\\mat{\\Sigma}^*$ (1σ)"), color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
