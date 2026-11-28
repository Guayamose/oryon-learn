import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, Slider, Toggle, Button, Readout, Legend, Callout, RichText, ROLE, rng, type Vec2 } from '@/widgets/kit';
import { phi, EdgeTicks, PointCloud, PlotText, panelTitle, cols, useNarrow, num } from './lib';

/**
 * Interactivo 5 de m04-l11: «Y = X» no es un suceso, es muchos.
 * Pregunta: si (X, Y) son normales independientes, ¿cómo se distribuye X dado que Y = X? Se condiciona en dos aproximaciones
 * del mismo suceso de probabilidad cero: una franja de ancho constante, |Y − X| < ε, y una cuña, |Y/X − 1| < ε (que se
 * ensancha con |x|). Al estrechar ε, cada una converge a una ley distinta: N(0, 1/2) frente a la densidad |x| e^{−x²}.
 */

const NS = 60000;
const BINS = 24;
const LIM = 3;

const stepCurve = (counts: number[], total: number): Vec2[] => {
  const w = (2 * LIM) / BINS;
  const pts: Vec2[] = [];
  counts.forEach((c, i) => {
    const d = total > 0 ? c / (total * w) : 0;
    pts.push([-LIM + i * w, d], [-LIM + (i + 1) * w, d]);
  });
  return pts;
};

