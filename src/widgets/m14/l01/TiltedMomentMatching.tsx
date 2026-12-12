import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Region,
  Segment,
  Draggable,
  Label,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Legend,
  Callout,
  RichText,
  clamp,
  num,
  useNarrow,
  ROLE,
} from '@/widgets/kit';
import { grid, trapz, logNpdf, npdf, logPhi, Phi, phi, logTpdf } from './lib';

/*
  Interactivo 4 de m14-l01: proyectar una distribución inclinada.
  Pregunta: ¿qué gaussiana q aproxima mejor p ∝ N(x | μ0, σ0²) f(x) cuando f no es gaussiana, y por qué la de momentos
  (mínimo de KL(p‖q)) no coincide con la de Laplace (ajuste en el modo)?
  Factores: probit f(x) = Φ((x − c)/s); escalón f(x) = 1[x > c]; t de Student: verosimilitud de una observación c con ruido t_ν de escala s,
  f(x) = t_ν((c − x)/s)/s. Para probit y escalón la media y la varianza de p son las fórmulas cerradas de la lección; para la t, cuadratura.
  Las KL se calculan por cuadratura en una rejilla de paso 0.01 sobre [−12, 12]. El lector puede además ajustar a mano una q y ver
  que KL(p‖q) es mínima exactamente en la gaussiana de momentos.
*/

type Kind = 'probit' | 'step' | 'student';
const DEFAULTS: Record<Kind, { c: number; s: number; nu: number }> = {
  probit: { c: 1, s: 0.5, nu: 2 },
  step: { c: 0.5, s: 0.5, nu: 2 },
  student: { c: 3.5, s: 0.3, nu: 2 },
};
const XS = grid(-12, 12, 2401);
const DX = 0.01;

