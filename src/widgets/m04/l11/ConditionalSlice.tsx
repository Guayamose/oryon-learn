import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useCallback, useMemo, useState } from 'react';
import { Widget, Plot, HeatmapImage, Curve, Polygon, Segment, PointMark, Draggable, Slider, Segmented, Toggle, Readout, Legend, Callout, RichText, ROLE, useThemeTokens, type Vec2 } from '@/widgets/kit';
import { phi, mixColors, EdgeTicks, PlotText, panelTitle, cols, useNarrow, num, clamp } from './lib';

/**
 * Interactivo 1 de m04-l11: cortar y renormalizar.
 * Pregunta: ¿qué es exactamente f(y | x₀)? Una conjunta se dibuja como mapa de calor; una recta vertical x = x₀ la corta
 * y el panel lateral muestra el corte tal cual (su área es f_X(x₀)) y renormalizado (área 1). Cuatro familias con la misma
 * marginal de X cambian por completo la forma de la condicional: media, dispersión y número de modas.
 */

type Fam = 'gauss' | 'banana' | 'funnel' | 'cross';

const YLO = -3.2;
const YHI = 4.4;
const SD_BANANA = 0.5;
const SD_CROSS = 0.35;

const FAMS: { key: Fam; label: string; slider: string; min: number; max: number; init: number; step: number }[] = [
  { key: 'gauss', label: 'Correlada', slider: 'Correlación $\\rho$', min: -0.95, max: 0.95, init: 0.8, step: 0.05 },
  { key: 'banana', label: 'Banana', slider: 'Curvatura $a$', min: 0, max: 0.8, init: 0.5, step: 0.05 },
  { key: 'funnel', label: 'Embudo', slider: 'Heterocedasticidad $c$', min: 0, max: 0.7, init: 0.45, step: 0.05 },
  { key: 'cross', label: 'Cruz', slider: 'Separación $c$', min: 0, max: 1.2, init: 0.8, step: 0.05 },
];

const normPdf = (y: number, m: number, s: number) => phi((y - m) / s) / s;

/** f(y | x) de cada familia (X ~ N(0, 1) en todas). */
function condPdf(fam: Fam, p: number, x: number, y: number): number {
  switch (fam) {
    case 'gauss':
      return normPdf(y, p * x, Math.sqrt(Math.max(1 - p * p, 1e-4)));
    case 'banana':
      return normPdf(y, p * (x * x - 1), SD_BANANA);
    case 'funnel':
      return normPdf(y, 0, 0.35 * Math.exp(p * x));
    default:
      return 0.5 * normPdf(y, p * x, SD_CROSS) + 0.5 * normPdf(y, -p * x, SD_CROSS);
  }
}

/** E[Y | X = x] exacta de cada familia. */
function condMean(fam: Fam, p: number, x: number): number {
  return fam === 'gauss' ? p * x : fam === 'banana' ? p * (x * x - 1) : 0;
}
/** Desviación típica condicional exacta. */
function condSd(fam: Fam, p: number, x: number): number {
  switch (fam) {
    case 'gauss':
      return Math.sqrt(Math.max(1 - p * p, 1e-4));
    case 'banana':
      return SD_BANANA;
    case 'funnel':
      return 0.35 * Math.exp(p * x);
    default:
      return Math.sqrt(SD_CROSS * SD_CROSS + p * p * x * x);
  }
}

const GN = 720; // paso 0.025: el embudo llega a σ ≈ 0.046 en x₀ = −2.9
const G0 = -8;
const G1 = 10;
const GDY = (G1 - G0) / GN;
const I1 = Math.round((1 - G0) / GDY); // índice del nodo y = 1
/** Pesos de la regla del trapecio para ∫_1^∞ en la malla común (medio peso en y = 1). */
const tailWeight = (i: number) => (i > I1 ? GDY : i === I1 ? GDY / 2 : 0);

