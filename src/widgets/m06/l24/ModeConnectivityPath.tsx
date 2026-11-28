import { useCallback, useMemo, useState } from 'react';
import { Widget, Plot, HeatmapImage, Contours, Curve, Segment, PointMark, Draggable, LineChart, Segmented, Button, Readout, Callout, RichText, useThemeTokens, useNarrow, num, type Vec2 } from '@/widgets/kit';
import { MODE } from './modeData';
import { bilinear, ramp, fmtLoss, useMounted, PlotText } from './lib';

/*
  Interactivo 3 de m06-l24: caminos entre soluciones.
  Pregunta: dos redes entrenadas desde semillas distintas, ¿están separadas por una montaña o unidas por un valle?
  Datos precalculados (modeData.ts): dos MLP 2-32-32-3 (1251 parámetros) en espirales, una curva de Bézier cuadrática
  entrenada como en Garipov et al. (2018) y la pérdida de entrenamiento en el plano que contiene A, B y el punto de
  control entrenado C. El lector arrastra su propio punto de control P y compara la barrera del segmento recto, la de
  la curva entrenada y la de la suya. Con «B permutado» se usa la copia de B con las neuronas reordenadas para
  parecerse a A (weight matching, Ainsworth et al., 2023): la misma función, y el segmento recto ya casi no tiene barrera.
*/

type Which = 'raw' | 'perm';
const LEVELS = [0.07, 0.1, 0.15, 0.2, 0.3, 0.45, 0.7, 1, 1.5, 2.5, 4];
const TS = Array.from({ length: 51 }, (_, i) => i / 50);
const bez = (P: Vec2, t: number): Vec2 => [2 * t * (1 - t) * P[0] + t * t, 2 * t * (1 - t) * P[1]];

function barrier(L: number[], LA: number, LB: number) {
  let b = -Infinity;
  let at = 0;
  L.forEach((v, i) => {
    const t = TS[i];
    const d = v - ((1 - t) * LA + t * LB);
    if (d > b) {
      b = d;
      at = t;
    }
  });
  return { b, at };
}

