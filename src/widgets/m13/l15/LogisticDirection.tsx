import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  InfiniteLine,
  PointMark,
  Slider,
  Toggle,
  Segmented,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  num,
  r2,
  type Vec2,
} from '@/widgets/kit';
import { maxMargin2, logisticPath, soudryResidual, angleDeg, logisticLoss, type V2 } from './lib';

/*
  Interactivo 3 de m13-l15: la lenta marcha hacia el margen máximo.
  Pregunta: con datos separables, GD sobre la logística no converge a ningún punto; ¿hacia dónde apunta w_t y a qué
  velocidad llega?
  Modelo explícito: 12 puntos fijos de R² (6 por clase), separables por una recta que pasa por el origen; pérdida
  L(w) = Σ log(1 + e^{−yₙxₙᵀw}) sin término independiente; GD desde 0 con η = 0.9·8/σ²_max(Z) (Soudry et al. piden
  η < 2/(βσ²_max) con β = 1/4). Se guardan w_t en 50 instantes espaciados logarítmicamente hasta t = 10⁶.
  Teoría superpuesta (Soudry et al., 2018, Teoremas 3 y 4): w_t ≈ ŵ log t + w̃, con ŵ el SVM de margen duro y
  η·exp(−zₙᵀw̃) = αₙ en los vectores soporte; de ahí la pérdida ≈ ‖ŵ‖²/(ηt).
  Opción: añadir un ejemplo positivo en la dirección de 45° con margen m bajo el ŵ original. Si m < 1 pasa a ser
  vector soporte y ŵ gira; si m está muy cerca de 1, otro ejemplo queda casi soporte y la asíntota tarda muchísimo.
*/

const POS: V2[] = [[3.6, 1.1], [4.1, 0.6], [3.3, 0.3], [4.4, 1.4], [3.8, -0.2], [0.2, 1.3]];
const NEG: V2[] = [[-3.7, -0.9], [-4.2, -0.4], [-3.4, -1.3], [-4.0, -0.3], [-3.1, -0.5], [0.9, -0.9]];
const Z0: V2[] = [...POS, ...NEG.map(([a, b]) => [-a, -b] as V2)];
const EXTRA_DIR: V2 = [Math.SQRT1_2, Math.SQRT1_2];

function sigmaMax2(Z: V2[]) {
  let a = 0;
  let b = 0;
  let c = 0;
  for (const z of Z) {
    a += z[0] * z[0];
    b += z[0] * z[1];
    c += z[1] * z[1];
  }
  return (a + c) / 2 + Math.sqrt(((a - c) / 2) ** 2 + b * b);
}
const ETA = (0.9 * 8) / sigmaMax2(Z0);
const SNAPS = [...new Set(Array.from({ length: 61 }, (_, k) => Math.round(10 ** (k / 10))))];
const BASE = maxMargin2(Z0);

const C_POS = 'var(--viz-1)';
const C_NEG = 'var(--viz-2)';
const C_W = 'var(--viz-5)';
const C_SVM = 'var(--ink-2)';
const C_EXTRA = 'var(--viz-3)';

type View = 'angle' | 'norm' | 'loss';

