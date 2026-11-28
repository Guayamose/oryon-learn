import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  PointMark,
  Polygon,
  Curve,
  InfiniteLine,
  LineChart,
  Player,
  useStepper,
  Slider,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, fND, fnum, gND, runND } from './lib';

/*
  Interactivo 2 de m06-l10: un subgradiente que sube.
  Pregunta: en f(x, y) = |x| + 2|y|, ¿qué controla realmente el método, el valor de f o la distancia al óptimo?
  El lector arrastra el punto inicial a un eje (arista), elige un subgradiente arrastrando el punto de llegada a lo
  largo del segmento de destinos posibles −η∂f(x) y regula η. Se dibujan el conjunto de nivel de f (rombo), la bola
  centrada en el óptimo que pasa por x, el hiperplano g·(y − x) = 0 y el paso. A la derecha, f(x_k) y ‖x_k − x*‖² (ambos
  normalizados) por iteración: la primera sube y baja, la segunda baja. Con el paso de Polyak la distancia baja siempre.
*/

const K = 30;
const ORANGE = 'var(--viz-2)';
const BLUE = 'var(--viz-1)';
const clampN = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

export default function SubgradientNotDescent({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [x0, setX0] = useState<Vec2>([3, 0]);
  const [eta, setEta] = useState(0.6);
  const [t, setT] = useState(1);
  const [polyak, setPolyak] = useState(false);
  const st = useStepper(K + 1, { interval: 520 });
  const k = st.step;

  const steps = useMemo(() => runND(x0, eta, t, K, polyak), [x0, eta, t, polyak]);
  const cur = steps[k];
  const xk = cur.x;
  const g = cur.g;
  const gg = g[0] * g[0] + g[1] * g[1];
  const eNow = cur.eta;
  const xNext: Vec2 = [xk[0] - eNow * g[0], xk[1] - eNow * g[1]];
  const fNext = fND(xNext);
  const dNext = Math.hypot(xNext[0], xNext[1]);
  const dF = fNext - cur.f;
  const dD2 = dNext * dNext - cur.d * cur.d;
  const limit = gg > 0 ? (2 * cur.f) / gg : Infinity;
  const onEdge = Math.abs(xk[0]) < 1e-12 || Math.abs(xk[1]) < 1e-12;
  const ambiguous = onEdge && cur.f > 1e-9;

  // destinos posibles x_k − η(g) g con g = g(t) ∈ ∂f(x_k), t ∈ [−1, 1]: un segmento con paso fijo y un arco con Polyak
  // (allí el paso depende de ‖g‖). Solo en un punto de arista, donde el subdiferencial no es un punto.
  const destAt = (tt: number): Vec2 => {
    const gt = gND(xk, tt);
    const n2 = gt[0] * gt[0] + gt[1] * gt[1];
    const e = polyak ? (n2 > 0 ? cur.f / n2 : 0) : eNow;
    return [xk[0] - e * gt[0], xk[1] - e * gt[1]];
  };
  const dest = useMemo<Vec2[] | null>(() => {
    if (!ambiguous) return null;
    return Array.from({ length: 41 }, (_, i) => destAt(-1 + i / 20).map(r4) as Vec2);
  }, [ambiguous, xk, eNow, polyak, cur.f]); // eslint-disable-line react-hooks/exhaustive-deps

  const onLanding = (p: Vec2) => {
    if (!dest) return;
    // t cuyo destino queda más cerca del puntero (solo en k = 0, donde se elige el subgradiente)
    let nt = 0;
    let bd = Infinity;
    for (let i = 0; i <= 200; i++) {
      const tt = -1 + i / 100;
      const q = destAt(tt);
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < bd) {
        bd = d;
        nt = tt;
      }
    }
    if (Math.abs(nt) < 0.06) nt = 0;
    if (Math.abs(Math.abs(nt) - 1) < 0.06) nt = Math.sign(nt);
    setT(nt);
  };

  // el punto inicial vive sobre un eje (arista)
  const onStart = (p: Vec2) => {
    let [a, b] = p;
    if (Math.abs(a) >= Math.abs(b)) {
      b = 0;
      a = Math.abs(a) < 0.5 ? 0.5 * (a < 0 ? -1 : 1) : clampN(a, -3.4, 4.2);
    } else {
      a = 0;
      b = Math.abs(b) < 0.5 ? 0.5 * (b < 0 ? -1 : 1) : clampN(b, -2.9, 2.9);
    }
    setX0([a, b]);
    st.reset();
  };

  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg: string;
  if (en) {
  if (cur.f < 1e-9) {
    msg = 'You reached the optimum: $f(\\vb{x}) = 0$.';
  } else if (dD2 >= 0) {
    tone = 'warn';
    msg = `This step moves **away** from the optimum: $\\eta = ${fnum(eNow, 3)}$ exceeds the limit $2(f - f^\\star)/\\norm{\\vb{g}_k}^2 = ${fnum(limit, 3)}$.`;
  } else if (dF > 1e-9) {
    tone = 'info';
    msg = `$f$ **increases** by ${fnum(dF, 3)}, but squared distance to the optimum **decreases** by ${fnum(-dD2, 3)}: the subgradient is not a descent direction yet the step approaches $\\vb{x}^\\star$.`;
  } else {
    tone = 'good';
    msg = `This step decreases $f$ by ${fnum(-dF, 3)} and moves toward the optimum. Change $t$ on the edge $y = 0$: con $\\vb{g} = (1, 2t)$ and $\\abs{t} > 1/4$ the step increases $f$.`;
  }
  } else {
  if (cur.f < 1e-9) {
    msg = 'Has llegado al óptimo: $f(\\vb{x}) = 0$.';
  } else if (dD2 >= 0) {
    tone = 'warn';
    msg = `Este paso **aleja** del óptimo: $\\eta = ${fnum(eNow, 3)}$ supera el límite $2(f - f^\\star)/\\norm{\\vb{g}_k}^2 = ${fnum(limit, 3)}$.`;
  } else if (dF > 1e-9) {
    tone = 'info';
    msg = `$f$ **sube** en ${fnum(dF, 3)}, pero la distancia al óptimo al cuadrado **baja** en ${fnum(-dD2, 3)}: el subgradiente no es dirección de descenso y aun así el paso acerca a $\\vb{x}^\\star$.`;
  } else {
    tone = 'good';
    msg = `Este paso baja $f$ en ${fnum(-dF, 3)} y acerca al óptimo. Cambia $t$ en la arista $y = 0$: con $\\vb{g} = (1, 2t)$ y $\\abs{t} > 1/4$ el paso sube $f$.`;
  }
  }

  const f0 = steps[0].f || 1;
  const d0 = steps[0].d * steps[0].d || 1;
  const fSeries = steps.map((s, i) => [i, s.f / f0] as [number, number]);
  const dSeries = steps.map((s, i) => [i, (s.d * s.d) / d0] as [number, number]);
  const yMax = Math.max(1.2, ...fSeries.map((p) => p[1]), ...dSeries.map((p) => p[1])) * 1.05;
  const path: Vec2[] = steps.slice(0, k + 1).map((s) => s.x);
  const circ: Vec2[] = Array.from({ length: 91 }, (_, i) => [r4(cur.d * Math.cos((2 * Math.PI * i) / 90)), r4(cur.d * Math.sin((2 * Math.PI * i) / 90))]);
  const diamond: Vec2[] = [[cur.f, 0], [0, cur.f / 2], [-cur.f, 0], [0, -cur.f / 2]].map((p) => [r4(p[0]), r4(p[1])] as Vec2);
  const perp: Vec2 = [-g[1], g[0]];

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setX0([3, 0]);
        setEta(0.6);
        setT(1);
        setPolyak(false);
        st.reset();
      }}
      hint={en ? "Drag the starting point along an axis and, at step 0, the landing point along the light blue strip: each position is a different subgradient. Play and compare the curves." : "Arrastra el punto inicial por un eje y, en el paso 0, el punto de llegada a lo largo de la franja azul clara: cada posición es un subgradiente distinto. Reproduce y compara las dos curvas."}
      controls={
        <>
          <Slider label={en ? "Step $\\eta$" : "Paso $\\eta$"} value={eta} min={0.05} max={1.6} step={0.01} onChange={(v) => { setEta(v); st.reset(); }} format={(v) => fnum(v, 3)} disabled={polyak} color={ORANGE} />
          <Slider label={en ? "Subgradient choice $t$" : "Elección $t$ del subgradiente"} value={t} min={-1} max={1} step={0.01} onChange={(v) => { setT(v); st.reset(); }} format={(v) => fnum(v, 2)} color={BLUE} />
          <Toggle label={en ? "Polyak step $\\eta_k = f(\\vb{x}_k)/\\norm{\\vb{g}_k}^2$" : "Paso de Polyak $\\eta_k = f(\\vb{x}_k)/\\norm{\\vb{g}_k}^2$"} checked={polyak} onChange={(v) => { setPolyak(v); st.reset(); }} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "iteration $k$" : "iteración $k$"} value={String(k)} />
          <Readout label="$\vb{x}_k$" value={`(${fnum(xk[0], 3)}, ${fnum(xk[1], 3)})`} />
          <Readout label={en ? "subgradient $\\vb{g}_k$" : "subgradiente $\\vb{g}_k$"} value={`(${fnum(g[0], 2)}, ${fnum(g[1], 2)})`} color={BLUE} />
          <Readout label={en ? "step $\\eta_k$" : "paso $\\eta_k$"} value={fnum(eNow, 3)} color={ORANGE} />
          <Readout label="$f(\vb{x}_{k+1}) - f(\vb{x}_k)$" value={fnum(dF, 3)} color={dF > 1e-9 ? 'var(--viz-8)' : 'var(--viz-3)'} emphasis />
          <Readout label="$\norm{\vb{x}_{k+1}}^2 - \norm{\vb{x}_k}^2$" value={fnum(dD2, 3)} color={dD2 > 0 ? 'var(--viz-8)' : 'var(--viz-3)'} emphasis />
          <Readout label={en ? "limit $2(f - f^\\star)/\\norm{\\vb{g}_k}^2$" : "límite $2(f - f^\\star)/\\norm{\\vb{g}_k}^2$"} value={fnum(limit, 3)} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '0.7rem' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-3.6, 4.4]} y={[-3.2, 3.2]} height={narrow ? 250 : 300} grid="major" margin={{ left: 22, bottom: 20, top: 6, right: 8 }} ariaLabel={en ? "Plane with level-set diamond, distance ball and step" : "Plano con el rombo de nivel, la bola de distancia y el paso"}>
            <Polygon points={diamond} fill={ORANGE} fillOpacity={0.12} stroke={ORANGE} width={2} />
            <Curve points={circ} color={BLUE} width={1.8} dashed closed />
            <InfiniteLine point={xk} direction={perp} color="var(--ink-3)" width={1.2} dashed />
            {dest && <Curve points={dest} color={BLUE} width={4} opacity={0.35} />}
            <Curve points={path} color="var(--ink-3)" width={1.4} opacity={0.8} />
            <PointMark at={[0, 0]} color="var(--ink)" r={4} label="x*" labelOffset={[-12, 12]} />
            <Arrow from={xk} to={xNext} color={dF > 1e-9 ? 'var(--viz-8)' : 'var(--viz-3)'} width={3} />
            {k === 0 && ambiguous ? (
              <Draggable value={xNext} onChange={onLanding} constrain={(p) => p} color={BLUE} r={7} name={en ? "chosen subgradient (landing point)" : "subgradiente elegido (punto de llegada)"} />
            ) : (
              <PointMark at={xNext} color={dF > 1e-9 ? 'var(--viz-8)' : 'var(--viz-3)'} r={5} hollow />
            )}
            {k === 0 ? (
              <Draggable value={x0} onChange={onStart} color={ORANGE} r={8} name={en ? "starting point" : "punto inicial"} />
            ) : (
              <PointMark at={xk} color={ORANGE} r={7} />
            )}
            <PlotText at={[cur.f, 0]} anchor="start" offset={[6, -12]} color="var(--viz-2)">
              f = f(xₖ)
            </PlotText>
          </Plot>
          <div style={{ marginTop: 4 }}>
            <Player locale={locale} stepper={st} label={(s) => `k = ${s}`} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            series={[
              { name: '$f(\\vb{x}_k)/f(\\vb{x}_0)$', points: fSeries, color: ORANGE },
              { name: '$\\norm{\\vb{x}_k - \\vb{x}^\\star}^2/\\norm{\\vb{x}_0 - \\vb{x}^\\star}^2$', points: dSeries, color: BLUE },
            ]}
            x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, K] }}
            y={{ label: en ? 'relative to start' : 'relativo al inicio', domain: [0, yMax] }}
            height={narrow ? 250 : 300}
            marker={k}
            endDots={false}
          />
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.82rem', color: 'var(--ink-3)' }}>
            <RichText text={en ? "The orange curve rises from the first step; blue falls while $\\eta$ stays below the limit. The analysis concerns the blue curve. With a fixed step, the limit shrinks near the optimum and both bounce; with Polyak the blue curve always falls." : "La naranja sube desde el primer paso; la azul baja mientras $\\eta$ no supere el límite. La del análisis es la azul. Con paso fijo, cerca del óptimo ese límite se encoge y las dos rebotan; con Polyak la azul baja siempre."} />
          </p>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'level set $\\{f \\le f(\\vb{x}_k)\\}$' : 'conjunto de nivel $\\{f \\le f(\\vb{x}_k)\\}$', color: ORANGE, kind: 'area' },
            { label: en ? 'ball $\\norm{\\vb{y}} \\le \\norm{\\vb{x}_k}$ (distance to optimum)' : 'bola $\\norm{\\vb{y}} \\le \\norm{\\vb{x}_k}$ (distancia al óptimo)', color: BLUE, kind: 'dash' },
            { label: en ? 'hyperplane $\\vb{g}_k\\T(\\vb{y} - \\vb{x}_k) = 0$' : 'hiperplano $\\vb{g}_k\\T(\\vb{y} - \\vb{x}_k) = 0$', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
