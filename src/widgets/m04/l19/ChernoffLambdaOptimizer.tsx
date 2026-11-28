import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Button, Readout, Legend, RichText, Callout, useAnimationFrame } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linePath, linearTicks, logTicks, sci, COL, CGF, legendre, type LawKey, type Tick } from './lib';

/*
  Interactivo 2 de m04-l19: optimizar λ y la transformada de Legendre.
  Pregunta: ¿qué λ da la mejor cota de Chernoff y qué número es ese mínimo?
  Panel A: la cumulante ψ(λ), la recta λt y su separación g(λ) = λt − ψ(λ); la tangente de ψ en λ tiene pendiente ψ'(λ)
  (la media de la ley inclinada) y es paralela a la recta justo en el máximo de g. Panel B: la cota exp(−n g(λ)) en
  escala logarítmica, con su mínimo. Panel C: I(t) = máx_λ g(λ) al deslizar t, frente a la parábola (t−μ)²/(2σ²).
  Con Pareto, ψ = +∞ para λ > 0 y el método no da nada.
*/

const OPTIONS: { value: LawKey; label: string }[] = [
  { value: 'bern', label: 'Bernoulli(0.3)' },
  { value: 'pois', label: 'Poisson(2)' },
  { value: 'norm', label: 'Normal(0, 1)' },
  { value: 'exp', label: 'Exponencial(1)' },
  { value: 'rad', label: 'Rademacher (±1)' },
  { value: 'pareto', label: 'Pareto (α = 3)' },
];

const NS = 160;
const LN10 = Math.LN10;

