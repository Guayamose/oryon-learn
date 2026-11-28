import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Polygon,
  Segment,
  Draggable,
  Slider,
  Toggle,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  useNarrow,
  usePlot,
  num,
  r2,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, softmax, smoothMax, logGrid, powTick, texSci } from './lib';

/*
  Interactivo 3 de m03-l13: temperatura de softmax.
  Pregunta: ¿en qué sentido τ·logsumexp(z/τ) es un máximo, y qué tiene que ver softmax con él?
  El lector arrastra cinco logits y mueve la temperatura τ (escala logarítmica). Izquierda: los logits, el máximo
  (discontinuo) y el máximo suave τ·LSE(z/τ) (magenta) dentro de la banda [máx, máx + τ log n]. Derecha: softmax(z/τ),
  que es exactamente el gradiente del máximo suave (los puntos son el gradiente por diferencias finitas). Abajo, el
  hueco LSE_τ − máx frente a τ en log-log: nunca supera τ log n, se anula exponencialmente si el máximo es único y
  tiende a τ log k si k logits empatan en el máximo. Un logit puede enmascararse con −∞ (probabilidad exactamente 0).
*/

const N = 5;
const START = [2.0, 1.2, 0.3, -0.8, 1.7];
const PRESETS: Record<string, number[]> = {
  general: START,
  tie: [2.0, 2.0, 0.4, -1.0, 1.0],
  equal: [1.0, 1.0, 1.0, 1.0, 1.0],
  extreme: [3.5, -3.5, 0.0, -2.0, 3.0],
};
const ZLIM = 3.8;
const TAU_MIN = -2;
const TAU_MAX = 1.5;

/** banda horizontal entre y0 e y1 que ocupa todo el ancho del plano */
function HBand({ y0, y1, fill, opacity }: { y0: number; y1: number; fill: string; opacity: number }) {
  const { sy, width } = usePlot();
  const a = r2(Math.max(0, Math.min(sy(y0), sy(y1))));
  const b = r2(Math.max(sy(y0), sy(y1)));
  return <rect x={0} y={a} width={r2(width)} height={r2(Math.max(0, b - a))} fill={fill} fillOpacity={opacity} />;
}

/** puntos pequeños (gradiente numérico) */
function Dots({ pts }: { pts: Vec2[] }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map(([x, y], i) => (
        <circle key={i} cx={r2(sx(x))} cy={r2(sy(y))} r={3.5} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={1.5} />
      ))}
    </g>
  );
}

const bar = (i: number, h: number, w = 0.32): Vec2[] => [
  [i - w, 0],
  [i + w, 0],
  [i + w, h],
  [i - w, h],
];

