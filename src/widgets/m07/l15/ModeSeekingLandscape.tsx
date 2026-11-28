import { useCallback, useMemo, useState } from 'react';
import { Widget, Plot, Contours, Curve, PointMark, Draggable, Label, Slider, Segmented, Button, Readout, Callout, RichText, Legend, useWidth, useNarrow, type Vec2 } from '@/widgets/kit';
import { num, px, lse2, logNormal, normalPdf, gaussExpect, LOG_SQRT_2PI, ticksBetween, svgText, panelTitle, clamp } from './lib';

/*
  Interactivo 1 de m07-l15: «Ajustar una gaussiana a dos montañas».
  Pregunta: ¿qué gaussiana q elige cada dirección de la KL cuando p es una mezcla de dos campanas, y por qué la KL
  inversa tiene varios mínimos locales?
  Arriba, las densidades: p (mezcla), el ajuste de D(p‖q) (igualar momentos, único) y el punto al que llega el descenso
  sobre D(q‖p) desde un arranque arrastrable. Abajo, el paisaje de la divergencia elegida en el plano (μ, log σ) con
  curvas de nivel, el camino del descenso y todos los mínimos locales encontrados. La KL inversa tiene un mínimo por
  modo (y, con modos muy separados, un tercero ancho y central); la directa, uno solo.
*/

const S = 0.7; // desviación de cada componente de la mezcla
const MU_RANGE: [number, number] = [-4.5, 4.5];
const LS_RANGE: [number, number] = [Math.log(0.2), Math.log(4.5)];
const XMIN = -6;
const XMAX = 6;
const NX = 241;
const xs = Array.from({ length: NX }, (_, i) => XMIN + ((XMAX - XMIN) * i) / (NX - 1));

const C_P = 'var(--viz-1)';
const C_FWD = 'var(--viz-3)';
const C_REV = 'var(--viz-5)';
const C_START = 'var(--viz-2)';

type Mode = 'rev' | 'fwd';

interface Mix {
  a: number;
  w: number;
}
const logP = (x: number, { a, w }: Mix) => lse2(Math.log(w) + logNormal(x, -a, S), Math.log(1 - w) + logNormal(x, a, S));

/** Momentos de la mezcla: media y desviación. */
function moments({ a, w }: Mix) {
  const m = -w * a + (1 - w) * a;
  const v = S * S + a * a - m * m;
  return { m, v, s: Math.sqrt(v) };
}

/** −h(p) = E_p[log p], por cuadratura componente a componente. */
function negEntP(mix: Mix) {
  const f = (x: number) => logP(x, mix);
  return mix.w * gaussExpect(f, -mix.a, S) + (1 - mix.w) * gaussExpect(f, mix.a, S);
}

/** D(q‖p) con q = N(μ, e^{2ℓ}). */
function revKL(mu: number, ls: number, mix: Mix) {
  const s = Math.exp(ls);
  return -(0.5 + LOG_SQRT_2PI + ls) - gaussExpect((x) => logP(x, mix), mu, s);
}

/** D(p‖q) con q = N(μ, e^{2ℓ}): −h(p) − E_p[log q], esta última en forma cerrada. */
function fwdKL(mu: number, ls: number, mix: Mix, nep: number) {
  const { m, v } = moments(mix);
  const s2 = Math.exp(2 * ls);
  return nep + ls + LOG_SQRT_2PI + (v + (m - mu) ** 2) / (2 * s2);
}