export default function ModeConnectivityPath({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [which, setWhich] = useState<Which>('raw');
  const [P, setP] = useState<Vec2>([0.5, 0]);
  const tk = useThemeTokens();
  const narrow = useNarrow();
  const mounted = useMounted();

  const D = MODE[which];
  const u1 = D.u0 + (D.nu - 1) * D.h;
  const v1 = D.v0 + (D.nv - 1) * D.h;
  const fL = useCallback((u: number, v: number) => bilinear(D.Z, D.nu, D.nv, D.u0, D.v0, D.h, D.h, u, v), [D]);
  const fLog = useCallback((u: number, v: number) => Math.log10(Math.max(1e-3, fL(u, v))), [fL]);
  const stops = useMemo(() => [...tk.seq].reverse().slice(0, 6), [tk.seq]);
  const color = useCallback((v: number) => ramp(stops, (v - Math.log10(0.05)) / (Math.log10(1.5) - Math.log10(0.05))), [stops]);

  const C: Vec2 = [D.C[0], D.C[1]];
  const userPath = useMemo(() => TS.map((t) => bez(P, t)), [P]);
  const userL = useMemo(() => userPath.map(([u, v]) => fL(u, v)), [userPath, fL]);
  const optPath = useMemo(() => TS.map((t) => bez(C, t)), [C[0], C[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const LA = MODE.LA;
  const LB = D.LB;
  const bLin = barrier([...D.lin], LA, LB);
  const bOpt = barrier([...D.cur], LA, LB);
  const bUser = barrier(userL, LA, LB);

  const clampP = (p: Vec2): Vec2 => [Math.min(u1 - 0.02, Math.max(D.u0 + 0.02, p[0])), Math.min(v1 - 0.02, Math.max(D.v0 + 0.02, p[1]))];

  const statusEn = (() => {
    if (which === 'perm')
      return { tone: 'good' as const, text: `Permuted B computes exactly the same function as B, but its hidden neurons are reordered to align with A. The straight segment’s barrier falls from ${num(MODE.raw.lin.reduce((m, v, i) => Math.max(m, v - ((1 - TS[i]) * LA + TS[i] * MODE.raw.LB)), -1), 3)} to ${num(bLin.b, 3)}: much of the mountain came from a symmetry.` };
    if (bUser.b < bLin.b * 0.25) return { tone: 'good' as const, text: `Your path lowers the barrier from ${num(bLin.b, 3)} to ${num(bUser.b, 3)}: both solutions lie in the same valley, which is curved.` };
    return { tone: 'info' as const, text: 'The straight segment between A and B crosses a mountain. Drag control point P to curve the path and find the valley.' };
  })();
  const status = (() => {
    if (which === 'perm')
      return { tone: 'good' as const, text: `B permutado calcula exactamente la misma función que B, pero con sus neuronas ocultas reordenadas para alinearse con las de A. El segmento recto pasa de una barrera de ${num(MODE.raw.lin.reduce((m, v, i) => Math.max(m, v - ((1 - TS[i]) * LA + TS[i] * MODE.raw.LB)), -1), 3)} a ${num(bLin.b, 3)}: buena parte de la montaña era una simetría.` };
    if (bUser.b < bLin.b * 0.25) return { tone: 'good' as const, text: `Tu camino baja la barrera de ${num(bLin.b, 3)} a ${num(bUser.b, 3)}: las dos soluciones están en el mismo valle, solo que el valle es curvo.` };
    return { tone: 'info' as const, text: 'El segmento recto entre A y B cruza una montaña. Arrastra el punto de control P para curvar el camino y busca el valle.' };
  })();

  const h = narrow ? 280 : 340;
  const yMax = Math.max(0.3, Math.min(3, Math.max(...D.lin, ...userL) * 1.1));

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setWhich('raw');
        setP([0.5, 0]);
      }}
      hint={en ? "Drag control point $P$: the path is the Bézier curve $\\varphi(t) = (1-t)^2 A + 2t(1-t) P + t^2 B$. Below is the loss along each path." : "Arrastra el punto de control $P$: el camino es la curva de Bézier $\\varphi(t) = (1-t)^2 A + 2t(1-t) P + t^2 B$. Abajo, la pérdida a lo largo de cada camino."}
      controls={
        <>
          <Segmented<Which>
            label={en ? "Second solution" : "Segunda solución"}
            value={which}
            onChange={(w) => {
              setWhich(w);
              setP([0.5, 0]);
            }}
            options={[
              { value: 'raw', label: en ? 'Original B' : 'B tal cual' },
              { value: 'perm', label: en ? 'Permuted B' : 'B permutado' },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setP(C)}>{en ? 'P at optimum' : 'P en el óptimo'}</Button>
            <Button onClick={() => setP([0.5, 0])}>{en ? 'Straight segment' : 'Segmento recto'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Segment barrier" : "Barrera del segmento"} value={num(bLin.b, 3)} color="var(--ink-2)" />
          <Readout label={en ? "Trained curve barrier" : "Barrera de la curva entrenada"} value={num(bOpt.b, 3)} color="var(--viz-3)" />
          <Readout label={en ? "Your curve barrier" : "Barrera de tu curva"} value={num(bUser.b, 3)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Test at $t = 1/2$: line / curve" : "Test en $t = 1/2$: recta / curva"} value={`${num(100 * D.accMidLin, 1)} / ${num(100 * D.accMidCur, 1)} %`} />
          <Readout label={en ? "Test of A / B" : "Test de A / B"} value={`${num(100 * MODE.accA, 1)} / ${num(100 * D.accB, 1)} %`} />
          <Readout label="$\norm{B - A}_2$" value={num(D.scale, 1)} />
          <Callout tone={(en ? statusEn : status).tone}>
            <RichText text={(en ? statusEn : status).text} />
          </Callout>
        </>
      }
    >
      <Plot x={[D.u0, u1]} y={[D.v0, v1]} height={h} grid={false} ticks={false} axes={false} ariaLabel={en ? "Training loss in the plane containing both solutions and the control point" : "Pérdida de entrenamiento en el plano que contiene las dos soluciones y el punto de control"}>
        {mounted && <HeatmapImage f={fLog} color={color} resolution={130} />}
        <Contours f={fL} levels={LEVELS} color="var(--viz-surface)" width={0.8} resolution={100} />
        <Segment from={[0, 0]} to={[1, 0]} color="var(--ink-2)" width={2} dashed />
        <Curve points={optPath} color="var(--viz-3)" width={2.5} />
        <Curve points={userPath} color="var(--viz-1)" width={3} />
        <Segment from={[0, 0]} to={P} color="var(--viz-1)" width={1} dashed opacity={0.6} />
        <Segment from={[1, 0]} to={P} color="var(--viz-1)" width={1} dashed opacity={0.6} />
        <PointMark at={C} color="var(--viz-3)" r={5} hollow />
        <PointMark at={[0, 0]} color="var(--viz-8)" r={6} />
        <PointMark at={[1, 0]} color="var(--viz-8)" r={6} />
        <PlotText at={[0, 0]} offset={[-16, 0]} anchor="end">A</PlotText>
        <PlotText at={[1, 0]} offset={[16, 0]} anchor="start">{which === 'perm' ? 'B′' : 'B'}</PlotText>
        <Draggable value={P} onChange={(p) => setP(clampP(p))} constrain={clampP} color="var(--viz-1)" r={7} label="P" labelOffset={[10, -14]} name={en ? "curve control point" : "punto de control de la curva"} />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <LineChart
          series={[
            { name: en ? 'straight segment' : 'segmento recto', points: D.lin.map((v, i) => [TS[i], v] as [number, number]), color: 'var(--ink-2)', dashed: true },
            { name: en ? 'trained curve (control $C$)' : 'curva entrenada (control $C$)', points: D.cur.map((v, i) => [TS[i], v] as [number, number]), color: 'var(--viz-3)' },
            { name: en ? 'your curve (control $P$)' : 'tu curva (control $P$)', points: userL.map((v, i) => [TS[i], Math.min(yMax, v)] as [number, number]), color: 'var(--viz-1)' },
          ]}
          x={{ label: 't', domain: [0, 1] }}
          y={{ label: en ? 'loss' : 'pérdida', domain: [0, yMax], format: (v) => (v === 0 ? '0' : String(Number(v.toPrecision(2)))) }}
          height={200}
          endDots={false}
        />
      </div>
    </Widget>
  );
}