export default function SoftmaxTemperature({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [z, setZ] = useState<number[]>(START);
  const [lt, setLt] = useState(0);
  const [mask, setMask] = useState(false);
  const narrow = useNarrow();
  const tau = 10 ** lt;

  const zEff = mask ? [...z.slice(0, N - 1), -Infinity] : z;
  const p = softmax(zEff, tau);
  const M = Math.max(...zEff);
  const S = smoothMax(zEff, tau);
  const gap = Math.max(0, S - M); // ≥ 0 en exacto; el redondeo puede dar −1e−16
  const bound = tau * Math.log(N);
  const ties = zEff.filter((v) => Math.abs(v - M) < 1e-9).length;
  const H = -p.reduce((s, q) => s + (q > 0 ? q * Math.log(q) : 0), 0);
  const variational = p.reduce((s, q, i) => s + (q > 0 ? q * zEff[i] : 0), 0) + tau * H;

  // gradiente por diferencias centradas del máximo suave
  const grad = zEff.map((v, i) => {
    if (!Number.isFinite(v)) return 0;
    const h = 1e-5 * Math.max(1, tau);
    const up = zEff.slice();
    const dn = zEff.slice();
    up[i] = v + h;
    dn[i] = v - h;
    return (smoothMax(up, tau) - smoothMax(dn, tau)) / (2 * h);
  });
  const gradErr = Math.max(...grad.map((g, i) => Math.abs(g - p[i])));

  const curve = useMemo(() => {
    const gapPts: [number, number][] = [];
    const bPts: [number, number][] = [];
    const tiePts: [number, number][] = [];
    for (const t of logGrid(10 ** TAU_MIN, 10 ** TAU_MAX, 140)) {
      const g = smoothMax(zEff, t) - M;
      if (g > 1e-6) gapPts.push([t, g]);
      bPts.push([t, t * Math.log(N)]);
      if (ties > 1) tiePts.push([t, t * Math.log(ties)]);
    }
    return { gapPts, bPts, tiePts };
  }, [zEff.join(','), ties]); // eslint-disable-line react-hooks/exhaustive-deps

  const setPreset = (k: string) => setZ(PRESETS[k].slice());
  const plotH = narrow ? 190 : 215;
  const yTopBand = Math.min(ZLIM + 0.2, M + bound);

  const status =
    tau < 0.05 && ties === 1
      ? { tone: 'info' as const, text: (en ? 'Temperature near zero: softmax is nearly one-hot and the smooth maximum agrees with the maximum to many digits (the gap decays as $e^{-\\Delta/\\tau}$, where $\\Delta$ is the distance to the second logit).' : 'Temperatura casi cero: softmax es prácticamente one-hot y el máximo suave coincide con el máximo hasta muchas cifras (el hueco decae como $e^{-\\Delta/\\tau}$, con $\\Delta$ la distancia al segundo logit).') }
      : ties > 1 && tau < 0.3
        ? { tone: 'warn' as const, text: en ? `There are ${ties} logits tied for the maximum: softmax divides mass equally among them and the gap tends to $\\tau\\log ${ties}$, not to zero faster.` : `Hay ${ties} logits empatados en el máximo: softmax reparte la masa a partes iguales entre ellos y el hueco tiende a $\\tau\\log ${ties}$, no a cero más deprisa.` }
        : tau > 5
          ? { tone: 'info' as const, text: (en ? 'High temperature: softmax approaches the uniform distribution $1/n$ and $\\tau\\,\\mathrm{LSE}(\\vb{z}/\\tau) - \\tau\\log n \\to \\bar z$, the mean of the logits. The gap to the bound tends to $\\max\\vb{z} - \\bar z$, increasingly small relative to $\\tau\\log n$.' : 'Temperatura alta: softmax se acerca a la uniforme $1/n$ y $\\tau\\,\\mathrm{LSE}(\\vb{z}/\\tau) - \\tau\\log n \\to \\bar z$, la media de los logits. El hueco con la cota tiende a $\\max\\vb{z} - \\bar z$, cada vez más pequeño frente a $\\tau\\log n$.') }
          : { tone: 'good' as const, text: `$\\max \\vb{z} = ${num(M, 3)} \\le ${num(S, 3)} \\le ${num(M + bound, 3)} = \\max \\vb{z} + \\tau\\log ${N}$.` };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setZ(START.slice());
        setLt(0);
        setMask(false);
      }}
      hint={en ? "Drag the logits and lower $\\tau$. Try a tie: what does the gap approach?" : "Arrastra los logits y baja $\\tau$. Prueba el empate: ¿a qué tiende el hueco?"}
      controls={
        <div style={{ gridColumn: '1 / -1', minWidth: 0, display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem 2rem', alignItems: 'center' }}>
          <div style={{ minWidth: 0 }}>
            <Slider label={en ? "Temperature $\\tau$" : "Temperatura $\\tau$"} value={lt} min={TAU_MIN} max={TAU_MAX} step={0.01} onChange={setLt} format={(v) => (10 ** v < 1 ? num(10 ** v, 3) : num(10 ** v, 2))} color={ROLE.w} />
            <Toggle label={en ? "Mask $z_5$ with $-\\infty$" : "Enmascarar $z_5$ con $-\\infty$"} checked={mask} onChange={setMask} />
          </div>
          <div style={{ minWidth: 0, display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignContent: 'center' }}>
            <Button onClick={() => setPreset('general')}>{en ? 'General' : 'Generales'}</Button>
            <Button onClick={() => setPreset('tie')}>{en ? 'Two-way tie' : 'Empate doble'}</Button>
            <Button onClick={() => setPreset('equal')}>{en ? 'All equal' : 'Todos iguales'}</Button>
            <Button onClick={() => setPreset('extreme')}>{en ? 'Extremes' : 'Extremos'}</Button>
          </div>
        </div>
      }
      readouts={
        <div style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.3rem 2rem' }}>
            <Readout label={en ? "Smooth maximum $\\tau\\,\\mathrm{LSE}(\\vb{z}/\\tau)$" : "Máximo suave $\\tau\\,\\mathrm{LSE}(\\vb{z}/\\tau)$"} value={num(S, 4)} color={ROLE.w} emphasis />
            <Readout label={en ? "Gap and bound $\\tau\\log n$" : "Hueco y cota $\\tau\\log n$"} value={`${texSci(gap, 2)} \\le ${bound.toFixed(3)}`} tex />
            <Readout label={en ? "Entropy $H(\\vb{p})$ (nats)" : "Entropía $H(\\vb{p})$ (nats)"} value={`${num(H, 3)} ${en ? 'of' : 'de'} ${num(Math.log(N), 3)}`} />
            <Readout label="$\langle\vb{p}, \vb{z}\rangle + \tau H(\vb{p})$" value={num(variational, 4)} />
          </div>
          <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.8rem', color: 'var(--ink-3)', margin: '0.1rem 0 0.2rem' }}>
            <RichText text={`${en ? 'Finite-difference gradient versus softmax' : 'Gradiente por diferencias finitas frente a softmax'}: $\\max_i |\\partial_i - p_i| = ${gradErr < 1e-12 ? '0' : gradErr.toExponential(1).replace('e', '\\cdot 10^{') + '}'}$.`} />
          </div>
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </div>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
            <RichText text={en ? "Logits $z_i$ (drag them), maximum and smooth maximum" : "Logits $z_i$ (arrástralos), máximo y máximo suave"} />
          </div>
          <Plot x={[0.4, N + 0.6]} y={[-ZLIM - 0.2, ZLIM + 0.2]} equal={false} height={plotH} grid="major" xStep={1} yStep={1} margin={{ left: 26, right: 8, top: 6, bottom: 20 }} ariaLabel={en ? "Draggable logits with maximum and smooth maximum" : "Logits arrastrables con el máximo y el máximo suave"}>
            <HBand y0={M} y1={yTopBand} fill={ROLE.w} opacity={0.1} />
            {zEff.map((v, i) =>
              Number.isFinite(v) ? (
                <Polygon key={i} points={bar(i + 1, v)} fill={ROLE.u} fillOpacity={0.28} stroke={ROLE.u} width={1.25} />
              ) : (
                <g key={i}>
                  <Polygon points={bar(i + 1, -ZLIM - 0.2)} fill="var(--ink-3)" fillOpacity={0.15} stroke="var(--ink-3)" width={1} />
                  <PlotText at={[i + 1, -ZLIM + 0.4]}>−∞</PlotText>
                </g>
              ),
            )}
            <Segment from={[0.4, M]} to={[N + 0.6, M]} color="var(--ink-2)" width={1.5} dashed />
            <Segment from={[0.4, S]} to={[N + 0.6, S]} color={ROLE.w} width={2.25} />
            {M + bound < ZLIM + 0.2 && <Segment from={[0.4, M + bound]} to={[N + 0.6, M + bound]} color={ROLE.w} width={1} dashed opacity={0.7} />}
            <PlotText at={[N + 0.6, Math.min(S, ZLIM - 0.1)]} anchor="end" offset={[-4, -9]} color={ROLE.w}>
              τ·LSE
            </PlotText>
            {z.map((v, i) =>
              mask && i === N - 1 ? null : (
                <Draggable
                  key={i}
                  value={[i + 1, v]}
                  onChange={(q) => setZ((old) => old.map((o, j) => (j === i ? Math.round(Math.max(-ZLIM, Math.min(ZLIM, q[1])) * 20) / 20 : o)))}
                  constrain={(q) => [i + 1, Math.max(-ZLIM, Math.min(ZLIM, q[1]))]}
                  color={ROLE.u}
                  r={6.5}
                  name={`logit z${i + 1}`}
                />
              ),
            )}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
            <RichText text="$\mathrm{softmax}(\vb{z}/\tau) = \nabla_{\vb{z}}\,\tau\,\mathrm{LSE}(\vb{z}/\tau)$" />
          </div>
          <Plot x={[0.4, N + 0.6]} y={[-0.06, 1.12]} equal={false} height={plotH} grid="major" xStep={1} yStep={0.25} margin={{ left: 30, right: 8, top: 6, bottom: 20 }} ariaLabel={en ? "Softmax probabilities and numerical gradient" : "Probabilidades softmax y gradiente numérico"}>
            <Segment from={[0.4, 1 / N]} to={[N + 0.6, 1 / N]} color="var(--ink-3)" width={1} dashed />
            {p.map((q, i) => (
              <g key={i}>
                <Polygon points={bar(i + 1, q)} fill={ROLE.w} fillOpacity={0.3} stroke={ROLE.w} width={1.25} />
                <PlotText at={[i + 1, q]} offset={[0, -10]}>{num(q, q < 0.01 && q > 0 ? 3 : 2)}</PlotText>
              </g>
            ))}
            <Dots pts={grad.map((g, i) => [i + 1, g] as Vec2)} />
            <PlotText at={[0.4, 1 / N]} anchor="start" offset={[2, -8]} style={{ fontWeight: 500, fontSize: 10.5 }}>
              1/n
            </PlotText>
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? "Gap $\\tau\\,\\mathrm{LSE}(\\vb{z}/\\tau) - \\max\\vb{z}$ versus $\\tau$" : "Hueco $\\tau\\,\\mathrm{LSE}(\\vb{z}/\\tau) - \\max\\vb{z}$ frente a $\\tau$"} />
        </div>
        <LineChart
          height={narrow ? 210 : 220}
          series={[
            { name: en ? 'gap' : 'hueco', points: curve.gapPts, color: ROLE.w },
            { name: en ? 'bound τ log n' : 'cota τ log n', points: curve.bPts, color: 'var(--ink-3)', dashed: true },
            ...(ties > 1 ? [{ name: `τ log ${ties} (${en ? 'tie' : 'empate'})`, points: curve.tiePts, color: ROLE.e2, dashed: true }] : []),
          ]}
          x={{ label: 'τ', domain: [10 ** TAU_MIN, 10 ** TAU_MAX], log: true }}
          y={{ log: true, domain: [1e-6, 100], format: powTick }}
          marker={tau}
          endDots={false}
        />
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: 'logits', color: ROLE.u, kind: 'area' },
            { label: '$\\max\\vb{z}$', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'smooth maximum and band $[\\max, \\max + \\tau\\log n]$' : 'máximo suave y banda $[\\max, \\max + \\tau\\log n]$', color: ROLE.w, kind: 'line' },
            { label: en ? 'numerical gradient' : 'gradiente numérico', color: 'var(--ink)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}