/** Descenso por gradiente con búsqueda de paso (camino visible) y pulido final de Newton. */
function descend(f: (mu: number, ls: number) => number, start: Vec2, record = true) {
  let p: Vec2 = [start[0], start[1]];
  let fp = f(p[0], p[1]);
  const path: Vec2[] = [p];
  const h = 1e-4;
  const clampP = (q: Vec2): Vec2 => [clamp(q[0], -6, 6), clamp(q[1], Math.log(0.05), Math.log(8))];
  let step = 0.3;
  for (let it = 0; it < 400; it++) {
    const g: Vec2 = [(f(p[0] + h, p[1]) - f(p[0] - h, p[1])) / (2 * h), (f(p[0], p[1] + h) - f(p[0], p[1] - h)) / (2 * h)];
    const gn = Math.hypot(g[0], g[1]);
    if (gn < 1e-6) break;
    // paso de longitud acotada en la dirección de −g, con búsqueda hacia atrás (Armijo)
    let t = step;
    let q: Vec2 = p;
    let fq = fp;
    for (let k = 0; k < 30; k++) {
      const len = Math.min(t * gn, 0.25);
      q = clampP([p[0] - (len * g[0]) / gn, p[1] - (len * g[1]) / gn]);
      fq = f(q[0], q[1]);
      if (fq <= fp - 1e-4 * len * gn) break;
      t *= 0.5;
    }
    if (!(fq < fp)) break;
    step = Math.min(t * 2, 2);
    p = q;
    fp = fq;
    if (record) path.push(p);
  }
  // Newton para afinar (el mínimo central es muy plano y el gradiente avanza despacio)
  for (let it = 0; it < 30; it++) {
    const f0 = fp;
    const fxp = f(p[0] + h, p[1]);
    const fxm = f(p[0] - h, p[1]);
    const fyp = f(p[0], p[1] + h);
    const fym = f(p[0], p[1] - h);
    const fpp = f(p[0] + h, p[1] + h);
    const fpm = f(p[0] + h, p[1] - h);
    const fmp = f(p[0] - h, p[1] + h);
    const fmm = f(p[0] - h, p[1] - h);
    const g: Vec2 = [(fxp - fxm) / (2 * h), (fyp - fym) / (2 * h)];
    const hxx = (fxp - 2 * f0 + fxm) / (h * h);
    const hyy = (fyp - 2 * f0 + fym) / (h * h);
    const hxy = (fpp - fpm - fmp + fmm) / (4 * h * h);
    const det = hxx * hyy - hxy * hxy;
    if (!(hxx > 0 && det > 0)) break;
    let d: Vec2 = [-(hyy * g[0] - hxy * g[1]) / det, -(-hxy * g[0] + hxx * g[1]) / det];
    const dl = Math.hypot(d[0], d[1]);
    if (dl > 0.25) d = [(d[0] * 0.25) / dl, (d[1] * 0.25) / dl];
    const q = clampP([p[0] + d[0], p[1] + d[1]]);
    const fq = f(q[0], q[1]);
    if (!(fq <= fp)) break;
    p = q;
    fp = fq;
    if (record) path.push(p);
    if (Math.hypot(d[0], d[1]) < 1e-7) break;
  }
  return { end: p, value: fp, path };
}

const STARTS: Vec2[] = [
  [-3.5, Math.log(0.4)],
  [0.4, Math.log(2.6)],
  [3.5, Math.log(0.4)],
  [-0.8, Math.log(0.3)],
  [1.2, Math.log(0.35)],
];

