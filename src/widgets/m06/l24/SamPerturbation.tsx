import { useCallback, useMemo, useState } from 'react';
import { Widget, Plot, HeatmapImage, Contours, Curve, Arrow, PointMark, Draggable, Slider, Segmented, Button, Readout, Callout, RichText, Legend, Player, useStepper, useThemeTokens, useNarrow, num, type Vec2 } from '@/widgets/kit';
import { A, B, ETA, STEPS, loss, grad, lamMax, ballMax, trajectory, basin, type P2 } from './samfn';
import { ramp, fmtLoss, useMounted, MathCircle, PlotText } from './lib';

/*
  Interactivo 4 de m06-l24: la perturbación de SAM.
  Pregunta: ¿qué gradiente usa SAM y por qué eso lo saca de un mínimo afilado?
  Pérdida 2D (samfn.ts) con un agujero estrecho y algo más profundo en A (λ_max ≈ 20) dentro de un cuenco ancho
  centrado en B (λ_max = 0.9). Con el mismo ruido de minilote, SGD (ρ = 0) y SAM (ρ > 0) parten del mismo punto.
  En el paso k se dibuja la bola de radio ρ alrededor del iterado de SAM, la perturbación de primer orden
  ε̂ = ρ g/‖g‖, el máximo exacto de L en la bola y los dos gradientes: el de SGD, −∇L(w), y el de SAM, −∇L(w + ε̂).
  Se puede colorear el plano con L o con la pérdida de SAM, max_{‖ε‖≤ρ} L(w + ε), cuyo mínimo se desplaza al cuenco
  plano cuando ρ supera el tamaño del agujero.
*/

const FRAME = 5;
const NF = STEPS / FRAME + 1;
const START: P2 = [-0.95, 0.42];
type Field = 'L' | 'sam';

