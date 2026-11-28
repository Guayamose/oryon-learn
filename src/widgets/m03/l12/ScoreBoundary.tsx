import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Region,
  Segment,
  Draggable,
  Contours,
  PointMark,
  Select,
  Readout,
  Legend,
  Callout,
  RichText,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, DISTS, moments1, sm1, sm1Minimizers, type DistKey } from './lib';

/*
  Interactivo 5 de m03-l12: la frontera que no se anula.
  Pregunta: ¿cuándo la integración por partes de Hyvärinen cambia el objetivo explícito por uno calculable sin conocer
  el score verdadero, y qué pasa si el término de frontera no se anula?
  Modelo s_θ(x) = θ₁ + θ₂ x. Objetivo explícito J_ESM = ½E[(s − s*)²]; implícito J_ISM = E[s' + s²/2]. La identidad
  J_ESM = J_ISM + C − [p s]_{frontera}, con C = ½E[s*²], se comprueba en vivo. Con soporte ℝ el término se anula y las
  curvas de nivel de los dos objetivos coinciden; con soporte [0, ∞) sobra −p(0) s(0) y el mínimo implícito se desplaza.
*/

const DOMAIN: Record<DistKey, [number, number]> = { mix: [-4.2, 4.2], exp: [-0.6, 5], half: [-0.6, 4.2] };
const LEVELS = [0.08, 0.25, 0.6, 1.2, 2.2, 3.6, 5.6, 8.5];
const T0: Record<DistKey, Vec2> = { mix: [1.2, 0.6], exp: [-0.3, -0.3], half: [0.4, -0.5] };