export default function BorelBand({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [eps, setEps] = useState(0.35);
  const [showStrip, setShowStrip] = useState(true);
  const [showWedge, setShowWedge] = useState(true);
  const [seed, setSeed] = useState(2);

  const base = useMemo(() => {
    const g = rng(seed);
    const x = new Float64Array(NS);
    const y = new Float64Array(NS);
    for (let i = 0; i < NS; i++) {
      x[i] = g.normal();
      y[i] = g.normal();
    }
    return { x, y };
  }, [seed]);

  const res = useMemo(() => {
    const cA = new Array(BINS).fill(0);
    const cB = new Array(BINS).fill(0);
    const ptsA: Vec2[] = [];
    const ptsB: Vec2[] = [];
    let nA = 0;
    let nB = 0;
    let sA = 0;
    let sB = 0;
    let nearA = 0;
    let nearB = 0;
    const bin = (x: number) => Math.min(BINS - 1, Math.max(0, Math.floor(((x + LIM) / (2 * LIM)) * BINS)));
    for (let i = 0; i < NS; i++) {
      const x = base.x[i];
      const d = Math.abs(base.y[i] - x);
      if (Math.abs(x) <= LIM) {
        if (d < eps) {
          cA[bin(x)]++;
          if (ptsA.length < 900) ptsA.push([x, base.y[i]]);
        }
        if (d < eps * Math.abs(x)) {
          cB[bin(x)]++;
          if (ptsB.length < 900) ptsB.push([x, base.y[i]]);
        }
      }
      if (d < eps) {
        nA++;
        sA += Math.abs(x);
        if (Math.abs(x) < 0.25) nearA++;
      }
      if (d < eps * Math.abs(x)) {
        nB++;
        sB += Math.abs(x);
        if (Math.abs(x) < 0.25) nearB++;
      }
    }
    return { cA, cB, ptsA, ptsB, nA, nB, eA: sA / Math.max(nA, 1), eB: sB / Math.max(nB, 1), nearA: nearA / Math.max(nA, 1), nearB: nearB / Math.max(nB, 1) };
  }, [base, eps]);

  const histA = useMemo(() => stepCurve(res.cA, res.nA), [res]);
  const histB = useMemo(() => stepCurve(res.cB, res.nB), [res]);
  const limA = useMemo(() => Array.from({ length: 121 }, (_, i) => -3 + i * 0.05).map((x) => [x, phi(x * Math.SQRT2) * Math.SQRT2] as Vec2), []);
  const limB = useMemo(() => Array.from({ length: 121 }, (_, i) => -3 + i * 0.05).map((x) => [x, Math.abs(x) * Math.exp(-x * x)] as Vec2), []);

  const stripPoly: Vec2[] = [[-LIM, -LIM - eps], [LIM, LIM - eps], [LIM, LIM + eps], [-LIM, -LIM + eps]];
  const wedgeA: Vec2[] = [[0, 0], [LIM, LIM * (1 - eps)], [LIM, LIM * (1 + eps)]];
  const wedgeB: Vec2[] = [[0, 0], [-LIM, -LIM * (1 - eps)], [-LIM, -LIM * (1 + eps)]];
  const H = narrow ? 260 : 320;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setEps(0.35);
        setShowStrip(true);
        setShowWedge(true);
        setSeed(2);
      }}
      hint={en ? "Narrow $\\varepsilon$: both approximations approach the diagonal, but their $x$ histograms differ. The band gives a bell; the wedge, admitting more farther from the origin, gives a density with a gap at $0$." : "Estrecha $\\varepsilon$: las dos aproximaciones se pegan a la diagonal, pero sus histogramas de $x$ no se parecen. La franja da una campana; la cuña, que deja pasar más cuanto más lejos del origen, da una densidad con un hueco en $0$."}
      controls={
        <>
          <Slider label={en ? "Width $\\varepsilon$" : "Anchura $\\varepsilon$"} value={eps} min={0.03} max={0.6} step={0.01} onChange={setEps} />
          <Toggle label={en ? "Band $\\abs{Y - X} < \\varepsilon$" : "Franja $\\abs{Y - X} < \\varepsilon$"} checked={showStrip} onChange={setShowStrip} />
          <Toggle label={en ? "Wedge $\\abs{Y/X - 1} < \\varepsilon$" : "Cuña $\\abs{Y/X - 1} < \\varepsilon$"} checked={showWedge} onChange={setShowWedge} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New sample" : "Nueva muestra"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Points in the band / wedge" : "Puntos en la franja / en la cuña"} value={`${res.nA} / ${res.nB}`} />
          <Readout label={en ? "$\\E\\abs{X}$ in the band (limit $0.564$)" : "$\\E\\abs{X}$ en la franja (límite $0.564$)"} value={num(res.eA, 3)} color={ROLE.u} emphasis />
          <Readout label={en ? "$\\E\\abs{X}$ in the wedge (limit $0.886$)" : "$\\E\\abs{X}$ en la cuña (límite $0.886$)"} value={num(res.eB, 3)} color={ROLE.e1} emphasis />
          <Readout label={en ? "$\\Pr(\\abs{X} < 0.25)$ in band / wedge (limits $0.276$ / $0.061$)" : "$\\Pr(\\abs{X} < 0.25)$ en franja / cuña (límites $0.276$ / $0.061$)"} value={`${num(res.nearA, 3)} / ${num(res.nearB, 3)}`} />
          <Callout tone="warn">
            <RichText text={en ? "It is the same event, $\\{Y = X\\}$, yet two reasonable approximations give **different** limiting laws. Probability conditioned on a null event is determined by the partition (the variable) used to enclose it." : "Es el mismo suceso, $\\{Y = X\\}$, y dos aproximaciones razonables dan leyes límite **distintas**. La probabilidad condicionada a un suceso nulo no está definida por el suceso, sino por la partición (la variable) que se usa para acotarlo."} />
          </Callout>
        </>
      }
    >
      <div style={cols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Two ways to approach the diagonal $y = x$" : "Dos maneras de acercarse a la diagonal $y = x$"} />
          </div>
          <Plot x={[-LIM, LIM]} y={[-LIM, LIM]} equal height={H} grid="major" xStep={1} yStep={1} ariaLabel={en ? "Samples in the band and wedge around the diagonal" : "Muestras en la franja y en la cuña alrededor de la diagonal"}>
            {showStrip && <Polygon points={stripPoly} fill={ROLE.u} fillOpacity={0.12} stroke={ROLE.u} width={1.3} />}
            {showWedge && <Polygon points={wedgeA} fill={ROLE.e1} fillOpacity={0.12} stroke={ROLE.e1} width={1.3} />}
            {showWedge && <Polygon points={wedgeB} fill={ROLE.e1} fillOpacity={0.12} stroke={ROLE.e1} width={1.3} />}
            {showStrip && <PointCloud points={res.ptsA} color={ROLE.u} r={2} opacity={0.55} />}
            {showWedge && <PointCloud points={res.ptsB} color={ROLE.e1} r={2} opacity={0.55} />}
            <PlotText at={[-LIM + 0.1, LIM - 0.25]} anchor="start">
              (X, Y) iid N(0, 1)
            </PlotText>
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Law of $X$ within each region versus its limit as $\\varepsilon \\to 0$" : "Ley de $X$ dentro de cada región, frente a su límite cuando $\\varepsilon \\to 0$"} />
          </div>
          <Plot x={[-LIM, LIM]} y={[-0.07, 0.95]} equal={false} height={H} grid="major" axes={false} ticks={false} xStep={1} yStep={0.2} ariaLabel={en ? "Histograms of x in the band and wedge with their limiting densities" : "Histogramas de x en la franja y en la cuña con sus densidades límite"}>
            <EdgeTicks xTicks={[-2, -1, 0, 1, 2]} yTicks={[0.2, 0.4, 0.6, 0.8]} fmt={(v) => num(v, v % 1 === 0 ? 0 : 1)} />
            {showStrip && <Curve points={histA} color={ROLE.u} width={2} />}
            {showWedge && <Curve points={histB} color={ROLE.e1} width={2} />}
            {showStrip && <Curve points={limA} color={ROLE.u} width={2} dashed opacity={0.9} />}
            {showWedge && <Curve points={limB} color={ROLE.e1} width={2} dashed opacity={0.9} />}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: (en ? "band and its histogram" : 'franja y su histograma'), color: ROLE.u, kind: 'line' },
            { label: (en ? "band limit: $\\mathrm{N}(0, 1/2)$" : 'límite de la franja: $\\mathrm{N}(0, 1/2)$'), color: ROLE.u, kind: 'dash' },
            { label: (en ? "wedge and its histogram" : 'cuña y su histograma'), color: ROLE.e1, kind: 'line' },
            { label: (en ? "wedge limit: $\\abs{x}\\,e^{-x^2}$" : 'límite de la cuña: $\\abs{x}\\,e^{-x^2}$'), color: ROLE.e1, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