export default function TiltedMomentMatching({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [kind, setKind] = useState<Kind>('probit');
  const [mu0, setMu0] = useState(0);
  const [sd0, setSd0] = useState(1);
  const [c, setC] = useState(DEFAULTS.probit.c);
  const [s, setS] = useState(DEFAULTS.probit.s);
  const [nu, setNu] = useState(DEFAULTS.probit.nu);
  const [hand, setHand] = useState(false);
  const [dm, setDm] = useState(0.6);
  const [ds, setDs] = useState(0);
  const narrow = useNarrow();

  const v0 = sd0 * sd0;
  const logF = (x: number) => (kind === 'probit' ? logPhi((x - c) / s) : kind === 'step' ? (x > c ? 0 : -Infinity) : logTpdf(c, x, s, nu));
  const f = (x: number) => Math.exp(logF(x));

  const R = useMemo(() => {
    const lp = XS.map((x) => logNpdf(x, mu0, v0) + logF(x));
    const mx = Math.max(...lp);
    const pt = lp.map((l) => Math.exp(l - mx));
    const Zs = trapz(pt, DX);
    const p = pt.map((q) => q / Zs);
    const logZ = Math.log(Zs) + mx;
    const gm = trapz(p.map((q, i) => q * XS[i]), DX);
    const gv = trapz(p.map((q, i) => q * (XS[i] - gm) ** 2), DX);
    // forma cerrada
    let mean = gm;
    let vari = gv;
    let closed = false;
    if (kind === 'probit') {
      const den = Math.sqrt(s * s + v0);
      const z = (mu0 - c) / den;
      const r = Math.exp(Math.log(phi(z) + 1e-300) - logPhi(z));
      mean = mu0 + (v0 * r) / den;
      vari = v0 - ((v0 * v0) / (s * s + v0)) * r * (z + r);
      closed = true;
    } else if (kind === 'step') {
      const a = (c - mu0) / sd0;
      const lam = Math.exp(Math.log(phi(a) + 1e-300) - Math.log(Phi(-a) + 1e-300));
      mean = mu0 + sd0 * lam;
      vari = v0 * (1 + a * lam - lam * lam);
      closed = true;
    }
    // Laplace
    let lap: { m: number; v: number } | null = null;
    let modeX = NaN;
    if (kind === 'step') {
      if (mu0 > c) {
        lap = { m: mu0, v: v0 };
        modeX = mu0;
      } else modeX = c;
    } else {
      let bi = 0;
      for (let i = 1; i < lp.length; i++) if (lp[i] > lp[bi]) bi = i;
      let lo = XS[Math.max(bi - 1, 0)];
      let hi = XS[Math.min(bi + 1, XS.length - 1)];
      const g = (x: number) => logNpdf(x, mu0, v0) + logF(x);
      const gr = (Math.sqrt(5) - 1) / 2;
      for (let k = 0; k < 40; k++) {
        const x1 = hi - gr * (hi - lo);
        const x2 = lo + gr * (hi - lo);
        if (g(x1) > g(x2)) hi = x2;
        else lo = x1;
      }
      modeX = (lo + hi) / 2;
      const h = 1e-3;
      const H = (g(modeX + h) - 2 * g(modeX) + g(modeX - h)) / (h * h);
      if (H < -1e-9) lap = { m: modeX, v: -1 / H };
    }
    return { p, logZ, mean, vari, closed, lap, modeX, gm, gv };
  }, [kind, mu0, sd0, c, s, nu]); // eslint-disable-line react-hooks/exhaustive-deps

  const klFwd = (qm: number, qv: number) => {
    // KL(p ‖ q) = ∫ p (log p − log q)
    const y = R.p.map((pp, i) => (pp > 1e-300 ? pp * (Math.log(pp) - logNpdf(XS[i], qm, qv)) : 0));
    return trapz(y, DX);
  };
  const klRev = (qm: number, qv: number) => {
    // KL(q ‖ p) = ∫ q (log q − log p); ∞ si q pone masa donde p = 0
    let inf = false;
    const y = XS.map((x, i) => {
      const q = npdf(x, qm, qv);
      if (q < 1e-14) return 0;
      const pp = R.p[i];
      if (pp < 1e-300) {
        inf = true;
        return 0;
      }
      return q * (Math.log(q) - Math.log(pp));
    });
    return inf ? Infinity : trapz(y, DX);
  };

  const sdp = Math.sqrt(R.vari);
  const hm = R.mean + dm * sdp;
  const hv = R.vari * Math.exp(2 * ds);
  const klMM = klFwd(R.mean, R.vari);
  const klLap = R.lap ? klFwd(R.lap.m, R.lap.v) : NaN;

  const pExact = (x: number) => R.p[Math.round((x + 12) / DX)] ?? 0;
  const peakP = Math.max(...R.p);
  const peakMM = 1 / Math.sqrt(2 * Math.PI * R.vari);
  const ymax = Math.max(peakP, peakMM) * 1.2;
  // el factor se dibuja reescalado a una altura visible
  let fmax = 0;
  for (let i = 0; i < XS.length; i += 4) fmax = Math.max(fmax, f(XS[i]));
  const fScaled = (x: number) => (f(x) / (fmax || 1)) * ymax * 0.8;

  const setKindAndDefaults = (k: Kind) => {
    setKind(k);
    setC(DEFAULTS[k].c);
    setS(DEFAULTS[k].s);
    setNu(DEFAULTS[k].nu);
  };

  const status = (() => {
    if (kind === 'step' && !R.lap) return en ? 'With a step and $\\mu_0 \\le c$, the supremum of $p$ is approached as $x$ tends to $c$ from the right, but $x = c$ is excluded. There is no attained mode with a neighborhood for a Taylor expansion, so the Laplace approximation is undefined.' : 'Con el escalón y $\\mu_0 \\le c$, el supremo de $p$ se alcanza en el límite al acercarse a $c$ por la derecha, pero $x = c$ queda excluido. No hay un modo alcanzado con entorno para desarrollar por Taylor, y la aproximación de Laplace no está definida.';
    if (kind === 'step' && R.lap) return en ? 'With a step and $\\mu_0 > c$, the mode is the prior mode and Laplace returns the prior exactly: it ignores truncation. Its $\\mathrm{KL}(p \\,\\|\\, q)$ is $-\\log Z$.' : 'Con el escalón y $\\mu_0 > c$, el modo es el del prior y Laplace devuelve exactamente el prior: ignora el truncamiento. Su $\\mathrm{KL}(p \\,\\|\\, q)$ es $-\\log Z$.';
    if (kind === 'student' && R.lap) return en ? 'With t, $p$ can have two modes when prior and observation conflict. Laplace keeps one; the moment-matched Gaussian covers both.' : 'Con la t, $p$ puede tener dos modos (el prior y la observación se contradicen). Laplace se queda con uno; la gaussiana de momentos cubre los dos.';
    return null;
  })();

  return (
    <Widget locale={localeOverride}
      onReset={() => {
        setKind('probit');
        setMu0(0);
        setSd0(1);
        setC(DEFAULTS.probit.c);
        setS(DEFAULTS.probit.s);
        setNu(DEFAULTS.probit.nu);
        setHand(false);
        setDm(0.6);
        setDs(0);
      }}
      hint={en ? "Change factor, drag the orange point (or slider) and sharpen the factor. Enable manual q and find the minimum of $\\mathrm{KL}(p\\,\\|\\,q)$: it is at the moment-matched Gaussian." : "Cambia de factor, arrastra el punto naranja (o el deslizador) y afila el factor. Activa «q a mano» y busca el mínimo de $\\mathrm{KL}(p\\,\\|\\,q)$: está en la gaussiana de momentos."}
      controls={
        <>
          <Segmented<Kind>
            label={en ? "Likelihood factor" : "Factor de verosimilitud"}
            value={kind}
            options={[
              { value: 'probit', label: 'Probit' },
              { value: 'step', label: (en ? "Step" : "Escalón") },
              { value: 'student', label: (en ? "Student t" : "t de Student") },
            ]}
            onChange={setKindAndDefaults}
          />
          <Slider label={en ? "Prior mean $\\mu_0$" : "Media del prior $\\mu_0$"} value={mu0} min={-2} max={2} step={0.05} onChange={setMu0} />
          <Slider label={en ? "Prior standard deviation $\\sigma_0$" : "Desviación del prior $\\sigma_0$"} value={sd0} min={0.5} max={2} step={0.05} onChange={setSd0} />
          <Slider label={kind === 'student' ? (en ? 'Observation $c$' : 'Observación $c$') : (en ? 'Factor position $c$' : 'Posición del factor $c$')} value={c} min={-3} max={3.5} step={0.05} onChange={setC} color="var(--viz-2)" />
          {kind !== 'step' && <Slider label={en ? "Width $s$ (smaller = sharper)" : "Anchura $s$ (más pequeña = más afilado)"} value={s} min={0.05} max={2} step={0.05} onChange={setS} color="var(--viz-2)" />}
          {kind === 'student' && <Slider label={en ? "Degrees of freedom $\\nu$" : "Grados de libertad $\\nu$"} value={nu} min={1} max={10} step={1} onChange={setNu} color="var(--viz-2)" />}
          <Toggle label={en ? "Fit a Gaussian $q$ by hand" : "Ajustar una gaussiana $q$ a mano"} checked={hand} onChange={setHand} color="var(--viz-3)" />
          {hand && (
            <>
              <Slider label={en ? "Shift mean (in standard deviations of $p$)" : "Desplazar la media (en desviaciones de $p$)"} value={dm} min={-2} max={2} step={0.02} onChange={setDm} color="var(--viz-3)" />
              <Slider label={en ? "Scale standard deviation (factor)" : "Escalar la desviación (factor)"} value={ds} min={-1} max={1} step={0.02} onChange={setDs} format={(v) => `×${Math.exp(v).toFixed(2)}`} color="var(--viz-3)" />
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Constant $Z = \\int \\Normal(x\\mid\\mu_0,\\sigma_0^2)\\, f(x)\\,\\dd x$" : "Constante $Z = \\int \\Normal(x\\mid\\mu_0,\\sigma_0^2)\\, f(x)\\,\\dd x$"} value={num(Math.exp(R.logZ), 4)} />
          <Readout label={R.closed ? (en ? 'Mean and variance of $p$ (closed form)' : 'Media y varianza de $p$ (forma cerrada)') : (en ? 'Mean and variance of $p$ (quadrature)' : 'Media y varianza de $p$ (cuadratura)')} value={`${num(R.mean, 3)} ${en ? 'and' : 'y'} ${num(R.vari, 3)}`} color="var(--ink-2)" />
          <Readout label={en ? "Moment-matched Gaussian: $\\mathrm{KL}(p\\,\\|\\,q)$" : "Gaussiana de momentos: $\\mathrm{KL}(p\\,\\|\\,q)$"} value={num(klMM, 4)} color={ROLE.u} emphasis />
          <Readout label={en ? "Laplace: mode and variance" : "Laplace: modo y varianza"} value={R.lap ? `${num(R.lap.m, 3)} ${en ? 'and' : 'y'} ${num(R.lap.v, 3)}` : `${en ? 'mode' : 'modo'} ${num(R.modeX, 2)}, ${en ? 'undefined' : 'indefinida'}`} color={ROLE.v} />
          <Readout label="Laplace: $\mathrm{KL}(p\,\|\,q)$" value={R.lap ? num(klLap, 4) : en ? 'does not exist' : 'no existe'} color={ROLE.v} emphasis />
          {hand && <Readout label={en ? "Manual $q$: $\\mathrm{KL}(p\\,\\|\\,q)$" : "$q$ a mano: $\\mathrm{KL}(p\\,\\|\\,q)$"} value={num(klFwd(hm, hv), 4)} color="var(--viz-3)" emphasis />}
          {hand && <Readout label={en ? "Manual $q$: $\\mathrm{KL}(q\\,\\|\\,p)$" : "$q$ a mano: $\\mathrm{KL}(q\\,\\|\\,p)$"} value={num(klRev(hm, hv), 4)} color="var(--viz-3)" />}
          {status && (
            <Callout tone="warn">
              <RichText text={status} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-5, 6]} y={[-ymax * 0.06, ymax]} equal={false} height={narrow ? 300 : 400} grid={false} ticks xStep={1} ariaLabel={en ? "Exact tilted distribution, moment-matched Gaussian, Laplace approximation and likelihood factor" : "Distribución inclinada exacta, gaussiana de momentos, aproximación de Laplace y factor de verosimilitud"}>
        <FunctionGraph f={(x) => npdf(x, mu0, v0)} color="var(--ink-3)" width={1.5} dashed />
        <FunctionGraph f={fScaled} color="var(--viz-2)" width={1.5} opacity={0.9} samples={kind === 'step' ? 1200 : 400} />
        <Region f={pExact} a={-5} b={6} color="var(--ink-2)" opacity={0.18} samples={400} />
        <FunctionGraph f={pExact} color="var(--ink-2)" width={2} samples={400} />
        <FunctionGraph f={(x) => npdf(x, R.mean, R.vari)} color={ROLE.u} width={2.75} />
        {R.lap && <FunctionGraph f={(x) => npdf(x, R.lap!.m, R.lap!.v)} color={ROLE.v} width={2.25} />}
        {hand && <FunctionGraph f={(x) => npdf(x, hm, hv)} color="var(--viz-3)" width={2.25} dashed />}
        {kind === 'step' && <Segment from={[c, 0]} to={[c, ymax * 0.8]} color="var(--viz-2)" width={1.25} dashed />}
        <Draggable value={[c, 0]} color="var(--viz-2)" r={7} name={en ? "Factor position c" : "Posición c del factor"} constrain={(p) => [clamp(Math.round(p[0] * 20) / 20, -3, 3.5), 0]} onChange={(p) => setC(p[0])} />
        <Label at={[c, 0]} text="c" offset={[0, 20]} />
      </Plot>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: 'prior $\\Normal(\\mu_0, \\sigma_0^2)$', color: 'var(--ink-3)', kind: 'dash' },
            { label: (en ? "factor $f(x)$ (rescaled)" : "factor $f(x)$ (reescalado)"), color: 'var(--viz-2)', kind: 'line' },
            { label: (en ? "exact tilted distribution $p$" : "distribución inclinada exacta $p$"), color: 'var(--ink-2)', kind: 'area' },
            { label: (en ? "moment-matched Gaussian" : "gaussiana de momentos"), color: ROLE.u, kind: 'line' },
            { label: 'Laplace', color: ROLE.v, kind: 'line' },
            ...(hand ? [{ label: (en ? "manual $q$" : "$q$ a mano"), color: 'var(--viz-3)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