export default function ScoreBoundary({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [dk, setDk] = useState<DistKey>('mix');
  const [th, setTh] = useState<Vec2>(T0.mix);
  const d = DISTS[dk];
  const m = useMemo(() => moments1(d), [dk]); // eslint-disable-line react-hooks/exhaustive-deps
  const mins = useMemo(() => sm1Minimizers(m), [m]);
  const q = sm1(m, d, th[0], th[1]);
  const dom = DOMAIN[dk];
  const hiPlot = Math.min(d.hi, dom[1]);
  const esmF = useMemo(() => (x: number, y: number) => sm1(m, d, x, y).esm, [m, d]);
  const ismF = useMemo(() => (x: number, y: number) => { const r = sm1(m, d, x, y); return r.ism + r.c; }, [m, d]);
  const boundaryActive = Math.abs(m.pLo) > 1e-6 || Math.abs(m.pHi) > 1e-6;
  const sLo = th[0] + th[1] * d.lo;

  const pick = (k: DistKey) => {
    setDk(k);
    setTh(T0[k]);
  };

  const gap = Math.hypot(mins.esm[0] - mins.ism[0], mins.esm[1] - mins.ism[1]);

  return (
    <Widget
      locale={locale}
      onReset={() => pick('mix')}
      hint={en ? "Drag the blue point in parameter space: it is $\\theta = (\\theta_1, \\theta_2)$. Change distribution and check whether the contour maps agree." : "Arrastra el punto azul del plano de parámetros: es $\\theta = (\\theta_1, \\theta_2)$. Cambia de distribución y mira si los dos mapas de nivel coinciden."}
      controls={
        <Select label={en ? "Data distribution" : "Distribución de los datos"} value={dk} options={(Object.keys(DISTS) as DistKey[]).map((k) => ({ value: k, label: en ? ({ mix: 'Two-Gaussian mixture (support ℝ)', exp: 'Exponential e⁻ˣ on [0, ∞)', half: 'Truncated normal on [0, ∞)' } as const)[k] : DISTS[k].label }))} onChange={pick} />
      }
      readouts={
        <>
          <Readout label={'$J_{\\text{ESM}} = \\tfrac12\\E[(s_\\theta - s^*)^2]$'} value={num(q.esm, 4)} color={ROLE.truth} emphasis />
          <Readout label={'$J_{\\text{ISM}} + C = \\E[s_\\theta\' + \\tfrac12 s_\\theta^2] + C$'} value={num(q.ism + q.c, 4)} color={ROLE.model} emphasis />
          <Readout label={(en ? 'Boundary $[p\\,s_\\theta]$' : 'Frontera $[p\\,s_\\theta]$')} value={num(q.bnd, 4)} />
          <Readout label={'$J_{\\text{ISM}} + C - [p\\,s_\\theta]$'} value={num(q.ism + q.c - q.bnd, 4)} />
          <Readout label={(en ? 'Explicit $\\theta^\\star$' : '$\\theta^\\star$ explícito')} value={`(${num(mins.esm[0], 3)}, ${num(mins.esm[1], 3)})`} color={ROLE.truth} />
          <Readout label={(en ? 'Implicit $\\theta^\\star$' : '$\\theta^\\star$ implícito')} value={`(${num(mins.ism[0], 3)}, ${num(mins.ism[1], 3)})`} color={ROLE.model} />
          <Callout tone={boundaryActive ? 'warn' : 'good'}>
            <RichText
              text={
                boundaryActive
                  ? en ? `The density does not vanish at the support boundary, $p(0) = ${num(m.pLo, 3)}$, so $-p(0)\\,s_\\theta(0)$ remains. The objectives no longer differ by a constant and their minima are ${num(gap, 2)} apart: the implicit objective learns the wrong score.` : `La densidad no se anula en la frontera del soporte, $p(0) = ${num(m.pLo, 3)}$, así que sobra $-p(0)\\,s_\\theta(0)$. Los dos objetivos ya no difieren en una constante y sus mínimos están a distancia ${num(gap, 2)}: el implícito aprende un score equivocado.`
                  : (en ? 'In the tails $p\\,s_\\theta \\to 0$: the boundary term vanishes for all $\\theta$. The objectives differ by the constant $C$, have the same contours and the same minimum.' : 'En las colas $p\\,s_\\theta \\to 0$: el término de frontera es nulo para todo $\\theta$. Los dos objetivos difieren en la constante $C$, tienen las mismas curvas de nivel y el mismo mínimo.')
              }
            />
          </Callout>
        </>
      }
    >
      <Plot x={dom} y={[-3.2, 3.2]} equal={false} height={210} grid="major" xStep={1} yStep={1} margin={{ left: 26, bottom: 22, top: 8, right: 10 }} ariaLabel={en ? "Density, true score and model score" : "Densidad, score verdadero y score del modelo"}>
        <Region f={d.p} a={Math.max(d.lo, dom[0])} b={hiPlot} color={ROLE.u} opacity={0.2} samples={260} />
        <Curve points={Array.from({ length: 261 }, (_, i) => { const x = Math.max(d.lo, dom[0]) + ((hiPlot - Math.max(d.lo, dom[0])) * i) / 260; return [x, d.p(x)] as Vec2; })} color={ROLE.u} width={2.2} />
        <Curve points={Array.from({ length: 241 }, (_, i) => { const x = Math.max(d.lo, dom[0]) + ((hiPlot - Math.max(d.lo, dom[0])) * i) / 240; return [x, d.s(x)] as Vec2; }).filter((p) => Math.abs(p[1]) <= 3.2)} color={ROLE.truth} width={2} dashed />
        <Segment from={[dom[0], th[0] + th[1] * dom[0]]} to={[dom[1], th[0] + th[1] * dom[1]]} color={ROLE.model} width={2.6} />
        {boundaryActive && (
          <>
            <Segment from={[d.lo, -3.2]} to={[d.lo, 3.2]} color="var(--div-pos)" width={1.4} dashed />
            <PointMark at={[d.lo, m.pLo]} color={ROLE.u} r={4.5} />
            <PointMark at={[d.lo, sLo]} color={ROLE.model} r={4.5} />
            <PlotText at={[d.lo, 2.8]} anchor="start" offset={[8, 0]} style={{ fill: 'var(--div-pos)', fontSize: 11 }}>
              {`frontera: p·s = ${num(m.pLo * sLo, 2)}`}
            </PlotText>
          </>
        )}
        <PlotText at={[dom[1] - 0.05, 2.7]} anchor="end" style={{ fontSize: 11, fill: 'var(--viz-1)' }}>
          p(x)
        </PlotText>
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Plot x={[-3, 3]} y={[-3, 3]} ticks={false} grid={false} height={260} xLabel="θ₁" yLabel="θ₂" margin={{ left: 26, bottom: 22, top: 8, right: 8 }} ariaLabel={en ? "Contour maps of both objectives in parameter space" : "Mapas de nivel de los dos objetivos en el plano de parámetros"}>
          <Contours f={esmF} levels={LEVELS} color="var(--ink-3)" width={3.6} resolution={90} />
          <Contours f={ismF} levels={LEVELS} color="var(--viz-2)" width={1.5} resolution={90} />
          <PointMark at={mins.esm} color="var(--ink-2)" r={6} hollow />
          <PointMark at={mins.ism} color="var(--viz-2)" r={6} hollow />
          <Draggable value={th} onChange={(p) => setTh([Math.max(-3, Math.min(3, p[0])), Math.max(-3, Math.min(3, p[1]))])} color={ROLE.u} r={7} name={en ? "Theta parameters" : "Parámetros theta"} snap={0.05} />
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'density $p(x)$' : 'densidad $p(x)$', color: ROLE.u, kind: 'line' },
            { label: en ? 'true score $s^* = (\\log p)\'$' : 'score verdadero $s^* = (\\log p)\'$', color: ROLE.truth, kind: 'dash' },
            { label: en ? 'model $s_\\theta(x) = \\theta_1 + \\theta_2 x$' : 'modelo $s_\\theta(x) = \\theta_1 + \\theta_2 x$', color: ROLE.model, kind: 'line' },
            { label: en ? 'below: contours of $J_{\\text{ESM}}$ (thick gray) and $J_{\\text{ISM}} + C$ (thin orange) in $(\\theta_1, \\theta_2)$; circles: minima' : 'abajo: niveles de $J_{\\text{ESM}}$ (gris grueso) y de $J_{\\text{ISM}} + C$ (naranja fino) en el plano $(\\theta_1, \\theta_2)$; círculos: mínimos', color: 'var(--ink-3)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
