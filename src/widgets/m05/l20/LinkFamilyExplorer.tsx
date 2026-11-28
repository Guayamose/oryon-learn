import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout, rng } from '@/widgets/kit';
import { Frame, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, linePath, bandPaths, f2, PhiInv, poissonQuantile, binomQuantile, FAMILIES, LINKS, BIN_M, type FamKey, type LinkKey } from './lib';

/*
  Interactivo 1 de m05-l20: enlace y familia.
  Pregunta: ¿qué decide la familia y qué decide el enlace?
  El lector elige familia (normal, binomial, Poisson, gamma), enlace (identidad, logit, probit, log, inversa) y los dos
  coeficientes del predictor lineal η = β0 + β1 x. A la izquierda, datos simulados del modelo especificado con la curva de
  medias y la banda de ±2 desviaciones típicas que implica V(μ). A la derecha, la curva μ = g⁻¹(η) con el mismo eje vertical,
  la franja de medias que admite la familia y el tramo de η que usan los datos. Con Poisson y enlace identidad aparece una
  zona de medias negativas: la familia no puede generar datos allí.
*/

const DEFAULTS: Record<FamKey, { link: LinkKey; b0: number; b1: number }> = {
  normal: { link: 'identity', b0: 1, b1: 0.8 },
  binomial: { link: 'logit', b0: 0.3, b1: 1.2 },
  poisson: { link: 'log', b0: 1.2, b1: 0.55 },
  gamma: { link: 'inverse', b0: 0.45, b1: -0.1 },
};
const YR: Record<FamKey, [number, number]> = {
  normal: [-4.5, 6.5],
  binomial: [-0.3, 1.3],
  poisson: [-4, 22],
  gamma: [-3, 13],
};
const ETA_R: [number, number] = [-5, 5];
const XR: [number, number] = [-3, 3];
const N = 48;
const NG = 241;
const C_DATA = 'var(--viz-1)';
const C_MEAN = 'var(--viz-2)';
const C_BAD = 'var(--viz-8)';
const C_OK = 'var(--viz-3)';

/** Uniformes fijas: los datos cambian de forma continua al mover los controles. */
const U = (() => {
  const g = rng(20);
  return Array.from({ length: N }, () => 0.002 + 0.996 * g.uniform());
})();
const XS = Array.from({ length: N }, (_, i) => XR[0] + ((XR[1] - XR[0]) * (i + 0.5)) / N);

function simulate(fam: FamKey, mu: number, u: number): number {
  const F = FAMILIES[fam];
  if (fam === 'normal') return mu + Math.sqrt(F.phi) * PhiInv(u);
  if (fam === 'binomial') return binomQuantile(BIN_M, mu, u) / BIN_M;
  if (fam === 'poisson') return poissonQuantile(mu, u);
  // gamma de forma ν = 1/φ: aproximación de Wilson y Hilferty al cuantil
  const nu = 1 / F.phi;
  const c = 1 / (9 * nu);
  const t = 1 - c + PhiInv(u) * Math.sqrt(c);
  return mu * Math.max(t, 0.05) ** 3;
}

