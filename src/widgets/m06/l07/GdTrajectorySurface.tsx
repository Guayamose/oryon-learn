import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Contours,
  Curve,
  PointMark,
  LineChart,
  Slider,
  Segmented,
  Select,
  Readout,
  Callout,
  Legend,
  RichText,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { SURFACES, runDescent, fnum, type Rule, type SurfaceKey, type Surface } from './lib';

/*
  Interactivo 1 de m06-l07: trayectorias de descenso sobre superficies.
  Pregunta: ¿qué hace cada regla de paso sobre paisajes distintos, y qué avisa de que algo va mal?
  El lector elige superficie, fija el punto de partida (arrastrando o pulsando en el plano), elige la regla de paso
  (fija, exacta, Armijo, Wolfe fuerte) y su parámetro. La trayectoria se dibuja sobre las curvas de nivel; debajo,
  f(x_k) y ‖∇f(x_k)‖ en escala logarítmica. Aparecen el zigzag (paso grande o búsqueda exacta), la lentitud en los
  valles, la divergencia (η > 2/L local) y la dependencia del mínimo alcanzado respecto del punto de partida.
*/

const RULE_LABEL: Record<Rule, string> = { fixed: 'Fijo', exact: 'Exacta', armijo: 'Armijo', wolfe: 'Wolfe' };
const ITERS0: Record<SurfaceKey, number> = { quad: 40, rosen: 400, himmel: 60, beale: 150 };

/** Autovalores del hessiano por diferencias centradas del gradiente. */
function hessEig(s: Surface, p: Vec2): [number, number] {
  const e = 1e-5 * Math.max(1, Math.hypot(p[0], p[1]));
  const gxp = s.grad(p[0] + e, p[1]);
  const gxm = s.grad(p[0] - e, p[1]);
  const gyp = s.grad(p[0], p[1] + e);
  const gym = s.grad(p[0], p[1] - e);
  const a = (gxp[0] - gxm[0]) / (2 * e);
  const d = (gyp[1] - gym[1]) / (2 * e);
  const b = ((gxp[1] - gxm[1]) / (2 * e) + (gyp[0] - gym[0]) / (2 * e)) / 2;
  const tr = (a + d) / 2;
  const r = Math.sqrt(((a - d) / 2) ** 2 + b * b);
  return [tr - r, tr + r];
}

const nearestMin = (s: Surface, p: Vec2): number => {
  let best = 0;
  let bd = Infinity;
  s.minima.forEach((m, i) => {
    const dd = Math.hypot(m[0] - p[0], m[1] - p[1]);
    if (dd < bd) {
      bd = dd;
      best = i;
    }
  });
  return best;
};

