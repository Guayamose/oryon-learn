import { useMemo, useState, type PointerEvent } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout, Player, useStepper } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, invScaleOf, linePath, f2, pctf, pfmt, clamp, propPValue, propInterval, type PropTest } from './lib';

/*
  Interactivo 4 de m05-l10: invertir tests para obtener un intervalo.
  Pregunta: ¿qué es, exactamente, un intervalo de confianza en términos de tests?
  Con x éxitos en n ensayos se ejecuta, para cada valor candidato θ0 de una rejilla de 601 puntos, el test bilateral de H0: π = θ0 y
  se pinta en verde si no se rechaza al nivel α. La región verde (donde el valor p supera α) es el intervalo de confianza. Se compara
  con la fórmula directa: Wald (error estándar en p̂), Wilson (error estándar en θ0, es decir, el test score) y Clopper-Pearson
  (test exacto de colas iguales). El lector elige el test, x, n y α, reproduce el barrido y fija un θ0 concreto con el ratón.
*/

const M = 601;
const STEPS = 40;
const TEST_OPTS: { value: PropTest; label: string }[] = [
  { value: 'wald', label: 'Wald' },
  { value: 'score', label: 'Score' },
  { value: 'exact', label: 'Exacto' },
];
const NAME: Record<PropTest, { inv: string; direct: string; note: string }> = {
  wald: {
    inv: 'Wald',
    direct: 'p̂ ± z·SE(p̂)',
    note: 'El test de Wald usa el error estándar en $\\hat p$, que no depende de $\\theta_0$: al invertirlo sale el intervalo simétrico $\\hat p \\pm z\\,\\mathrm{SE}(\\hat p)$. Con $x = 0$ o $x = n$ el error estándar es 0 y el intervalo se reduce a un punto.',
  },
  score: {
    inv: 'Score',
    direct: 'Wilson',
    note: 'El test score usa el error estándar en $\\theta_0$, $\\sqrt{\\theta_0(1 - \\theta_0)/n}$. Invertirlo da el intervalo de Wilson: asimétrico, dentro de $[0, 1]$ y con buena cobertura incluso con $n$ pequeño.',
  },
  exact: {
    inv: 'Exacto',
    direct: 'Clopper-Pearson',
    note: 'El test exacto suma probabilidades binomiales (la cola más pequeña, duplicada). Invertirlo da el intervalo de Clopper-Pearson, que garantiza cobertura $\\ge 1 - \\alpha$ y por eso es algo conservador: el valor p discreto no llega a rozar $\\alpha$.',
  },
};