export default function ModeSeekingLandscape({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState(2);
  const [w, setW] = useState(0.6);
  const [mode, setMode] = useState<Mode>('rev');
  const [start, setStart] = useState<Vec2>(STARTS[2]);
  const [k, setK] = useState(2);
  const [wrapRef, width] = useWidth<HTMLDivElement>(560, 260);
  const narrow = useNarrow();

  const mix = useMemo(() => ({ a, w }), [a, w]);
  const mom = useMemo(() => moments(mix), [mix]);
  const nep = useMemo(() => negEntP(mix), [mix]);
  const R = useCallback((mu: number, ls: number) => revKL(mu, ls, mix), [mix]);
  const F = useCallback((mu: number, ls: number) => fwdKL(mu, ls, mix, nep), [mix, nep]);
  const obj = mode === 'rev' ? R : F;

  // todos los mínimos locales de la KL inversa: descensos desde una rejilla de arranques
  const revMinima = useMemo(() => {
    const found: { mu: number; ls: number; v: number }[] = [];
    for (const m0 of [-3.5, -2, -1, -0.3, 0.3, 1, 2, 3.5])
      for (const l0 of [Math.log(0.35), Math.log(1.2), Math.log(2.6)]) {
        const r = descend(R, [m0, l0], false);
        if (!found.some((f) => Math.abs(f.mu - r.end[0]) < 0.08 && Math.abs(f.ls - r.end[1]) < 0.08)) found.push({ mu: r.end[0], ls: r.end[1], v: r.value });
      }
    return found.sort((p, q) => p.v - q.v);
  }, [R]);

  const run = useMemo(() => descend(obj, start), [obj, start]);
  const fwdMin = { mu: mom.m, ls: Math.log(mom.s) };
  const endMu = run.end[0];
  const endS = Math.exp(run.end[1]);

  // densidades
  const pDens = useMemo(() => xs.map((x) => Math.exp(logP(x, mix))), [mix]);
  const fwdDens = useMemo(() => xs.map((x) => normalPdf(x, mom.m, mom.s)), [mom]);
  const endDens = useMemo(() => xs.map((x) => normalPdf(x, endMu, endS)), [endMu, endS]);

  // paisaje: niveles relativos al mínimo global de la divergencia elegida
  const fmin = mode === 'rev' ? revMinima[0].v : F(fwdMin.mu, fwdMin.ls);
  const levels = useMemo(() => {
    const base = [0.02, 0.06, 0.12, 0.2, 0.32, 0.5, 0.75, 1.1, 1.6, 2.4, 3.6, 5.5, 8.5];
    // el primer nivel, por debajo del mínimo, pinta el fondo con el tono más oscuro (los valles)
    return [fmin - 1, ...base.map((d) => fmin + d)];
  }, [fmin]);
  const fill = useCallback((_lv: number, i: number) => `var(--seq-${i === 0 ? 700 : 600 - 100 * Math.floor(((i - 1) * 6) / 13)})`, []);

  const H1 = narrow ? 170 : 200;
  const H2 = narrow ? 260 : 300;
  const m1 = { l: 30, r: 10, t: 8, b: 22 };
  const ymax = Math.max(...pDens, ...endDens, ...fwdDens) * 1.08;
  const X = (x: number) => m1.l + ((x - XMIN) / (XMAX - XMIN)) * (width - m1.l - m1.r);
  const Y = (d: number) => m1.t + (1 - d / ymax) * (H1 - m1.t - m1.b);
  const line = (arr: number[]) => arr.map((v, i) => `${i === 0 ? 'M' : 'L'}${px(X(xs[i]))},${px(Y(v))}`).join('');
  const area = `${line(pDens)}L${px(X(XMAX))},${px(Y(0))}L${px(X(XMIN))},${px(Y(0))}Z`;

  const isGlobal = mode === 'rev' && Math.abs(run.value - revMinima[0].v) < 1e-3;
  const nextStart = () => {
    const n = (k + 1) % STARTS.length;
    setK(n);
    setStart(STARTS[n]);
  };

  const note = (() => {
    if (mode === 'fwd')
      return { tone: 'info' as const, text: en ? `$\\KL(p\\,\\|\\,q)$ has a unique minimum, matching moments: $\\mu = ${num(mom.m, 2)}$, $\\sigma = ${num(mom.s, 2)}$. Descent reaches it from any starting point.` : `$\\KL(p\\,\\|\\,q)$ tiene un único mínimo, el de igualar momentos: $\\mu = ${num(mom.m, 2)}$, $\\sigma = ${num(mom.s, 2)}$. Arranques donde arranques, el descenso llega allí.` };
    if (revMinima.length === 1)
      return { tone: 'info' as const, text: (en ? 'With modes this close, reverse KL also has a single minimum: a wide centered bell. Separate the modes to reveal side minima.' : 'Con los modos tan juntos, la KL inversa también tiene un solo mínimo: una campana ancha centrada. Separa los modos para que aparezcan los mínimos laterales.') };
    if (isGlobal) return { tone: 'good' as const, text: en ? `This start reaches the global minimum of $\\KL(q\\,\\|\\,p)$: the bell selects the highest-weight mode. Try another start.` : `Este arranque llega al mínimo global de $\\KL(q\\,\\|\\,p)$: la campana se queda con el modo de más peso. Prueba otro arranque.` };
    return { tone: 'warn' as const, text: en ? `Local minimum: $\\KL(q\\,\\|\\,p) = ${num(run.value, 3)}$ versus ${num(revMinima[0].v, 3)} for the global minimum. Descent cannot leave this basin: reverse KL is not convex in $(\\mu, \\sigma)$.` : `Mínimo local: $\\KL(q\\,\\|\\,p) = ${num(run.value, 3)}$ frente a ${num(revMinima[0].v, 3)} del global. El descenso no sale de esta cuenca: la KL inversa no es convexa en $(\\mu, \\sigma)$.` };
  })();

  const reset = () => {
    setA(2);
    setW(0.6);
    setMode('rev');
    setStart(STARTS[2]);
    setK(2);
  };

  const sTicks = [0.25, 0.5, 1, 2, 4];

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag the starting point (orange) across the landscape or press “Another start”. Separate the modes and change their weights." : "Arrastra el arranque (naranja) por el paisaje o pulsa «Otro arranque». Separa los modos y cambia sus pesos."}
      controls={
        <>
          <Slider label={en ? "Separation: modes at $\\pm a$" : "Separación: modos en $\\pm a$"} value={a} min={0.5} max={3.5} step={0.05} onChange={setA} color={C_P} format={(v) => num(v, 2)} />
          <Slider label={en ? "Left mode weight" : "Peso del modo izquierdo"} value={w} min={0.1} max={0.9} step={0.05} onChange={setW} color={C_P} format={(v) => num(v, 2)} />
          <Segmented
            label={en ? "Landscape" : "Paisaje"}
            value={mode}
            options={[
              { value: 'rev', label: (en ? 'Reverse KL' : 'KL inversa') },
              { value: 'fwd', label: (en ? 'Forward KL' : 'KL directa') },
            ]}
            onChange={setMode}
          />
          <Button variant="primary" onClick={nextStart}>
            {en ? "Another start" : "Otro arranque"}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Start $(\\mu, \\sigma)$" : "Arranque $(\\mu, \\sigma)$"} value={`(${num(start[0], 2)}, ${num(Math.exp(start[1]), 2)})`} color={C_START} />
          <Readout label={en ? "Arrives at $(\\mu, \\sigma)$" : "Llega a $(\\mu, \\sigma)$"} value={`(${num(endMu, 2)}, ${num(endS, 2)})`} color={C_REV} emphasis />
          <Readout label={en ? "There: $\\KL(q\\,\\|\\,p)$ / $\\KL(p\\,\\|\\,q)$" : "Allí: $\\KL(q\\,\\|\\,p)$ / $\\KL(p\\,\\|\\,q)$"} value={`${num(R(endMu, run.end[1]), 3)} / ${num(F(endMu, run.end[1]), 3)}`} />
          <Readout label={en ? "Minima of $\\KL(q\\,\\|\\,p)$" : "Mínimos de $\\KL(q\\,\\|\\,p)$"} value={revMinima.map((m) => num(m.v, 3)).join(', ')} />
          <Readout label={en ? "Forward fit $(\\mu, \\sigma)$" : "Ajuste directo $(\\mu, \\sigma)$"} value={`(${num(mom.m, 2)}, ${num(mom.s, 2)})`} color={C_FWD} />
          <Readout label={en ? "There: $\\KL(q\\,\\|\\,p)$ / $\\KL(p\\,\\|\\,q)$" : "Allí: $\\KL(q\\,\\|\\,p)$ / $\\KL(p\\,\\|\\,q)$"} value={`${num(R(fwdMin.mu, fwdMin.ls), 3)} / ${num(F(fwdMin.mu, fwdMin.ls), 3)}`} color={C_FWD} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Densities: $p$ (mixture), $\\KL(p\\,\\|\\,q)$ fit, and descent endpoint" : "Densidades: $p$ (mezcla), ajuste de $\\KL(p\\,\\|\\,q)$ y punto de llegada del descenso"} />
        </div>
        <svg width={width} height={H1} role="img" aria-label={en ? "Mixture of two Gaussians and the two Gaussian fits" : "Mezcla de dos gaussianas y los dos ajustes gaussianos"} style={{ display: 'block', maxWidth: '100%' }}>
          <line x1={m1.l} x2={width - m1.r} y1={px(Y(0))} y2={px(Y(0))} stroke="var(--viz-axis)" strokeWidth={1.25} />
          {ticksBetween(XMIN, XMAX, 2).map((t) => (
            <text key={t} x={px(X(t))} y={H1 - 6} textAnchor="middle" style={svgText}>
              {num(t, 0)}
            </text>
          ))}
          <path d={area} fill={C_P} opacity={0.2} />
          <path d={line(pDens)} fill="none" stroke={C_P} strokeWidth={2.25} />
          <path d={line(fwdDens)} fill="none" stroke={C_FWD} strokeWidth={2.25} strokeDasharray="7 4" />
          <path d={line(endDens)} fill="none" stroke={C_REV} strokeWidth={3} strokeLinejoin="round" />
        </svg>
        <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
          <RichText text={mode === 'rev' ? (en ? 'Landscape of $\\KL(q\\,\\|\\,p)$ in the $(\\mu, \\sigma)$ plane, $\\sigma$ on a logarithmic scale' : 'Paisaje de $\\KL(q\\,\\|\\,p)$ en el plano $(\\mu, \\sigma)$, $\\sigma$ en escala logarítmica') : (en ? 'Landscape of $\\KL(p\\,\\|\\,q)$ in the $(\\mu, \\sigma)$ plane, $\\sigma$ on a logarithmic scale' : 'Paisaje de $\\KL(p\\,\\|\\,q)$ en el plano $(\\mu, \\sigma)$, $\\sigma$ en escala logarítmica')} />
        </div>
        <Plot x={MU_RANGE} y={LS_RANGE} equal={false} height={H2} grid={false} axes={false} ticks={false} margin={{ left: 34, bottom: 22, top: 6, right: 8 }} ariaLabel={en ? "Divergence contours as a function of the mean and standard deviation of q" : "Curvas de nivel de la divergencia en función de la media y la desviación de q"}>
          <Contours f={obj} levels={levels} color="var(--viz-surface)" width={0.6} resolution={narrow ? 90 : 130} fillRamp={fill} />
          {ticksBetween(-4, 4, 2).map((t) => (
            <Label key={`x${t}`} at={[t, LS_RANGE[0]]} text={num(t, 0)} offset={[0, 12]} size={11} color="var(--viz-text)" />
          ))}
          {sTicks.map((s) => (
            <Label key={`y${s}`} at={[MU_RANGE[0], Math.log(s)]} text={String(s)} offset={[-17, 0]} size={11} color="var(--viz-text)" />
          ))}
          <Label at={[MU_RANGE[1], LS_RANGE[0]]} tex="\mu" offset={[-8, -12]} size={13} />
          <Label at={[MU_RANGE[0], LS_RANGE[1]]} tex="\sigma" offset={[10, 10]} size={13} />
          {mode === 'rev' &&
            revMinima.map((m, i) => <PointMark key={i} at={[m.mu, m.ls]} r={i === 0 ? 6 : 4.5} color="var(--ink)" hollow={i !== 0} />)}
          <PointMark at={[fwdMin.mu, fwdMin.ls]} r={5.5} color={C_FWD} />
          <Curve points={run.path} color={C_REV} width={2.25} />
          <PointMark at={run.end} r={4} color={C_REV} />
          <Draggable
            value={start}
            onChange={(p) => setStart([clamp(p[0], MU_RANGE[0], MU_RANGE[1]), clamp(p[1], LS_RANGE[0], LS_RANGE[1])])}
            color={C_START}
            r={7}
            name={en ? "descent starting point (mean, log standard deviation)" : "arranque del descenso (media, log desviación)"}
          />
        </Plot>
        <Legend
          items={[
            { label: (en ? '$p$ (two bells)' : '$p$ (dos campanas)'), color: C_P, kind: 'area' },
            { label: (en ? '$\\KL(p\\,\\|\\,q)$ fit' : 'ajuste de $\\KL(p\\,\\|\\,q)$'), color: C_FWD, kind: 'dash' },
            { label: (en ? 'descent and endpoint' : 'descenso y punto de llegada'), color: C_REV, kind: 'line' },
            { label: (en ? 'start' : 'arranque'), color: C_START, kind: 'dot' },
            { label: (en ? '$\\KL(q\\,\\|\\,p)$ minima (filled: global)' : 'mínimos de $\\KL(q\\,\\|\\,p)$ (relleno: global)'), color: 'var(--ink)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