export default function LogisticDirection({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [extraOn, setExtraOn] = useState(false);
  const [me, setMe] = useState(0.5);
  const [view, setView] = useState<View>('angle');
  const narrow = useNarrow();
  const stepper = useStepper(SNAPS.length, { interval: 160, startAtEnd: true });
  const k = stepper.step;
  const t = SNAPS[k];

  const extra: V2 = useMemo(() => {
    const c = me / (EXTRA_DIR[0] * BASE.w[0] + EXTRA_DIR[1] * BASE.w[1]);
    return [c * EXTRA_DIR[0], c * EXTRA_DIR[1]];
  }, [me]);
  const Z = useMemo(() => (extraOn ? [...Z0, extra] : Z0), [extraOn, extra]);
  const mm = useMemo(() => (extraOn ? maxMargin2(Z) : BASE), [extraOn, Z]);
  const res = useMemo(() => soudryResidual(Z, mm.w, mm.S, ETA), [Z, mm]);
  const path = useMemo(() => logisticPath(Z, ETA, SNAPS), [Z]);
  const what = mm.w;
  const nw = Math.hypot(what[0], what[1]);

  const series = useMemo(() => {
    const meas: [number, number][] = [];
    const pred: [number, number][] = [];
    SNAPS.forEach((s, i) => {
      const w = path[i];
      const th: V2 | null = res ? [what[0] * Math.log(s) + res.wt[0], what[1] * Math.log(s) + res.wt[1]] : null;
      if (view === 'angle') {
        meas.push([s, angleDeg(w, what)]);
        if (th && s >= 100) pred.push([s, angleDeg(th, what)]);
      } else if (view === 'norm') {
        meas.push([s, Math.hypot(w[0], w[1])]);
        if (th && s >= 30) pred.push([s, Math.hypot(th[0], th[1])]);
      } else {
        meas.push([s, logisticLoss(Z, w)]);
        if (s >= 10) pred.push([s, (nw * nw) / (ETA * s)]);
      }
    });
    return { meas, pred };
  }, [path, res, what, nw, view, Z]);

  const w = path[k];
  const ang = angleDeg(w, what);
  const nrm = Math.hypot(w[0], w[1]);
  const margin = Math.min(...Z.map((z) => (z[0] * w[0] + z[1] * w[1]) / nrm));
  const svSet = new Set(mm.S);
  const others = Z.map((z, i) => [z[0] * what[0] + z[1] * what[1], i] as [number, number]).filter(([, i]) => !svSet.has(i)).sort((a, b) => a[0] - b[0]);
  const nextMargin = others[0][0];
  const nearTie = nextMargin - 1 < 0.1;
  const uDir = (v: V2, L: number): Vec2 => {
    const n = Math.hypot(v[0], v[1]);
    return [r2((L * v[0]) / n), r2((L * v[1]) / n)];
  };
  // recta de decisión de w_t y rectas de margen del SVM (en el espacio de x)
  const perp = (v: V2): Vec2 => [-v[1], v[0]];
  const marginPoint = (s: number): Vec2 => [r2((s * what[0]) / (nw * nw)), r2((s * what[1]) / (nw * nw))];
  const isSV = (i: number) => svSet.has(i);
  const pts = Z.map((z, i) => ({ x: (i < 6 || i === 12 ? z : [-z[0], -z[1]]) as Vec2, pos: i < 6 || i === 12, i }));

  const yAxis =
    view === 'angle'
      ? { label: tr("ángulo (w_t, ŵ) en grados", "angle (w_t, ŵ) in degrees"), domain: [0, 70] as [number, number] }
      : view === 'norm'
        ? { label: '‖w_t‖', domain: [0, 18] as [number, number] }
        : { label: tr("pérdida L(w_t)", "loss L(w_t)"), log: true, domain: [1e-5, 30] as [number, number] };
  const predName = view === 'angle' ? tr("asíntota $\\angle(\\hat{\\vb{w}}\\log t + \\tilde{\\vb{w}}, \\hat{\\vb{w}})$", "asymptote $\\angle(\\hat{\\vb{w}}\\log t + \\tilde{\\vb{w}}, \\hat{\\vb{w}})$") : view === 'norm' ? tr("asíntota $\\|\\hat{\\vb{w}}\\log t + \\tilde{\\vb{w}}\\|$", "asymptote $\\|\\hat{\\vb{w}}\\log t + \\tilde{\\vb{w}}\\|$") : tr("asíntota $\\|\\hat{\\vb{w}}\\|^2/(\\eta t)$", "asymptote $\\|\\hat{\\vb{w}}\\|^2/(\\eta t)$");

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setExtraOn(false);
        setMe(0.5);
        setView('angle');
        stepper.setPlaying(false);
        stepper.setStep(SNAPS.length - 1);
      }}
      hint={tr("Reproduce la animación: el eje del tiempo es logarítmico. Después añade el punto nuevo y acerca su margen a 1.", "Play the animation: the time axis is logarithmic. Then add the new point and bring its margin close to 1.")}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => `t = ${String(SNAPS[s]).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}`} />
          <Segmented
            label={tr("Gráfica", "Plot")}
            value={view}
            onChange={setView}
            options={[
              { value: 'angle', label: tr("Ángulo", "Angle") },
              { value: 'norm', label: tr("Norma", "Norm") },
              { value: 'loss', label: tr("Pérdida", "Loss") },
            ]}
          />
          <Toggle label={tr("Añadir un punto nuevo", "Add a new point")} checked={extraOn} onChange={setExtraOn} />
          <Slider label={tr("Margen del punto nuevo bajo el $\\hat{\\vb{w}}$ original", "Margin of the new point under the original $\\hat{\\vb{w}}$")} value={me} min={0.3} max={1.2} step={0.01} onChange={setMe} format={(v) => num(v, 2)} color={C_EXTRA} disabled={!extraOn} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Ángulo entre $\\vb{w}_t$ y $\\hat{\\vb{w}}$", "Angle between $\\vb{w}_t$ and $\\hat{\\vb{w}}$")} value={`${num(ang, 2)}°`} emphasis color={C_W} />
          <Readout label={tr("$\\|\\vb{w}_t\\|$ frente a $\\|\\hat{\\vb{w}}\\|\\log t$", "$\\|\\vb{w}_t\\|$ versus $\\|\\hat{\\vb{w}}\\|\\log t$")} value={`${num(nrm, 2)} / ${num(nw * Math.log(t), 2)}`} />
          <Readout label={tr("Margen normalizado $\\min_n y_n\\vb{x}_n\\T\\vb{w}_t/\\|\\vb{w}_t\\|$", "Normalized margin $\\min_n y_n\\vb{x}_n\\T\\vb{w}_t/\\|\\vb{w}_t\\|$")} value={`${num(margin, 4)}${tr(" (máx. ", " (max. ")}${num(1 / nw, 4)})`} />
          <Readout label={tr("Pérdida $L(\\vb{w}_t)$", "Loss $L(\\vb{w}_t)$")} value={logisticLoss(Z, w) < 0.01 ? logisticLoss(Z, w).toExponential(2).replace('-', '−') : num(logisticLoss(Z, w), 3)} />
          <Readout label={tr("Margen del siguiente ejemplo no soporte", "Margin of the next non-support example")} value={num(nextMargin, 3)} />
          {extraOn && (
            <Readout label={tr("Giro de $\\hat{\\vb{w}}$ por el punto nuevo", "Rotation of $\\hat{\\vb{w}}$ from the new point")} value={`${num(angleDeg(what, BASE.w), 2)}°`} color={C_EXTRA} />
          )}
          {nearTie && (
            <Callout tone="warn">
              <RichText text={`${tr("Hay un ejemplo casi soporte, con margen ", "There is an almost-support example with margin ")}$1 + \\varepsilon$, $\\varepsilon = ${num(nextMargin - 1, 3)}$${tr(". Su peso en el gradiente frente al de los vectores soporte decae solo como ", ". Its gradient weight relative to the support vectors decays only as ")}$t^{-\\varepsilon}$${tr(": la asíntota no describe bien la trayectoria en ningún tiempo razonable.", ": the asymptote does not describe the path well at any reasonable time.")}`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-4.8, 4.8]} y={[-2.4, 2.6]} ariaLabel={tr("Datos separables, dirección de w_t y separador de margen máximo", "Separable data, direction of w_t and maximum-margin separator")}>
            <InfiniteLine point={marginPoint(1)} direction={perp(what)} color={C_SVM} width={1} dashed opacity={0.6} />
            <InfiniteLine point={marginPoint(-1)} direction={perp(what)} color={C_SVM} width={1} dashed opacity={0.6} />
            <InfiniteLine point={[0, 0]} direction={perp(what)} color={C_SVM} width={1.75} />
            <InfiniteLine point={[0, 0]} direction={perp(w)} color={C_W} width={2} />
            {pts.map((p) =>
              isSV(p.i) ? <PointMark key={`r${p.i}`} at={[r2(p.x[0]), r2(p.x[1])]} color={C_SVM} r={9} hollow /> : null,
            )}
            {pts.map((p) => (
              <PointMark key={p.i} at={[r2(p.x[0]), r2(p.x[1])]} color={p.i === 12 ? C_EXTRA : p.pos ? C_POS : C_NEG} r={p.i === 12 ? 5.5 : 4.5} />
            ))}
            <Arrow to={uDir(what, 1.6)} color={C_SVM} width={2} label="\hat{\vb{w}}" labelOffset={[6, -20]} />
            <Arrow to={uDir(w, 1.6)} color={C_W} width={2.5} label="\vb{w}_t" labelOffset={[-38, -2]} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 220 : 270}
            marker={t}
            series={[
              { name: tr("GD medido", "measured GD"), points: series.meas, color: C_W },
              { name: predName, points: series.pred, color: C_SVM, dashed: true },
            ]}
            x={{ label: tr("iteración t", "iteration t"), log: true, domain: [1, 1e6] }}
            y={yAxis}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: tr("clase $+1$", "class $+1$"), color: C_POS, kind: 'dot' },
            { label: tr("clase $-1$", "class $-1$"), color: C_NEG, kind: 'dot' },
            { label: tr("frontera de $\\vb{w}_t$", "boundary of $\\vb{w}_t$"), color: C_W, kind: 'line' },
            { label: tr("SVM de margen máximo, sus márgenes y vectores soporte (anillos)", "Maximum-margin SVM, its margins and support vectors (rings)"), color: C_SVM, kind: 'line' },
            ...(extraOn ? [{ label: tr("punto nuevo (clase $+1$)", "new point (class $+1$)"), color: C_EXTRA, kind: 'dot' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