export default function CiTestInversion({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const notes: Record<PropTest, string> = {
    wald: 'The Wald test uses the standard error at $\\hat p$, independent of $\\theta_0$: inverting it gives the symmetric interval $\\hat p \\pm z\\,\\mathrm{SE}(\\hat p)$. When $x = 0$ or $x = n$ the standard error is 0 and the interval collapses to a point.',
    score: 'The score test uses the standard error at $\\theta_0$, $\\sqrt{\\theta_0(1 - \\theta_0)/n}$. Inverting it gives the Wilson interval: asymmetric, within $[0, 1]$, and with good coverage even for small $n$.',
    exact: 'The exact test sums binomial probabilities (twice the smaller tail). Inverting it gives the Clopper-Pearson interval, which guarantees coverage $\\ge 1 - \\alpha$ and is therefore somewhat conservative: the discrete p value does not reach $\\alpha$.',
  };
  const narrow = useNarrow();
  const [test, setTest] = useState<PropTest>('score');
  const [n, setN] = useState(40);
  const [x, setX] = useState(12);
  const [alpha, setAlpha] = useState(0.05);
  const [theta0, setTheta0] = useState(0.5);
  const st = useStepper(STEPS, { interval: 110, startAtEnd: true });
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);

  const xx = Math.min(x, n);
  const grid = useMemo(() => Array.from({ length: M }, (_, i) => i / (M - 1)), []);
  const pv = useMemo(() => grid.map((t) => propPValue(test, xx, n, t)), [grid, test, xx, n]);
  const shown = Math.min(M, Math.round(((st.step + 1) / STEPS) * M));
  const done = shown >= M;

  // intervalo por inversión: extremos de la región {p > α}, refinados por interpolación lineal
  const inv = useMemo(() => {
    let i0 = -1;
    let i1 = -1;
    for (let i = 0; i < M; i++)
      if (pv[i] > alpha) {
        if (i0 < 0) i0 = i;
        i1 = i;
      }
    if (i0 < 0) return null;
    // cruce de p = α entre una posición rechazada y una no rechazada; si p salta (Wald con x = 0 o x = n), se queda en la no rechazada
    const cross = (rej: number, ok: number) => {
      const pa = pv[rej];
      const pb = pv[ok];
      if (Math.abs(pb - pa) > 0.5) return grid[ok];
      const f = (alpha - pa) / (pb - pa);
      return grid[rej] + f * (grid[ok] - grid[rej]);
    };
    const lo = i0 === 0 ? 0 : cross(i0 - 1, i0);
    const hi = i1 === M - 1 ? 1 : cross(i1 + 1, i1);
    return [lo, hi] as [number, number];
  }, [pv, alpha, grid]);
  const direct = useMemo(() => propInterval(test, xx, n, alpha), [test, xx, n, alpha]);
  const directClip: [number, number] = [Math.max(0, direct[0]), Math.min(1, direct[1])];
  const gap = inv ? Math.max(Math.abs(inv[0] - directClip[0]), Math.abs(inv[1] - directClip[1])) : NaN;

  const p0 = propPValue(test, xx, n, theta0);

  // ---- dibujo
  const h = narrow ? 280 : 330;
  const m = { l: 40, r: 12, t: 40, b: 40 };
  const sx = scaleOf(0, 1, m.l, w - m.r);
  const ix = invScaleOf(0, 1, m.l, w - m.r);
  const sy = scaleOf(0, 1, h - m.b, m.t);
  const xTicks = [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: String(v) }));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: String(v) }));
  const cx = grid.slice(0, shown);
  const cyv = pv.slice(0, shown);

  // tramos verdes (p > α) como áreas bajo la curva
  const greenPath = (() => {
    let d = '';
    let open = false;
    for (let i = 0; i < shown; i++) {
      if (pv[i] > alpha) {
        if (!open) {
          d += `M${sx(grid[i])},${sy(0)}`;
          open = true;
        }
        d += `L${sx(grid[i])},${sy(pv[i])}`;
      } else if (open) {
        d += `L${sx(grid[i - 1])},${sy(0)}Z`;
        open = false;
      }
    }
    if (open) d += `L${sx(grid[shown - 1])},${sy(0)}Z`;
    return d;
  })();

  const setFromPixel = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) * w) / r.width;
    setTheta0(clamp(ix(px), 0, 1));
  };
  const svgProps = {
    onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      setFromPixel(e);
    },
    onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
      if (e.buttons === 1 || e.pointerType === 'touch') setFromPixel(e);
    },
    style: { cursor: 'ew-resize', display: 'block', maxWidth: '100%', touchAction: 'pan-y' },
  };

  const stripY = 8;
  const stripH = 14;
  const cursorX = shown > 0 && !done ? grid[Math.max(0, shown - 1)] : null;

  const reset = () => {
    setTest('score');
    setN(40);
    setX(12);
    setAlpha(0.05);
    setTheta0(0.5);
    st.setPlaying(false);
    st.setStep(STEPS - 1);
  };
  const replay = () => {
    st.setPlaying(false);
    st.setStep(STEPS - 1);
  };

  const level = `${f2(100 * (1 - alpha), 0)} %`;
  const fmtI = (iv: [number, number] | null) => (iv ? `[${f2(iv[0], 3)}, ${f2(iv[1], 3)}]` : (en ? 'empty' : 'vacío'));

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Press play: each $\\theta_0$ is tested and colored. Change tests with small $x$ and $n$ and see which interval results. Click the figure to select a $\\theta_0$." : "Pulsa reproducir: cada $\\theta_0$ se contrasta y se pinta. Cambia de test con $x$ y $n$ pequeños y mira qué intervalo sale. Haz clic en la figura para fijar un $\\theta_0$."}
      controls={
        <>
          <Segmented label={en ? "Test to invert" : "Test que se invierte"} value={test} options={TEST_OPTS.map(o => ({ ...o, label: en && o.value === 'exact' ? 'Exact' : o.label }))} onChange={(v) => { setTest(v); replay(); }} />
          <Slider label={en ? "Sample size $n$" : "Tamaño muestral $n$"} value={n} min={5} max={200} step={1} onChange={(v) => { setN(Math.round(v)); replay(); }} format={(v) => String(v)} />
          <Slider label={en ? "Observed successes $x$" : "Éxitos observados $x$"} value={xx} min={0} max={n} step={1} onChange={(v) => { setX(Math.round(v)); replay(); }} format={(v) => `${v}  (p̂ = ${f2(v / n, 3)})`} color="var(--viz-1)" />
          <Slider label={en ? "Significance level $\\alpha$" : "Nivel de significación $\\alpha$"} value={alpha} min={0.01} max={0.2} step={0.01} onChange={setAlpha} format={(v) => f2(v, 2)} color="var(--viz-8)" />
          <Player stepper={st} label={(s) => en ? `${Math.round(((s + 1) / STEPS) * M)} of ${M} θ₀ values` : `${Math.round(((s + 1) / STEPS) * M)} de ${M} valores de θ₀`} />
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? 'Interval by inversion' : 'Intervalo por inversión'} (${en && test === 'exact' ? 'Exact' : NAME[test].inv}, ${level})`} value={fmtI(done ? inv : null)} emphasis color="var(--viz-3)" />
          <Readout label={`${en ? 'Direct interval' : 'Intervalo directo'} (${NAME[test].direct})`} value={fmtI(direct)} />
          <Readout label={en ? "Maximum endpoint difference" : "Diferencia máxima entre extremos"} value={done && Number.isFinite(gap) ? f2(gap, 4) : done ? (en ? 'n/a' : 'n/d') : '...'} />
          <Readout label={`$H_0: \\theta = ${f2(theta0, 3)}$`} value={`p ${pfmt(p0).startsWith('<') ? pfmt(p0) : `= ${pfmt(p0)}`}  →  ${en ? (p0 <= alpha ? 'rejected' : 'not rejected') : (p0 <= alpha ? 'se rechaza' : 'no se rechaza')}`} color={p0 <= alpha ? 'var(--viz-8)' : 'var(--viz-3)'} />
          <Callout tone="info">
            <RichText text={en ? notes[test] : NAME[test].note} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `P value of the test of $H_0: \\theta = \\theta_0$ versus $\\theta_0$, with $x = ${xx}$ successes out of $n = ${n}$` : `Valor p del test de $H_0: \\theta = \\theta_0$ en función de $\\theta_0$, con $x = ${xx}$ éxitos de $n = ${n}$`} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame
          width={w}
          height={h}
          m={m}
          sx={sx}
          sy={sy}
          xTicks={xTicks}
          yTicks={yTicks}
          xLabel={en ? "candidate value θ₀" : "valor candidato θ₀"}
          yLabel={en ? "p value" : "valor p"}
          ariaLabel={en ? "Test p value versus candidate value; the region above alpha is the confidence interval" : "Valor p del contraste en función del valor candidato; la región donde supera alfa es el intervalo de confianza"}
          svgProps={svgProps}
          overlay={
            <g>
              {Array.from({ length: Math.min(shown, M) }, (_, i) => i).filter((i) => i % 2 === 0).map((i) => (
                <rect key={i} x={sx(grid[i]) - 0.5} y={stripY} width={Math.max(1, (w - m.l - m.r) / (M / 2)) + 0.6} height={stripH} fill={pv[i] > alpha ? 'var(--viz-3)' : 'var(--viz-8)'} fillOpacity={pv[i] > alpha ? 0.85 : 0.3} />
              ))}
              <text x={w - m.r} y={stripY + stripH + 12} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--ink-3)' }}>
                {en ? 'green: not rejected · red: rejected' : 'verde: no se rechaza · rojo: se rechaza'}
              </text>
            </g>
          }
        >
          <path d={greenPath} fill="var(--viz-3)" fillOpacity={0.3} />
          <line x1={sx(0)} x2={sx(1)} y1={sy(alpha)} y2={sy(alpha)} stroke="var(--viz-8)" strokeWidth={1.6} strokeDasharray="5 4" />
          <SvgText x={w - m.r - 4} y={sy(alpha) - 6} anchor="end" color="var(--viz-8)">
            {`α = ${f2(alpha, 2)}`}
          </SvgText>
          <path d={linePath(cx, cyv, sx, sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
          {/* intervalo directo */}
          <line x1={sx(directClip[0])} x2={sx(directClip[0])} y1={m.t} y2={sy(0)} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="2 3" />
          <line x1={sx(directClip[1])} x2={sx(directClip[1])} y1={m.t} y2={sy(0)} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="2 3" />
          {/* p̂ */}
          <line x1={sx(xx / n)} x2={sx(xx / n)} y1={sy(0)} y2={sy(0) - 8} stroke="var(--viz-1)" strokeWidth={2.4} />
          {/* θ0 elegido */}
          <line x1={sx(theta0)} x2={sx(theta0)} y1={m.t} y2={sy(0)} stroke={p0 <= alpha ? 'var(--viz-8)' : 'var(--viz-3)'} strokeWidth={1.8} />
          <circle cx={sx(theta0)} cy={sy(p0)} r={5.5} fill={p0 <= alpha ? 'var(--viz-8)' : 'var(--viz-3)'} stroke="var(--viz-surface)" strokeWidth={2} />
          {cursorX !== null && <line x1={sx(cursorX)} x2={sx(cursorX)} y1={m.t - 6} y2={sy(0)} stroke="var(--ink)" strokeWidth={1} opacity={0.6} />}
        </Frame>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'p value of test of $\\theta_0$' : 'valor p del test de $\\theta_0$', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'region with $p > \\alpha$ (interval)' : 'región con $p > \\alpha$ (intervalo)', color: 'var(--viz-3)', kind: 'area' },
            { label: en ? '$\\alpha$ threshold' : 'umbral $\\alpha$', color: 'var(--viz-8)', kind: 'dash' },
            { label: en ? 'direct formula endpoints' : 'extremos de la fórmula directa', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