export default function ConditionalSlice({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const tok = useThemeTokens();
  const [fam, setFam] = useState<Fam>('gauss');
  const [pars, setPars] = useState<Record<Fam, number>>({ gauss: 0.8, banana: 0.5, funnel: 0.45, cross: 0.8 });
  const [x0, setX0] = useState(1.2);
  const [showMean, setShowMean] = useState(true);
  const [showUnnorm, setShowUnnorm] = useState(true);

  const info = FAMS.find((f) => f.key === fam)!;
  const p = pars[fam];

  // marginal de Y por cuadratura en x (trapecios sobre N(0,1))
  const marg = useMemo(() => {
    const ys = Array.from({ length: GN + 1 }, (_, i) => G0 + i * GDY);
    const NX = 121;
    const xs = Array.from({ length: NX }, (_, i) => -5 + (10 * i) / (NX - 1));
    const wx = xs.map((x) => phi(x) * (10 / (NX - 1)));
    const f = ys.map((y) => xs.reduce((s, x, i) => s + wx[i] * condPdf(fam, p, x, y), 0));
    let tail = 0;
    ys.forEach((_, i) => {
      tail += tailWeight(i) * f[i];
    });
    return { ys, f, tail, fmax: Math.max(...f.filter((_, i) => ys[i] >= YLO && ys[i] <= YHI)) };
  }, [fam, p]);

  // el corte en x0
  const cut = useMemo(() => {
    const fx = phi(x0);
    const ys = marg.ys;
    const cond = ys.map((y) => condPdf(fam, p, x0, y));
    let mass = 0;
    let m1 = 0;
    let m2 = 0;
    let tail = 0;
    cond.forEach((c, i) => {
      mass += c * GDY;
      m1 += c * ys[i] * GDY;
      m2 += c * ys[i] * ys[i] * GDY;
      tail += tailWeight(i) * c;
    });
    const mean = m1 / mass;
    const sd = Math.sqrt(Math.max(0, m2 / mass - mean * mean));
    // modas: máximos locales apreciables dentro de la ventana dibujada
    const inWin = ys.map((y, i) => ({ y, c: cond[i] })).filter((o) => o.y >= YLO && o.y <= YHI);
    const cmax = Math.max(...inWin.map((o) => o.c));
    let modes = 0;
    for (let i = 1; i < inWin.length - 1; i++) if (inWin[i].c > inWin[i - 1].c && inWin[i].c >= inWin[i + 1].c && inWin[i].c > 0.12 * cmax) modes++;
    return { fx, cond, mean, sd, modes: Math.max(modes, 1), tail: tail / mass, cmax: cmax / mass };
  }, [fam, p, x0, marg]);

  // curvas del panel lateral, en coordenadas (densidad, y)
  const slicePts = useMemo(() => {
    const out: { sl: Vec2[]; norm: Vec2[]; marg: Vec2[] } = { sl: [], norm: [], marg: [] };
    const mass = cutMass(cut.cond);
    marg.ys.forEach((y, i) => {
      if (y < YLO || y > YHI) return;
      out.sl.push([phi(x0) * cut.cond[i], y]);
      out.norm.push([cut.cond[i] / mass, y]);
      out.marg.push([marg.f[i], y]);
    });
    return out;
  }, [marg, cut, x0]);

  // curva de medias condicionales y banda ±σ(x) en el mapa de calor
  const meanCurve = useMemo(() => {
    const xs = Array.from({ length: 121 }, (_, i) => -3 + (6 * i) / 120);
    return {
      m: xs.map((x) => [x, condMean(fam, p, x)] as Vec2),
      up: xs.map((x) => [x, condMean(fam, p, x) + condSd(fam, p, x)] as Vec2),
      lo: xs.map((x) => [x, condMean(fam, p, x) - condSd(fam, p, x)] as Vec2),
    };
  }, [fam, p]);

  // el mapa de calor
  const fJoint = useCallback((x: number, y: number) => phi(x) * condPdf(fam, p, x, y), [fam, p]);
  const jmax = useMemo(() => {
    let m = 0;
    for (let i = 0; i <= 60; i++)
      for (let j = 0; j <= 80; j++) m = Math.max(m, fJoint(-3 + (6 * i) / 60, YLO + ((YHI - YLO) * j) / 80));
    return m;
  }, [fJoint]);
  const heatColor = useCallback((v: number) => mixColors(tok.surface, tok.seq[5], Math.pow(Math.min(1, v / jmax), 0.6)), [tok, jmax]);

  const dmax = Math.max(cut.cmax, marg.fmax) * 1.12;
  const H = narrow ? 270 : 330;
  const handle = useCallback((v: Vec2): Vec2 => [clamp(v[0], -2.9, 2.9), YHI - 0.45], []);
  const mean = cut.mean;

  const note = (() => {
    if (fam === 'cross') return { tone: 'warn' as const, text: (en ? "The conditional mean is $0$ for every $x$, yet far from the origin the conditional has **two modes**: the mean describes a value $Y$ almost never takes." : 'La media condicional vale $0$ para todo $x$ y, sin embargo, lejos del origen la condicional tiene **dos modas**: la media describe un valor que $Y$ casi nunca toma.') };
    if (fam === 'funnel') return { tone: 'info' as const, text: (en ? "The conditional mean is always $0$. What changes with $x$ is **dispersion**: a regression looking only at $\\E[Y \\given X]$ treats this family as independent." : 'La media condicional es siempre $0$. Lo que cambia con $x$ es la **dispersión**: una regresión que solo mire $\\E[Y \\given X]$ ve esta familia como independiente.') };
    if (fam === 'banana') return { tone: 'info' as const, text: (en ? "There is strong dependence, but the conditional is the same at $x$ and $-x$: the linear correlation of $X$ with $Y$ is zero." : 'Hay una dependencia fuerte, pero con $x$ y $-x$ la condicional es la misma: la correlación lineal de $X$ con $Y$ es cero.') };
    return { tone: 'info' as const, text: (en ? "With a joint Gaussian, the conditional is another Gaussian: the mean shifts to $\\rho x_0$ and variance drops to $1 - \\rho^2$, independently of $x_0$." : 'Con una conjunta gaussiana, la condicional es otra gaussiana: la media se desplaza a $\\rho x_0$ y la varianza baja a $1 - \\rho^2$, sin depender de $x_0$.') };
  })();

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setFam('gauss');
        setPars({ gauss: 0.8, banana: 0.5, funnel: 0.45, cross: 0.8 });
        setX0(1.2);
        setShowMean(true);
        setShowUnnorm(true);
      }}
      hint={en ? "Drag the orange line (or touch the map) to move $x_0$. On the right, see the unnormalized and renormalized slices; change family to see the conditional change shape." : "Arrastra la línea naranja (o toca el mapa) para mover $x_0$. A la derecha, el corte sin normalizar y renormalizado; cambia de familia para ver cómo se deforma la condicional."}
      controls={
        <>
          <Segmented label={en ? "Joint law" : "Conjunta"} value={fam} options={FAMS.map((f) => ({ value: f.key, label: en ? ({ gauss: "Correlated", banana: "Banana", funnel: "Funnel", cross: "Cross" } as Record<Fam, string>)[f.key] : f.label }))} onChange={setFam} />
          <Slider label={en ? ({ gauss: "Correlation $\\rho$", banana: "Curvature $a$", funnel: "Heteroscedasticity $c$", cross: "Separation $c$" } as Record<Fam, string>)[fam] : info.slider} value={p} min={info.min} max={info.max} step={info.step} onChange={(v) => setPars((s) => ({ ...s, [fam]: v }))} />
          <Slider label={en ? "Slice $x_0$" : "Corte $x_0$"} value={x0} min={-2.9} max={2.9} step={0.05} onChange={setX0} color={ROLE.e1} />
          <Toggle label={en ? "Curve $\\E[Y \\given X = x]$ and band $\\pm\\sigma$" : "Curva $\\E[Y \\given X = x]$ y banda $\\pm\\sigma$"} checked={showMean} onChange={setShowMean} />
          <Toggle label={en ? "Unnormalized slice" : "Corte sin normalizar"} checked={showUnnorm} onChange={setShowUnnorm} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Slice area, $f_X(x_0)$" : "Área del corte, $f_X(x_0)$"} value={num(cut.fx, 4)} color={ROLE.e1} emphasis />
          <Readout label="$\E[Y \given X = x_0]$" value={num(mean, 3)} color={ROLE.w} />
          <Readout label="$\mathrm{sd}(Y \given X = x_0)$" value={num(cut.sd, 3)} />
          <Readout label={en ? "Modes of $f(y \\given x_0)$" : "Modas de $f(y \\given x_0)$"} value={String(cut.modes)} />
          <Readout label={en ? "$\\Pr(Y > 1 \\given X = x_0)$ versus $\\Pr(Y > 1)$" : "$\\Pr(Y > 1 \\given X = x_0)$ frente a $\\Pr(Y > 1)$"} value={`${num(cut.tail, 3)} / ${num(marg.tail, 3)}`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={cols(narrow, 'minmax(0, 1.5fr) minmax(0, 1fr)')}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Joint density $f(x, y)$ (stronger color means higher density)" : "Conjunta $f(x, y)$ (color más intenso, más densidad)"} />
          </div>
          <Plot x={[-3, 3]} y={[YLO, YHI]} equal={false} height={H} grid={false} axes={false} ticks={false} onClick={(q) => setX0(clamp(q[0], -2.9, 2.9))} ariaLabel={en ? "Heat map of joint density with line x = x0" : "Mapa de calor de la densidad conjunta con la recta x = x0"}>
            <HeatmapImage f={fJoint} color={heatColor} resolution={narrow ? 110 : 150} />
            {showMean && <Curve points={meanCurve.up} color={ROLE.truth} width={1.2} dashed opacity={0.8} />}
            {showMean && <Curve points={meanCurve.lo} color={ROLE.truth} width={1.2} dashed opacity={0.8} />}
            {showMean && <Curve points={meanCurve.m} color={ROLE.w} width={2.5} />}
            <Segment from={[x0, YLO]} to={[x0, YHI]} color={ROLE.e1} width={2.5} />
            <Segment from={[x0, mean - cut.sd]} to={[x0, mean + cut.sd]} color={ROLE.w} width={5} opacity={0.9} />
            <PointMark at={[x0, mean]} color={ROLE.w} r={4.5} />
            <Draggable value={[x0, YHI - 0.45]} onChange={(v) => setX0(v[0])} color={ROLE.e1} r={7} constrain={handle} name={en ? "Slice x0" : "Corte x0"} snap={0.05} />
            <EdgeTicks xTicks={[-2, -1, 0, 1, 2]} yTicks={[-2, -1, 0, 1, 2, 3, 4]} fmt={(v) => num(v, 0)} />
            <PlotText at={[2.95, YLO + 0.62]} anchor="end" offset={[0, -6]}>
              x
            </PlotText>
            <PlotText at={[-2.55, YHI - 0.25]} anchor="start">
              y
            </PlotText>
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "What $Y$ sees at slice $x = x_0$" : "Lo que ve $Y$ en el corte $x = x_0$"} />
          </div>
          <Plot x={[0, dmax]} y={[YLO, YHI]} equal={false} height={H} grid="major" axes={false} ticks={false} xStep={dmax} yStep={1} ariaLabel={en ? "Unnormalized slice, renormalized conditional and marginal of Y" : "Corte sin normalizar, condicional renormalizada y marginal de Y"}>
            <Curve points={slicePts.marg} color={ROLE.truth} width={1.6} dashed opacity={0.85} />
            {showUnnorm && <Curve points={slicePts.sl} color={ROLE.e1} width={2} dashed />}
            <Polygon points={slicePts.norm} fill={ROLE.e1} fillOpacity={0.16} />
            <Curve points={slicePts.norm} color={ROLE.e1} width={3} />
            <Segment from={[0, mean]} to={[dmax, mean]} color={ROLE.w} width={1.6} />
            <PlotText at={[dmax * 0.97, YHI - 0.3]} anchor="end">{en ? "density" : "\n              densidad\n            "}</PlotText>
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: (en ? "unnormalized slice $f(x_0, y)$" : 'corte $f(x_0, y)$ sin normalizar'), color: ROLE.e1, kind: 'dash' },
            { label: (en ? "conditional $f(y \\given x_0)$" : 'condicional $f(y \\given x_0)$'), color: ROLE.e1, kind: 'line' },
            { label: 'marginal $f_Y(y)$', color: ROLE.truth, kind: 'dash' },
            { label: '$\\E[Y \\given X = x]$', color: ROLE.w, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}

/** Masa de una densidad muestreada en la malla común (regla del rectángulo). */
function cutMass(c: number[]): number {
  let s = 0;
  for (const v of c) s += v * GDY;
  return s;
}