export default function ChernoffLambdaOptimizer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Exponencial(1)":"Exponential(1)"};
  const narrow = useNarrow();
  const [law, setLaw] = useState<LawKey>('bern');
  const c = CGF[law];
  const [t, setT] = useState(c.tDefault);
  const [lam, setLam] = useState(0.45);
  const [n, setN] = useState(10);
  const [sweeping, setSweeping] = useState(false);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);
  const [refC, wC] = useWidth<HTMLDivElement>(320, 220);

  const pareto = law === 'pareto';
  const opt = useMemo(() => legendre(c, t), [c, t]);
  const lamStar = opt.lam;
  const I = opt.I;
  // el eje de lambda se ajusta al umbral: llega a ~2.4 veces el lambda óptimo (sin pasar del dominio de psi)
  const lamHi = pareto ? c.lamRange[1] : Math.min(c.lamRange[1], Math.max(2.4 * lamStar, 1));
  const lamC = Math.min(lam, lamHi);

  const g = (l: number) => l * t - c.psi(l);
  const gNow = g(lamC);
  const psiNow = c.psi(lamC);
  const tiltMean = c.dpsi(lamC);
  const atOpt = !pareto && Math.abs(lamC - lamStar) < 0.012 * Math.max(1, lamHi);

  const lamGrid = useMemo(() => Array.from({ length: NS }, (_, i) => (lamHi * i) / (NS - 1)), [lamHi]);
  const psiGrid = useMemo(() => lamGrid.map((l) => (Number.isFinite(c.psi(l)) ? c.psi(l) : NaN)), [lamGrid, c]);
  const lineGrid = useMemo(() => lamGrid.map((l) => l * t), [lamGrid, t]);
  const expGrid = useMemo(() => lamGrid.map((l) => (Number.isFinite(c.psi(l)) ? (-n * (l * t - c.psi(l))) / LN10 : NaN)), [lamGrid, c, t, n]);

  // curva de tasa I(t) completa
  const tGrid = useMemo(() => Array.from({ length: NS }, (_, i) => c.mean + ((c.tRange[1] - c.mean) * i) / (NS - 1)), [c]);
  const IGrid = useMemo(() => tGrid.map((x) => legendre(c, x).I), [tGrid, c]);
  const quad = useMemo(() => tGrid.map((x) => (x - c.mean) ** 2 / (2 * c.variance)), [tGrid, c]);

  useAnimationFrame(
    (_tt, dt) => {
      const step = Math.min(dt, 0.05) * ((c.tRange[1] - c.mean) / 5);
      const nt = t + step;
      if (nt >= c.tRange[1]) {
        setT(c.tRange[1]);
        setSweeping(false);
      } else setT(nt);
    },
    sweeping,
  );

  const changeLaw = (k: LawKey) => {
    const cc = CGF[k];
    setLaw(k);
    setT(cc.tDefault);
    const ls = legendre(cc, cc.tDefault).lam;
    setLam(k === 'pareto' ? 0.5 : Math.round(ls * 0.4 * 100) / 100);
    setSweeping(false);
  };

  const reset = () => {
    changeLaw('bern');
    setN(10);
  };

  /* ---------- panel A ---------- */
  const hA = narrow ? 270 : 340;
  const mA = { l: 40, r: 12, t: 22, b: 36 };
  const yTop = Math.max(lamHi * t, 1) * 1.08;
  const yBot = -0.1 * yTop;
  const sxA = scaleOf(0, lamHi, mA.l, wA - mA.r);
  const syA = scaleOf(yBot, yTop, hA - mA.b, mA.t);
  const xTicksA: Tick[] = linearTicks(0, lamHi, 5);
  const yTicksA: Tick[] = linearTicks(0, yTop, 5);
  const slope = tiltMean;

  /* ---------- panel B ---------- */
  const hB = narrow ? 210 : 160;
  const mB = { l: 44, r: 12, t: 22, b: 34 };
  const eMin = Math.min(-n * I / LN10 * 1.35, -1.2);
  const eMax = 1.2;
  const sxB = scaleOf(0, lamHi, mB.l, wB - mB.r);
  const syB = scaleOf(eMin, eMax, hB - mB.b, mB.t);
  const yTicksB: Tick[] = logTicks(eMin, eMax, Math.max(1, Math.round((eMax - eMin) / 4)));
  const bNow = (-n * gNow) / LN10;

  /* ---------- panel C ---------- */
  const hC = narrow ? 210 : 160;
  const mC = { l: 40, r: 12, t: 22, b: 34 };
  const Imax = Math.max(IGrid[NS - 1], 0.2);
  const sxC = scaleOf(c.mean, c.tRange[1], mC.l, wC - mC.r);
  const syC = scaleOf(0, Imax * 1.1, hC - mC.b, mC.t);
  const xTicksC: Tick[] = linearTicks(c.mean, c.tRange[1], 4);
  const yTicksC: Tick[] = linearTicks(0, Imax * 1.1, 3);
  const upto = tGrid.filter((x) => x <= t);
  const IUpto = IGrid.slice(0, upto.length);

  const fmt = (x: number, d = 3) => (Number.isFinite(x) ? x.toFixed(d).replace('-', '−') : '∞');
  const boundNow = pareto ? Infinity : Math.exp(-n * gNow);
  const boundOpt = pareto ? 1 : Math.exp(-n * I);

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Mueve $\\lambda$ y mira cómo la cota $e^{-n\\,g(\\lambda)}$ (segundo panel) baja y vuelve a subir. El mínimo está donde la tangente de $\\psi$ (discontinua) se hace paralela a la recta $\\lambda t$. Después desliza $t$ o pulsa «Barrer $t$»: la curva del último panel es la función de tasa.", "Move $\\lambda$ and watch the bound $e^{-n\\,g(\\lambda)}$ (second panel) fall and rise again. The minimum occurs where the dashed tangent to $\\psi$ is parallel to $\\lambda t$. Then move $t$ or press “Sweep $t$”: the last panel traces the rate function.")}
      controls={
        <>
          <Select label={tr("Ley de $X$", "Law of $X$")} value={law} options={OPTIONS.map((option) => ({ ...option, label: tr(option.label, globalsEn[option.label] ?? option.label) }))} onChange={changeLaw} />
          <Slider label="$\lambda$" value={lamC} min={0} max={lamHi} step={0.01} onChange={setLam} format={(v) => v.toFixed(2)} color={COL.chernoff} />
          <Slider label={tr("Umbral $t$", "Threshold $t$")} value={t} min={c.tRange[0]} max={c.tRange[1]} step={0.01} onChange={(v) => { setSweeping(false); setT(v); }} format={(v) => v.toFixed(2)} color={COL.cheb} />
          <Slider label={tr("Sumandos $n$", "Summands $n$")} value={n} min={1} max={100} step={1} onChange={setN} format={(v) => String(v)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setLam(Math.round(Math.min(lamStar, lamHi) * 100) / 100)} disabled={pareto}>
              {tr(" Ir al λ* óptimo ", " Go to optimal λ* ")}</Button>
            <Button onClick={() => { setT(c.tRange[0]); setSweeping(true); }} disabled={sweeping}>
              {tr(" Barrer t ", " Sweep t ")}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Separación $g(\\lambda) = \\lambda t - \\psi(\\lambda)$", "Gap $g(\\lambda) = \\lambda t - \\psi(\\lambda)$")} value={pareto ? '−∞' : fmt(gNow)} color={COL.tilt} />
          <Readout label={(locale === 'en' ? `Bound $e^{-n\\,g(\\lambda)}$ for $\\Pr(\\bar X_{${n}} \\ge t)$` : `Cota $e^{-n\\,g(\\lambda)}$ para $\\Pr(\\bar X_{${n}} \\ge t)$`)} value={pareto ? tr("+∞ (vacía)", "+∞ (vacuous)") : sci(boundNow)} emphasis={atOpt} />
          <Readout label={tr("Mejor cota $e^{-nI(t)}$", "Best bound $e^{-nI(t)}$")} value={pareto ? '1' : sci(boundOpt)} color={COL.chernoff} />
          <Readout label={tr("$\\lambda^*$ y $I(t)$", "$\\lambda^*$ and $I(t)$")} value={pareto ? tr("no existe, y 0", "undefined, and 0") : (locale === 'en' ? `${fmt(lamStar)} and ${fmt(I)}` : `${fmt(lamStar)} y ${fmt(I)}`)} />
          <Readout label={tr("Media de la ley inclinada $\\psi'(\\lambda)$", "Tilted-law mean $\\psi'(\\lambda)$")} value={pareto ? '∞' : fmt(tiltMean)} emphasis={atOpt} />
          {atOpt && (
            <Callout tone="good">
              <RichText text={tr("En el óptimo la media inclinada $\\psi'(\\lambda^*)$ coincide con $t$: se inclina la ley hasta que $t$ sea lo típico.", "At the optimum the tilted mean $\\psi'(\\lambda^*)$ equals $t$: tilt the law until $t$ is typical.")} />
            </Callout>
          )}
          {pareto && (
            <Callout tone="warn">
              <RichText text={tr("Para todo $\\lambda > 0$, $\\E[e^{\\lambda X}] = \\infty$: la cota vale $+\\infty$ y $I(t) = 0$. El método de Chernoff no da nada.", "For every $\\lambda > 0$, $\\E[e^{\\lambda X}] = \\infty$: the bound is $+\\infty$ and $I(t) = 0$. Chernoff's method gives nothing.")} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '0.6rem 1.1rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("La cumulante $\\psi(\\lambda)$, la recta $\\lambda t$ y su separación", "Cumulant function $\\psi(\\lambda)$, line $\\lambda t$ and their gap")} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={xTicksA} yTicks={yTicksA} xLabel="λ" ariaLabel={tr("Cumulante, recta y separación", "Cumulant function, line and gap")}>
              {!pareto && <path d={linePath(lamGrid, psiGrid, sxA, syA)} fill="none" stroke={COL.chernoff} strokeWidth={2.6} strokeLinejoin="round" />}
              <path d={linePath(lamGrid, lineGrid, sxA, syA)} fill="none" stroke={COL.cheb} strokeWidth={2.2} />
              {!pareto && (
                <>
                  <line x1={sxA(0)} y1={syA(psiNow - slope * lamC)} x2={sxA(lamHi)} y2={syA(psiNow + slope * (lamHi - lamC))} stroke={COL.chernoff} strokeWidth={1.4} strokeDasharray="5 4" opacity={0.9} />
                  {lamStar > 0 && lamStar <= lamHi && <line x1={sxA(lamStar)} x2={sxA(lamStar)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink-3)" strokeWidth={1.1} strokeDasharray="2 3" />}
                  <line x1={sxA(lamC)} x2={sxA(lamC)} y1={syA(psiNow)} y2={syA(lamC * t)} stroke={COL.tilt} strokeWidth={6} strokeLinecap="round" opacity={0.9} />
                  <circle cx={sxA(lamC)} cy={syA(psiNow)} r={4.5} fill={COL.chernoff} stroke="var(--viz-surface)" strokeWidth={1.5} />
                  <circle cx={sxA(lamC)} cy={syA(lamC * t)} r={4.5} fill={COL.cheb} stroke="var(--viz-surface)" strokeWidth={1.5} />
                </>
              )}
              {pareto && <line x1={sxA(0) + 1} x2={sxA(0) + 1} y1={mA.t} y2={hA - mA.b} stroke={COL.warn} strokeWidth={3} />}
              {c.lamMax !== Infinity && c.lamMax > 0 && <line x1={sxA(c.lamMax)} x2={sxA(c.lamMax)} y1={mA.t} y2={hA - mA.b} stroke={COL.warn} strokeWidth={1.4} strokeDasharray="4 4" />}
              {!pareto && lamStar > 0 && lamStar <= lamHi && (
                <SvgText x={sxA(lamStar) + 5} y={hA - mA.b - 8} color="var(--ink-2)">
                  λ*
                </SvgText>
              )}
              {pareto && (
                <SvgText x={sxA(0) + 10} y={mA.t + 16} color={COL.warn}>
                  {tr(" ψ = +∞ para todo λ > 0 ", " ψ = +∞ for all λ > 0 ")}</SvgText>
              )}
              {c.lamMax !== Infinity && c.lamMax > 0 && (
                <SvgText x={wA - mA.r - 6} y={mA.t + 16} anchor="end" color={COL.warn}>
                  {tr(" ψ = +∞ si λ ≥ 1 (más allá del borde) ", " ψ = +∞ if λ ≥ 1 (beyond boundary) ")}</SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: '$\\psi(\\lambda)$', color: COL.chernoff, kind: 'line' },
                { label: tr("recta $\\lambda t$", "line $\\lambda t$"), color: COL.cheb, kind: 'line' },
                { label: tr("tangente de $\\psi$ en $\\lambda$", "tangent to $\\psi$ at $\\lambda$"), color: COL.chernoff, kind: 'dash' },
                { label: tr("separación $g(\\lambda)$", "gap $g(\\lambda)$"), color: COL.tilt, kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.4rem' }}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={(locale === 'en' ? `Bound $e^{-n g(\\lambda)}$ (logarithmic scale, $n = ${n}$)` : `Cota $e^{-n g(\\lambda)}$ (escala logarítmica, $n = ${n}$)`)} />
            </div>
            <div ref={refB} style={{ minWidth: 0 }}>
              <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicksA} yTicks={yTicksB} xLabel="λ" ariaLabel={tr("Cota de Chernoff en función de lambda", "Chernoff bound as a function of lambda")}>
                <rect x={mB.l} y={mB.t} width={Math.max(0, wB - mB.l - mB.r)} height={Math.max(0, syB(0) - mB.t)} fill="var(--ink-3)" opacity={0.1} />
                {!pareto && (
                  <>
                    <line x1={mB.l} x2={wB - mB.r} y1={syB((-n * I) / LN10)} y2={syB((-n * I) / LN10)} stroke={COL.chernoff} strokeWidth={1.2} strokeDasharray="5 4" />
                    <path d={linePath(lamGrid, expGrid, sxB, syB)} fill="none" stroke={COL.tilt} strokeWidth={2.4} strokeLinejoin="round" />
                    {lamStar <= lamHi && <circle cx={sxB(lamStar)} cy={syB((-n * I) / LN10)} r={4.5} fill="none" stroke={COL.chernoff} strokeWidth={2} />}
                    <circle cx={sxB(lamC)} cy={Math.max(mB.t - 4, Math.min(hB - mB.b + 4, syB(bNow)))} r={4.8} fill={COL.tilt} stroke="var(--viz-surface)" strokeWidth={1.5} />
                  </>
                )}
                <line x1={sxB(lamC)} x2={sxB(lamC)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1} strokeOpacity={0.4} />
                <SvgText x={wB - mB.r - 6} y={mB.t + 14} anchor="end" color="var(--ink-2)" size={10.5}>
                  {pareto ? '' : tr("cota mayor que 1: vacía", "bound above 1: vacuous")}
                </SvgText>
                {pareto && (
                  <SvgText x={mB.l + 8} y={mB.t + 16} color={COL.warn}>
                    {tr(" cota = +∞: fuera de la gráfica ", " bound = +∞: outside the graph ")}</SvgText>
                )}
              </Frame>
            </div>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={tr("Función de tasa $I(t) = \\sup_{\\lambda \\ge 0}\\{\\lambda t - \\psi(\\lambda)\\}$ al deslizar $t$", "Rate function $I(t) = \\sup_{\\lambda \\ge 0}\\{\\lambda t - \\psi(\\lambda)\\}$ as $t$ moves")} />
            </div>
            <div ref={refC} style={{ minWidth: 0 }}>
              <Frame width={wC} height={hC} m={mC} sx={sxC} sy={syC} xTicks={xTicksC} yTicks={yTicksC} xLabel="t" ariaLabel={tr("Función de tasa", "Rate function")}>
                {!pareto && <path d={linePath(tGrid, quad, sxC, syC)} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" />}
                <path d={linePath(tGrid, IGrid, sxC, syC)} fill="none" stroke={COL.chernoff} strokeWidth={1.6} opacity={0.35} />
                <path d={linePath(upto, IUpto, sxC, syC)} fill="none" stroke={COL.chernoff} strokeWidth={2.8} strokeLinejoin="round" />
                <line x1={sxC(t)} x2={sxC(t)} y1={mC.t} y2={hC - mC.b} stroke="var(--ink)" strokeWidth={1} strokeOpacity={0.4} />
                <circle cx={sxC(t)} cy={syC(I)} r={4.8} fill={COL.chernoff} stroke="var(--viz-surface)" strokeWidth={1.5} />
                {pareto && (
                  <SvgText x={mC.l + 8} y={mC.t + 16} color={COL.warn}>
                    {tr(" I(t) = 0 para todo t ", " I(t) = 0 for all t ")}</SvgText>
                )}
              </Frame>
            </div>
            <div style={{ marginTop: '0.3rem' }}>
              <Legend
                items={[
                  { label: '$I(t)$', color: COL.chernoff, kind: 'line' },
                  ...(!pareto ? [{ label: '$(t-\\mu)^2/(2\\sigma^2)$', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
                ]}
              />
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}