export default function LinkFamilyExplorer({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const familyNames: Record<FamKey, string> = { normal: 'normal', binomial: 'binomial', poisson: 'Poisson', gamma: 'gamma' };
  const linkNames: Record<LinkKey, string> = { identity: 'identity', logit: 'logit', probit: 'probit', log: 'log', inverse: 'inverse' };
  const narrow = useNarrow();
  const [fam, setFam] = useState<FamKey>('poisson');
  const [link, setLink] = useState<LinkKey>('log');
  const [b0, setB0] = useState(DEFAULTS.poisson.b0);
  const [b1, setB1] = useState(DEFAULTS.poisson.b1);
  const [refA, wA] = useWidth<HTMLDivElement>(520, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 220);

  const F = FAMILIES[fam];
  const L = LINKS[link];
  const [ylo, yhi] = YR[fam];

  const d = useMemo(() => {
    const xs = new Float64Array(NG);
    const mu = new Float64Array(NG);
    const muOk = new Float64Array(NG);
    const muBad = new Float64Array(NG);
    const lo = new Float64Array(NG);
    const hi = new Float64Array(NG);
    const bad: boolean[] = [];
    let nBad = 0;
    for (let i = 0; i < NG; i++) {
      const x = XR[0] + ((XR[1] - XR[0]) * i) / (NG - 1);
      const m = L.inv(b0 + b1 * x);
      xs[i] = x;
      mu[i] = m;
      const ok = F.valid(m);
      bad.push(!ok);
      if (!ok) nBad++;
      muOk[i] = ok ? m : NaN;
      muBad[i] = ok || !Number.isFinite(m) ? NaN : m;
      if (ok) {
        const sd = Math.sqrt(F.phi * F.V(m));
        let l = m - 2 * sd;
        let u = m + 2 * sd;
        if (fam === 'binomial') {
          l = Math.max(0, l);
          u = Math.min(1, u);
        } else if (fam !== 'normal') l = Math.max(0, l);
        lo[i] = l;
        hi[i] = u;
      } else {
        lo[i] = NaN;
        hi[i] = NaN;
      }
    }
    // une los puntos inválidos en el dibujo de la curva roja (incluye el vecino válido para no dejar huecos)
    for (let i = 0; i < NG; i++) {
      if (bad[i] && Number.isFinite(mu[i])) {
        if (i > 0 && !bad[i - 1]) muBad[i - 1] = mu[i - 1];
        if (i < NG - 1 && !bad[i + 1]) muBad[i + 1] = mu[i + 1];
      }
    }
    // tramos de x con media imposible
    const spans: [number, number][] = [];
    let s0 = -1;
    for (let i = 0; i <= NG; i++) {
      const b = i < NG && bad[i];
      if (b && s0 < 0) s0 = i;
      if (!b && s0 >= 0) {
        spans.push([xs[s0], xs[Math.min(NG - 1, i - 1)]]);
        s0 = -1;
      }
    }
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < N; i++) {
      const m = L.inv(b0 + b1 * XS[i]);
      if (F.valid(m)) pts.push({ x: XS[i], y: simulate(fam, m, U[i]) });
    }
    // curva de enlace inverso
    const es = new Float64Array(NG);
    const ms = new Float64Array(NG);
    for (let i = 0; i < NG; i++) {
      es[i] = ETA_R[0] + ((ETA_R[1] - ETA_R[0]) * i) / (NG - 1);
      const m = L.inv(es[i]);
      ms[i] = Number.isFinite(m) && Math.abs(m) < 1e4 && !(link === 'inverse' && Math.abs(es[i]) < 0.02) ? m : NaN;
    }
    const e1 = b0 + b1 * XR[0];
    const e2 = b0 + b1 * XR[1];
    return { xs, muOk, muBad, lo, hi, spans, pts, fracBad: nBad / NG, es, ms, etaLo: Math.min(e1, e2), etaHi: Math.max(e1, e2) };
  }, [fam, link, b0, b1, F, L]);

  const hP = narrow ? 270 : 330;
  const mA = { l: 36, r: 10, t: 12, b: 36 };
  const sxA = scaleOf(XR[0], XR[1], mA.l, wA - mA.r);
  const syA = scaleOf(ylo, yhi, hP - mA.b, mA.t);
  const yTicks = linearTicks(ylo, yhi, 6);
  const mB = { l: 36, r: 10, t: 12, b: 36 };
  const sxB = scaleOf(ETA_R[0], ETA_R[1], mB.l, wB - mB.r);
  const syB = scaleOf(ylo, yhi, hP - mB.b, mB.t);

  // franja de medias válidas en el panel del enlace
  const validLo = fam === 'normal' ? ylo : 0;
  const validHi = fam === 'binomial' ? 1 : yhi;

  // tramo de la curva de enlace que usan los datos
  const segE: number[] = [];
  const segM: number[] = [];
  for (let i = 0; i <= 60; i++) {
    const e = d.etaLo + ((d.etaHi - d.etaLo) * i) / 60;
    const m = L.inv(e);
    segE.push(e);
    segM.push(Number.isFinite(m) && Math.abs(m) < 1e4 && !(link === 'inverse' && Math.abs(e) < 0.02) ? m : NaN);
  }

  const isCanon = F.canonical === link;
  const bad = d.fracBad > 0;
  const pctBad = Math.max(1, Math.round(100 * d.fracBad));
  const message = bad
    ? fam === 'poisson' || fam === 'gamma'
      ? `Con enlace ${L.label}, $\\eta = \\beta_0 + \\beta_1 x$ toma valores que dan $\\mu \\le 0$ (o infinita) en el ${pctBad} % del rango: la familia ${F.label} no admite esas medias y no hay datos que simular. El ajuste por máxima verosimilitud tiene que esquivar esa zona o falla.`
      : fam === 'binomial'
        ? `Con enlace ${L.label}, en el ${pctBad} % del rango la media sale de $(0, 1)$: no es una probabilidad. ${link === 'identity' ? 'Es el modelo lineal de probabilidad, que solo funciona lejos de los extremos.' : link === 'log' ? 'Es el modelo log-binomial: da razones de riesgos directas, pero solo es válido mientras $\\eta < 0$.' : 'Este enlace no lleva $\\R$ a $(0, 1)$.'}`
        : `Con enlace ${L.label}, $\\eta$ pasa por 0 y la media $1/\\eta$ se hace infinita: el modelo no está definido en esa zona.`
    : isCanon
      ? `Enlace canónico: el predictor lineal es el parámetro natural, $\\theta = \\eta$ (para la gamma, salvo el signo). Las ecuaciones de verosimilitud serán $\\mat{X}\\T(\\vb{y} - \\vb{\\mu}) = \\vb{0}$.`
      : `Enlace válido para estos coeficientes, pero no canónico: el canónico de la ${F.label} es $g(\\mu) = ${F.canonicalTex}$. Funciona igual de bien, pero pierde algunas propiedades algebraicas.`;
  const messageEn = bad
    ? fam === 'poisson' || fam === 'gamma'
      ? `With the ${linkNames[link]} link, $\\eta = \\beta_0 + \\beta_1 x$ yields $\\mu \\le 0$ (or infinite) over ${pctBad}% of the range: the ${familyNames[fam]} family does not admit those means, so no data can be simulated. Maximum likelihood fitting must avoid that region or fail.`
      : fam === 'binomial'
        ? `With the ${linkNames[link]} link, the mean falls outside $(0, 1)$ over ${pctBad}% of the range: it is not a probability. ${link === 'identity' ? 'This is the linear probability model, which only works away from the extremes.' : link === 'log' ? 'This is the log-binomial model: it gives direct risk ratios but is valid only while $\\eta < 0$.' : 'This link does not map $\\R$ into $(0, 1)$.'}`
        : `With the ${linkNames[link]} link, $\\eta$ passes through 0 and the mean $1/\\eta$ becomes infinite: the model is undefined in that region.`
    : isCanon
      ? `Canonical link: the linear predictor is the natural parameter, $\\theta = \\eta$ (apart from the sign for gamma). The likelihood equations are $\\mat{X}\\T(\\vb{y} - \\vb{\\mu}) = \\vb{0}$.`
      : `This link is valid for these coefficients but is not canonical: the canonical link for the ${familyNames[fam]} family is $g(\\mu) = ${F.canonicalTex}$. It works equally well but loses some algebraic properties.`;

  const reset = (k: FamKey = 'poisson') => {
    setFam(k);
    setLink(DEFAULTS[k].link);
    setB0(DEFAULTS[k].b0);
    setB1(DEFAULTS[k].b1);
  };

  const spanRects = d.spans.map(([a, b], i) => (
    <rect key={i} x={sxA(a)} y={mA.t} width={Math.max(2, sxA(b) - sxA(a))} height={hP - mA.b - mA.t} fill={C_BAD} fillOpacity={0.09} />
  ));

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => reset()}
      hint={en ? 'Start with Poisson and the log link; then switch to identity and lower $\\beta_0$. Also observe how the band width changes with the mean in each family.' : 'Empieza con Poisson y enlace log; después cambia a identidad y baja $\\beta_0$. Mira también cómo cambia la anchura de la banda con la media en cada familia.'}
      controls={
        <>
          <Segmented label={en ? 'Family' : 'Familia'} value={fam} options={(Object.keys(FAMILIES) as FamKey[]).map((k) => ({ value: k, label: en ? familyNames[k] : FAMILIES[k].label }))} onChange={(k) => reset(k)} />
          <Segmented label={en ? 'Link $g$' : 'Enlace $g$'} value={link} options={(Object.keys(LINKS) as LinkKey[]).map((k) => ({ value: k, label: (en ? linkNames[k] : LINKS[k].label) + (FAMILIES[fam].canonical === k ? (en ? ' (canonical)' : ' (canónico)') : '') }))} onChange={(k) => setLink(k)} />
          <Slider label={en ? 'Intercept $\\beta_0$' : 'Intercepto $\\beta_0$'} value={b0} min={-2} max={3} step={0.05} onChange={setB0} format={(v) => f2(v, 2)} />
          <Slider label={en ? 'Slope $\\beta_1$' : 'Pendiente $\\beta_1$'} value={b1} min={-1.5} max={1.5} step={0.05} onChange={setB1} format={(v) => f2(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Link and its inverse' : 'Enlace y su inversa'} tex value={`g(\\mu) = ${L.gTex},\\quad \\mu = ${L.invTex}`} />
          <Readout label={en ? 'Variance function and mean support' : 'Función de varianza y soporte de la media'} tex value={`V(\\mu) = ${F.VTex},\\quad ${F.rangeTex}`} />
          <Readout label={en ? 'Range of $\\eta$ for $x \\in [-3, 3]$' : 'Rango de $\\eta$ en $x \\in [-3, 3]$'} value={`[${f2(d.etaLo, 2)}, ${f2(d.etaHi, 2)}]`} />
          <Readout label={en ? 'Impossible means' : 'Medias imposibles'} value={en ? `${Math.round(100 * d.fracBad)}% of the x range` : `${Math.round(100 * d.fracBad)} % del rango de x`} color={bad ? C_BAD : undefined} emphasis={bad} />
          <Callout tone={bad ? 'warn' : isCanon ? 'good' : 'info'}>
            <RichText text={en ? messageEn : message} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.65fr) minmax(0, 1fr)', gap: '0.6rem 1.1rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Simulated ${familyNames[fam]} data${fam === 'binomial' ? ` (proportion of successes in $m = ${BIN_M}$ trials)` : ''}, mean $\\mu(x)$ and band $\\mu \\pm 2\\sqrt{\\phi V(\\mu)}$` : `Datos simulados de la ${F.label}${fam === 'binomial' ? ` (proporción de éxitos en $m = ${BIN_M}$ ensayos)` : ''}, media $\\mu(x)$ y banda $\\mu \\pm 2\\sqrt{\\phi V(\\mu)}$`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hP} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(XR[0], XR[1], 6)} yTicks={yTicks} xLabel={en ? 'covariate x' : 'covariable x'} ariaLabel={en ? 'Simulated data with the mean curve and two-standard-deviation band' : 'Datos simulados con la curva de medias y la banda de dos desviaciones típicas'}>
              {spanRects}
              <path d={bandPaths(d.xs, d.lo, d.hi, sxA, syA)} fill={C_MEAN} fillOpacity={0.13} stroke="none" />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(0)} y2={syA(0)} stroke="var(--viz-axis)" strokeWidth={1} />
              {fam === 'binomial' && <line x1={mA.l} x2={wA - mA.r} y1={syA(1)} y2={syA(1)} stroke="var(--viz-axis)" strokeWidth={1} strokeDasharray="3 3" />}
              {d.pts.map((p, i) => (
                <circle key={i} cx={sxA(p.x)} cy={syA(p.y)} r={narrow ? 2.6 : 3.1} fill={C_DATA} fillOpacity={0.75} />
              ))}
              <path d={linePath(d.xs, d.muOk, sxA, syA)} fill="none" stroke={C_MEAN} strokeWidth={2.6} />
              <path d={linePath(d.xs, d.muBad, sxA, syA)} fill="none" stroke={C_BAD} strokeWidth={2.4} strokeDasharray="6 4" />
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Inverse link $\\mu = g^{-1}(\\eta)$ and means admitted by the family' : 'Enlace inverso $\\mu = g^{-1}(\\eta)$ y medias que admite la familia'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hP} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(ETA_R[0], ETA_R[1], 5)} yTicks={yTicks} xLabel={en ? 'linear predictor η' : 'predictor lineal η'} ariaLabel={en ? 'Inverse link curve with the valid mean range' : 'Curva del enlace inverso con la franja de medias válidas'}>
              <rect x={mB.l} y={syB(validHi)} width={wB - mB.r - mB.l} height={Math.max(0, syB(validLo) - syB(validHi))} fill={C_OK} fillOpacity={0.1} />
              <line x1={sxB(0)} x2={sxB(0)} y1={mB.t} y2={hP - mB.b} stroke="var(--viz-axis)" strokeWidth={1} />
              <line x1={mB.l} x2={wB - mB.r} y1={syB(0)} y2={syB(0)} stroke="var(--viz-axis)" strokeWidth={1} />
              <path d={linePath(d.es, d.ms, sxB, syB)} fill="none" stroke="var(--ink-3)" strokeWidth={1.6} />
              <path d={linePath(segE, segM, sxB, syB)} fill="none" stroke={bad ? C_BAD : C_MEAN} strokeWidth={4.5} strokeLinecap="round" strokeOpacity={0.9} />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'valid means' : 'medias válidas', color: C_OK, kind: 'area' },
                { label: en ? 'section used by the data' : 'tramo que usan los datos', color: bad ? C_BAD : C_MEAN, kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'data' : 'datos', color: C_DATA, kind: 'dot' },
            { label: en ? 'mean $\\mu(x)$' : 'media $\\mu(x)$', color: C_MEAN, kind: 'line' },
            { label: en ? '$\\mu \\pm 2$ standard deviations' : '$\\mu \\pm 2$ desv. típicas', color: C_MEAN, kind: 'area' },
            { label: en ? 'impossible mean' : 'media imposible', color: C_BAD, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}