export default function SamPerturbation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [rho, setRho] = useState(0.25);
  const [sigma, setSigma] = useState(1);
  const [seed, setSeed] = useState(2);
  const [w0, setW0] = useState<P2>(START);
  const [field, setField] = useState<Field>('L');
  const tk = useThemeTokens();
  const narrow = useNarrow();
  const mounted = useMounted();
  const stepper = useStepper(NF, { interval: 30 });

  // trayectorias solo en el cliente (evita discrepancias de coma flotante entre servidor y navegador)
  const trajSGD = useMemo(() => (mounted ? trajectory(w0, 0, sigma, seed) : [w0]), [mounted, w0, sigma, seed]);
  const trajSAM = useMemo(() => (mounted ? trajectory(w0, rho, sigma, seed) : [w0]), [mounted, w0, rho, sigma, seed]);
  const stats = useMemo(() => {
    if (!mounted) return null;
    let sam = 0;
    let sgd = 0;
    for (let s = 1; s <= 20; s++) {
      const a = trajectory(w0, rho, sigma, 100 + s);
      const b = trajectory(w0, 0, sigma, 100 + s);
      if (basin(a[a.length - 1]) === 'B') sam++;
      if (basin(b[b.length - 1]) === 'B') sgd++;
    }
    return { sam, sgd };
  }, [mounted, w0, rho, sigma]);

  const k = Math.min(stepper.step * FRAME, trajSAM.length - 1);
  const w = trajSAM[k];
  const g = grad(w[0], w[1]);
  const gn = Math.hypot(g[0], g[1]) || 1;
  const eps: Vec2 = [(rho * g[0]) / gn, (rho * g[1]) / gn];
  const wp: Vec2 = [w[0] + eps[0], w[1] + eps[1]];
  const gs = grad(wp[0], wp[1]);
  const bm = rho > 0 ? ballMax(w[0], w[1], rho, 72, 4) : { val: loss(w[0], w[1]), at: w as P2 };
  const angle = rho > 0 ? (Math.acos(Math.max(-1, Math.min(1, ((bm.at[0] - w[0]) * eps[0] + (bm.at[1] - w[1]) * eps[1]) / (Math.hypot(bm.at[0] - w[0], bm.at[1] - w[1]) * rho || 1)))) * 180) / Math.PI : 0;
  const arrowLen = 0.38;
  const unit = (v: P2): Vec2 => {
    const n = Math.hypot(v[0], v[1]) || 1;
    return [(-v[0] / n) * arrowLen, (-v[1] / n) * arrowLen];
  };
  const a1 = unit(g);
  const a2 = unit(gs);

  const endSGD = trajSGD[trajSGD.length - 1];
  const endSAM = trajSAM[trajSAM.length - 1];
  const name = (b: 'A' | 'B' | '?') => (b === 'A' ? (en ? 'sharp (A)' : 'afilado (A)') : b === 'B' ? (en ? 'flat (B)' : 'plano (B)') : (en ? 'stuck on ridge' : 'atrapado en la cresta'));

  const fSam = useCallback((x: number, y: number) => ballMax(x, y, rho, 20, 2).val, [rho]);
  const fField = field === 'L' ? loss : fSam;
  const stops = useMemo(() => [...tk.seq].reverse().slice(0, 6), [tk.seq]);
  const color = useCallback((v: number) => ramp(stops, (v + 0.05) / 0.95), [stops]);
  const levels = useMemo(() => [-0.03, 0.02, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8], []);

  const statusEn = (() => {
    if (!mounted) return null;
    const bs = basin(endSAM);
    if (rho === 0) return { tone: 'info' as const, text: 'With $\\rho = 0$, SAM is SGD: the trajectories coincide. Increase $\\rho$.' };
    if (bs === 'B' && basin(endSGD) === 'A') return { tone: 'good' as const, text: `With the same noise, SGD stays in the hole ($\\lambda_{\\max} = ${num(lamMax(endSGD[0], endSGD[1]), 1)}$) and SAM ends in the wide bowl ($\\lambda_{\\max} = ${num(lamMax(endSAM[0], endSAM[1]), 2)}$), even though the loss there is larger.` };
    if (bs === '?') return { tone: 'warn' as const, text: 'SAM escaped the hole but oscillates at its edge: the normalized perturbation repeatedly crosses the ridge. It remains near a saddle of $L$, which SAM dynamics can turn into an attractor (Kim et al., 2023). More noise breaks this.' };
    if (bs === 'A') return { tone: 'info' as const, text: 'SAM stayed in the hole: with small $\\rho$ the ball fits inside and SAM sees a region almost as curved as SGD does; with little noise the perturbation is also insufficient to escape. Try $\\rho = 0.25$ and $\\sigma = 1$.' };
    return { tone: 'info' as const, text: 'Both trajectories end in the wide bowl: here noise alone was enough to remove SGD from the hole.' };
  })();
  const status = (() => {
    if (!mounted) return null;
    const bs = basin(endSAM);
    if (rho === 0) return { tone: 'info' as const, text: 'Con $\\rho = 0$, SAM es SGD: las dos trayectorias coinciden. Sube $\\rho$.' };
    if (bs === 'B' && basin(endSGD) === 'A') return { tone: 'good' as const, text: `Con el mismo ruido, SGD se queda en el agujero ($\\lambda_{\\max} = ${num(lamMax(endSGD[0], endSGD[1]), 1)}$) y SAM acaba en el cuenco ancho ($\\lambda_{\\max} = ${num(lamMax(endSAM[0], endSAM[1]), 2)}$), aunque allí la pérdida es mayor.` };
    if (bs === '?') return { tone: 'warn' as const, text: 'SAM ha salido del agujero pero se ha quedado oscilando en su borde: la perturbación normalizada cruza la cresta una y otra vez. Se queda cerca de un punto de silla de $L$, que la dinámica de SAM puede convertir en atractor (Kim et al., 2023). Más ruido lo rompe.' };
    if (bs === 'A') return { tone: 'info' as const, text: 'SAM se ha quedado en el agujero: con $\\rho$ pequeño la bola cabe dentro y SAM ve una región casi tan curva como la de SGD; con poco ruido, la perturbación tampoco basta para salir. Prueba $\\rho = 0.25$ y $\\sigma = 1$.' };
    return { tone: 'info' as const, text: 'Las dos trayectorias acaban en el cuenco ancho: aquí el propio ruido ha bastado para sacar a SGD del agujero.' };
  })();

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setRho(0.25);
        setSigma(1);
        setSeed(2);
        setW0(START);
        setField('L');
        stepper.reset();
      }}
      hint={en ? "Press play to follow the SAM trajectory; each step shows the ball of radius $\\rho$, the perturbation $\\hat{\\vb{\\varepsilon}}$ and both gradients. Drag the starting point." : "Pulsa reproducir para recorrer la trayectoria de SAM; en cada paso ves la bola de radio $\\rho$, la perturbación $\\hat{\\vb{\\varepsilon}}$ y los dos gradientes. Arrastra el punto de partida."}
      controls={
        <>
          <Slider label={en ? "Radius $\\rho$" : "Radio $\\rho$"} value={rho} min={0} max={0.4} step={0.01} onChange={setRho} format={(v) => num(v, 2)} color="var(--viz-5)" />
          <Slider label={en ? "Minibatch noise $\\sigma$" : "Ruido del minilote $\\sigma$"} value={sigma} min={0} max={2} step={0.05} onChange={setSigma} format={(v) => num(v, 2)} />
          <Segmented<Field> label={en ? "Plane color" : "Color del plano"} value={field} onChange={setField} options={[{ value: 'L', label: '$L(\\vb{w})$' }, { value: 'sam', label: '$\\max_{\\norm{\\vb{\\varepsilon}} \\le \\rho} L$' }]} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another noise seed' : 'Otra semilla de ruido'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Step $k$" : "Paso $k$"} value={String(k)} />
          <Readout label="$L(\vb{w}_k)$" value={fmtLoss(loss(w[0], w[1]))} />
          <Readout label={en ? "$L(\\vb{w}_k + \\hat{\\vb{\\varepsilon}})$, first order" : "$L(\\vb{w}_k + \\hat{\\vb{\\varepsilon}})$, primer orden"} value={fmtLoss(loss(wp[0], wp[1]))} color="var(--viz-5)" />
          <Readout label="$\max_{\norm{\vb{\varepsilon}} \le \rho} L(\vb{w}_k + \vb{\varepsilon})$" value={fmtLoss(bm.val)} />
          <Readout label={en ? "Angle between $\\hat{\\vb{\\varepsilon}}$ and the exact maximizer" : "Ángulo entre $\\hat{\\vb{\\varepsilon}}$ y el maximizador exacto"} value={`${num(angle, 1)}°`} />
          <Readout label={en ? "SGD endpoint" : "Final de SGD"} value={mounted ? name(basin(endSGD)) : '…'} color="var(--viz-2)" />
          <Readout label={en ? "SAM endpoint" : "Final de SAM"} value={mounted ? name(basin(endSAM)) : '…'} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Ending in flat basin across 20 seeds" : "En 20 semillas acaban en el plano"} value={stats ? `SAM ${stats.sam}, SGD ${stats.sgd}` : '…'} />
          {(en ? statusEn : status) && (
            <Callout tone={(en ? statusEn : status)!.tone}>
              <RichText text={(en ? statusEn : status)!.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-1.9, 1.9]} y={[-1.35, 1.45]} height={narrow ? 300 : 400} grid={false} ticks={!narrow} xStep={0.5} yStep={0.5} ariaLabel={en ? "2D loss with sharp and flat minima, SGD and SAM trajectories and perturbation ball" : "Pérdida 2D con un mínimo afilado y otro plano, trayectorias de SGD y SAM y la bola de perturbación"}>
        {mounted && <HeatmapImage f={fField} color={color} resolution={narrow ? 90 : 120} />}
        <Contours f={fField} levels={levels} color="var(--viz-surface)" width={0.8} resolution={narrow ? 70 : 90} />
        <Curve points={trajSGD.filter((_, i) => i % 2 === 0)} color="var(--viz-2)" width={1.5} opacity={0.9} />
        <Curve points={trajSAM.filter((_, i) => i % 2 === 0 && i <= k)} color="var(--viz-1)" width={1.75} />
        <Curve points={trajSAM.filter((_, i) => i % 2 === 0 && i >= k)} color="var(--viz-1)" width={1} opacity={0.35} />
        <PointMark at={A} color="var(--ink)" r={3.5} />
        <PointMark at={B} color="var(--ink)" r={3.5} />
        <PlotText at={A} offset={[0, -36]}>{en ? 'A, sharp' : 'A, afilado'}</PlotText>
        <PlotText at={B} offset={[0, 18]}>{en ? 'B, flat' : 'B, plano'}</PlotText>
        {rho > 0 && <MathCircle center={w as Vec2} r={rho} color="var(--viz-5)" width={1.5} fill="var(--viz-5)" fillOpacity={0.1} />}
        {rho > 0 && <Arrow from={w as Vec2} to={wp} color="var(--viz-5)" width={2} />}
        {rho > 0 && <PointMark at={bm.at as Vec2} color="var(--viz-8)" r={4.5} hollow />}
        <Arrow from={w as Vec2} to={[w[0] + a1[0], w[1] + a1[1]]} color="var(--viz-2)" width={2.25} />
        {rho > 0 && <Arrow from={w as Vec2} to={[w[0] + a2[0], w[1] + a2[1]]} color="var(--viz-1)" width={2.25} />}
        <Draggable
          value={w0}
          onChange={(p) => {
            setW0([Math.max(-1.8, Math.min(1.8, p[0])), Math.max(-1.25, Math.min(1.35, p[1]))]);
            stepper.reset();
          }}
          color="var(--ink-2)"
          r={6}
          name={en ? "starting point" : "punto de partida"}
        />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${Math.min(s * FRAME, STEPS)} ${en ? 'of' : 'de'} ${STEPS}`} />
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'SGD and its direction $-\\nabla L(\\vb{w})$' : 'SGD y su dirección $-\\nabla L(\\vb{w})$', color: 'var(--viz-2)', kind: 'arrow' },
            { label: en ? 'SAM and its direction $-\\nabla L(\\vb{w} + \\hat{\\vb{\\varepsilon}})$' : 'SAM y su dirección $-\\nabla L(\\vb{w} + \\hat{\\vb{\\varepsilon}})$', color: 'var(--viz-1)', kind: 'arrow' },
            { label: en ? 'ball of radius $\\rho$ and $\\hat{\\vb{\\varepsilon}} = \\rho\\,\\vb{g}/\\norm{\\vb{g}}$' : 'bola de radio $\\rho$ y $\\hat{\\vb{\\varepsilon}} = \\rho\\,\\vb{g}/\\norm{\\vb{g}}$', color: 'var(--viz-5)', kind: 'arrow' },
            { label: en ? 'exact maximum in the ball' : 'máximo exacto en la bola', color: 'var(--viz-8)', kind: 'dot' },
          ]}
        />
        <div style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.2rem' }}>
          <RichText text={`$\\eta = ${ETA}$, ${STEPS} ${en ? 'steps; sharp minimum' : 'pasos; mínimo afilado'}: $L = -0.043$, $\\lambda_{\\max} \\approx 20$; ${en ? 'flat minimum' : 'mínimo plano'}: $L = 0$, $\\lambda_{\\max} = 0.9$.`} />
        </div>
      </div>
    </Widget>
  );
}