export default function GdTrajectorySurface({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<SurfaceKey>('quad');
  const s = SURFACES[key];
  const [rule, setRule] = useState<Rule>('fixed');
  const [logEta, setLogEta] = useState(Math.log10(SURFACES.quad.eta0));
  const [iters, setIters] = useState(ITERS0.quad);
  const [c1, setC1] = useState(0.1);
  const [c2, setC2] = useState(0.9);
  const [start, setStart] = useState<Vec2>(SURFACES.quad.start);
  const narrow = useNarrow();

  const eta = 10 ** logEta;
  const inWin = (p: Vec2): Vec2 => [Math.max(s.x[0], Math.min(s.x[1], p[0])), Math.max(s.y[0], Math.min(s.y[1], p[1]))];

  const changeSurface = (k: SurfaceKey) => {
    setKey(k);
    setStart(SURFACES[k].start);
    setIters(ITERS0[k]);
    setLogEta(Math.log10(rule === 'fixed' ? SURFACES[k].eta0 : 1));
  };
  const changeRule = (r: Rule) => {
    setRule(r);
    setLogEta(r === 'fixed' ? Math.log10(s.eta0) : 0);
  };
  const reset = () => {
    setKey('quad');
    setRule('fixed');
    setLogEta(Math.log10(SURFACES.quad.eta0));
    setIters(ITERS0.quad);
    setC1(0.1);
    setC2(0.9);
    setStart(SURFACES.quad.start);
  };

  const res = useMemo(
    () => runDescent(s, start, { rule, eta, c1, c2: Math.max(c2, c1 + 0.01), beta: 0.5, maxIter: iters, gtol: 1e-9 }),
    [s, start, rule, eta, c1, c2, iters],
  );

  const last = res.path[res.path.length - 1];
  const fLast = res.f[res.f.length - 1];
  const gLast = res.gn[res.gn.length - 1];
  const k = res.path.length - 1;
  const hs = useMemo(() => hessEig(s, start), [s, start]);
  const hl = useMemo(() => (res.status === 'diverged' ? hs : hessEig(s, last)), [s, last, res.status, hs]);
  const lmax0 = Math.max(hs[1], 1e-12);
  const lmaxL = Math.max(hl[1], 1e-12);

  // series de la gráfica logarítmica
  const FLOOR = 1e-12;
  const clip = (v: number) => (Number.isFinite(v) ? Math.min(1e12, Math.max(FLOOR, v)) : 1e12);
  const fSeries = res.f.map((v, i) => [i, clip(v)] as [number, number]);
  const gSeries = res.gn.map((v, i) => [i, clip(v)] as [number, number]);
  const allv = [...fSeries, ...gSeries].map((p) => p[1]);
  const lo = 10 ** Math.floor(Math.log10(Math.min(...allv)));
  let hi = 10 ** Math.ceil(Math.log10(Math.max(...allv)));
  if (hi <= lo) hi = lo * 100;
  const xMax = Math.max(1, k);

  const nearMin = nearestMin(s, last);
  const reachedMin = res.status === 'converged' || (Number.isFinite(fLast) && fLast < 1e-6);
  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg = '';
  if (en) {
  if (res.status === 'diverged') {
    tone = 'warn';
    msg =
      rule === 'fixed'
        ? `The step $\\eta = ${fnum(eta, 3)}$ exceeds $2/\\lambda_{\\max} \\approx ${fnum(2 / lmax0, 3)}$ somewhere along the path: in the direction of greatest curvature the error is multiplied by more than 1 in magnitude and explodes.`
        : 'The line search could not contain the step: check the parameters.';
  } else if (reachedMin) {
    tone = 'good';
    msg =
      s.key === 'himmel'
        ? `Reached the minimum $(${fnum(s.minima[nearMin][0], 4)}, ${fnum(s.minima[nearMin][1], 4)})$ in ${k} iterations. Move the starting point to see whether it lands at another of the four.`
        : `Converged ($\\norm{\\nabla f} < 10^{-9}$ o $f < 10^{-6}$) in ${k} iterations, with ${res.nf} evaluations of $f$ and ${res.ng} of $\\nabla f$${rule === 'fixed' ? ' (fixed step does not require evaluating $f$)' : ''}.`;
  } else if (rule === 'fixed' && eta * lmaxL > 1 && eta * lmaxL < 2) {
    tone = 'info';
    msg = `With $\\eta\\lambda_{\\max} = ${fnum(eta * lmaxL, 3)} > 1$ el factor $1 - \\eta\\lambda_{\\max}$ is negative: the iterate jumps from side to side of the valley. This is the large-step zigzag.`;
  } else if (rule === 'exact' && s.key === 'quad') {
    msg = 'Exact line search makes each gradient orthogonal to the previous one: turns are 90° and the path zigzags, with rate $((\\kappa-1)/(\\kappa+1))^2$ per step in $f$.';
  } else {
    msg = `After ${k} iterations the loss is still ${fnum(fLast, 3)}.${s.key === 'himmel' ? '' : ' The valley is long and narrow.'} Increase the iterations to see how many are needed.`;
  }
  } else {
  if (res.status === 'diverged') {
    tone = 'warn';
    msg =
      rule === 'fixed'
        ? `El paso $\\eta = ${fnum(eta, 3)}$ supera $2/\\lambda_{\\max} \\approx ${fnum(2 / lmax0, 3)}$ en alguna zona del recorrido: en la dirección de mayor curvatura el error se multiplica por más de 1 en módulo y explota.`
        : 'La búsqueda no consiguió contener el paso: revisa los parámetros.';
  } else if (reachedMin) {
    tone = 'good';
    msg =
      s.key === 'himmel'
        ? `Llegó al mínimo $(${fnum(s.minima[nearMin][0], 4)}, ${fnum(s.minima[nearMin][1], 4)})$ en ${k} iteraciones. Mueve el punto de partida y mira si cae en otro de los cuatro.`
        : `Convergió ($\\norm{\\nabla f} < 10^{-9}$ o $f < 10^{-6}$) en ${k} iteraciones, con ${res.nf} evaluaciones de $f$ y ${res.ng} de $\\nabla f$${rule === 'fixed' ? ' (el paso fijo no necesita evaluar $f$)' : ''}.`;
  } else if (rule === 'fixed' && eta * lmaxL > 1 && eta * lmaxL < 2) {
    tone = 'info';
    msg = `Con $\\eta\\lambda_{\\max} = ${fnum(eta * lmaxL, 3)} > 1$ el factor $1 - \\eta\\lambda_{\\max}$ es negativo: el iterado salta de un lado a otro del valle. Es el zigzag de paso grande.`;
  } else if (rule === 'exact' && s.key === 'quad') {
    msg = 'La búsqueda exacta hace que cada gradiente sea ortogonal al anterior: los giros son de 90° y la trayectoria zigzaguea, con la tasa $((\\kappa-1)/(\\kappa+1))^2$ por paso en $f$.';
  } else {
    msg = `Tras ${k} iteraciones aún quedan ${fnum(fLast, 3)} de pérdida.${s.key === 'himmel' ? '' : ' El valle es largo y estrecho.'} Sube las iteraciones para ver cuántas hacen falta.`;
  }
  }

  const plotH = narrow ? 300 : 420;
  const showDots = Math.min(res.path.length, 80);

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag the blue point or click the plane to choose the starting point. Change the step rule and compare the evaluation cost." : "Arrastra el punto azul, o pulsa en el plano, para elegir dónde empieza. Cambia la regla de paso y observa cuántas evaluaciones cuesta cada una."}
      controls={
        <>
          <Select<SurfaceKey>
            label={en ? "Surface" : "Superficie"}
            value={key}
            onChange={changeSurface}
            options={(Object.keys(SURFACES) as SurfaceKey[]).map((kk) => ({ value: kk, label: en && kk === 'quad' ? 'Quadratic (κ = 20)' : SURFACES[kk].label }))}
          />
          <Segmented<Rule>
            label={en ? "Step rule" : "Regla de paso"}
            value={rule}
            onChange={changeRule}
            options={(Object.keys(RULE_LABEL) as Rule[]).map((r) => ({ value: r, label: en ? ({fixed: 'Fixed', exact: 'Exact', armijo: 'Armijo', wolfe: 'Wolfe'} as Record<Rule, string>)[r] : RULE_LABEL[r] }))}
          />
          <Slider
            label={en ? (rule === 'fixed' ? 'Step $\\eta$ (log scale)' : rule === 'exact' ? 'Step (unused)' : 'Initial trial step') : rule === 'fixed' ? 'Paso $\\eta$ (escala log)' : rule === 'exact' ? 'Paso (no se usa)' : 'Paso inicial de prueba'}
            value={logEta}
            min={-4.5}
            max={0.5}
            step={0.02}
            onChange={setLogEta}
            format={(v) => fnum(10 ** v, 3)}
            disabled={rule === 'exact'}
            color="var(--viz-2)"
          />
          <Slider label={en ? "Iterations" : "Iteraciones"} value={iters} min={5} max={3000} step={5} onChange={setIters} format={(v) => String(v)} />
          {(rule === 'armijo' || rule === 'wolfe') && (
            <Slider label="$c_1$ (Armijo)" value={c1} min={0.0001} max={0.9} step={0.0001} onChange={setC1} format={(v) => fnum(v, 2)} color="var(--viz-1)" />
          )}
          {rule === 'wolfe' && <Slider label={en ? "$c_2$ (curvature)" : "$c_2$ (curvatura)"} value={c2} min={0.05} max={0.99} step={0.01} onChange={setC2} format={(v) => fnum(Math.max(v, c1 + 0.01), 2)} color="var(--viz-3)" />}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iterations completed" : "Iteraciones hechas"} value={String(k)} emphasis />
          <Readout label="$f(\vb{x}_k)$" value={fnum(fLast, 3)} />
          <Readout label="$\norm{\nabla f(\vb{x}_k)}$" value={fnum(gLast, 3)} />
          <Readout label={en ? "Evaluations of $f$ and $\\nabla f$" : "Evaluaciones de $f$ y $\\nabla f$"} value={`${res.nf} ${en ? 'and' : 'y'} ${res.ng}`} emphasis />
          <Readout label={en ? "$2/\\lambda_{\\max}$ at $\\vb{x}_0$ and $\\vb{x}_k$" : "$2/\\lambda_{\\max}$ en $\\vb{x}_0$ y en $\\vb{x}_k$"} value={`${fnum(2 / lmax0, 3)} ${en ? 'and' : 'y'} ${fnum(2 / lmaxL, 3)}`} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '0.7rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot
            x={s.x}
            y={s.y}
            height={plotH}
            grid="major"
            onClick={(p) => setStart(inWin(p))}
            ariaLabel={en ? `Surface contours and descent trajectory` : `Curvas de nivel de la superficie ${s.label} y trayectoria del descenso`}
          >
            <Contours f={s.f} levels={s.levels} color="var(--viz-4)" width={1.4} />
            {s.minima.map((m, i) => (
              <PointMark key={i} at={m} color="var(--ink-2)" r={4.5} hollow />
            ))}
            <Curve points={res.path} color="var(--viz-8)" width={2} />
            {res.path.slice(1, showDots).map((p, i) => (
              <PointMark key={i} at={p} color="var(--viz-8)" r={2.6} />
            ))}
            <Draggable value={start} onChange={(p) => setStart(inWin(p))} constrain={inWin} color="var(--viz-1)" r={7} label="x_0" labelOffset={[0, -16]} name={en ? "descent starting point" : "punto de partida del descenso"} />
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? 'contours of $f$' : 'curvas de nivel de $f$', color: 'var(--viz-4)', kind: 'line' },
                { label: en ? 'iterates $\\vb{x}_k$' : 'iterados $\\vb{x}_k$', color: 'var(--viz-8)', kind: 'line' },
                { label: en ? 'starting point' : 'punto de partida', color: 'var(--viz-1)', kind: 'dot' },
                { label: en ? 'minima ($f^\\star = 0$)' : 'mínimos ($f^\\star = 0$)', color: 'var(--ink-2)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            series={[
              { name: '$f(\\vb{x}_k)$', points: fSeries, color: 'var(--viz-1)' },
              { name: '$\\norm{\\nabla f(\\vb{x}_k)}$', points: gSeries, color: 'var(--viz-5)' },
            ]}
            x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, xMax] }}
            y={{ label: en ? 'log scale' : 'escala log', log: true, domain: [lo, hi] }}
            height={narrow ? 230 : 300}
            endDots
          />
        </div>
      </div>
    </Widget>
  );
}
