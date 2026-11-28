import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  PointMark,
  Arrow,
  Parametric,
  Label,
  Slider,
  Segmented,
  Readout,
  Callout,
  RichText,
  LineChart,
  Legend,
  Player,
  useStepper,
  useNarrow,
  num,
} from '@/widgets/kit';
import { VR, VR_N, VR_X0, runVR, cloud, vrGap, dist2, sci, thin, clamp, type P2 } from './lib';

/*
  Interactivo 4 de m06-l19: la varianza que se anula.
  Pregunta: ¿por qué SVRG y SAGA convergen linealmente con paso constante y SGD no?
  Mínimos cuadrados con regularización en 2D, suma de n = 40 términos. SGD, SVRG y SAGA usan el mismo paso. Para el
  iterado actual de cada método se dibuja la nube de los n valores posibles de su estimador del gradiente (uno por
  índice i) en el plano de los gradientes: la de SGD conserva su tamaño en el óptimo; la de SVRG (o SAGA) se encoge
  a medida que el punto de referencia se acerca a x*, y el error cae en línea recta en escala logarítmica. El eje x
  cuenta gradientes evaluados (el gradiente completo cuesta n), que es la comparación justa.
*/

const E = 30 * VR_N;
const STRIDE = 4;
const SEED = 2;
/** semiancho de la ventana de gradientes: el menor valor de la lista que contiene la nube de SGD */
const SCALES = [1.5, 2, 2.5, 3, 4, 6, 8, 12, 16, 24, 32, 48];
const scaleFor = (pts: P2[]) => {
  let m = 0;
  for (const p of pts) m = Math.max(m, Math.abs(p[0]), Math.abs(p[1]));
  return SCALES.find((s) => s >= 1.1 * m) ?? SCALES[SCALES.length - 1];
};
const COL = { sgd: 'var(--viz-8)', svrg: 'var(--viz-1)', saga: 'var(--viz-3)', gd: 'var(--ink-2)' };
const LEVELS = [0.02, 0.08, 0.25, 0.6, 1.2, 2.5, 5, 9, 15];

type VrKind = 'svrg' | 'saga';
type Axis = 'passes' | 'iters';

function CloudPlot({ pts, mean, variance, color, title, narrow, G, locale }: { pts: P2[]; mean: P2; variance: number; color: string; title: string; narrow: boolean; G: number; locale: Locale }) {
  const en = locale === 'en';
  const r = Math.sqrt(variance);
  const cl = (p: P2): P2 => [clamp(p[0], -G, G), clamp(p[1], -G, G)];
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem', display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
        <RichText text={title} />
        <span style={{ fontWeight: 400, color: 'var(--ink-3)' }}>{`${en ? 'window' : 'ventana'} ±${num(G, G < 2 ? 1 : 0)}`}</span>
      </div>
      <Plot x={[-G, G]} y={[-G, G]} height={narrow ? 170 : 210} grid="major" xStep={G / 2} yStep={G / 2} ticks={false} ariaLabel={title}>
        <PointMark at={[0, 0]} color="var(--ink-3)" r={2} />
        {r > 0.02 && <Parametric f={(t) => cl([mean[0] + r * Math.cos(t), mean[1] + r * Math.sin(t)])} t={[0, 2 * Math.PI]} color={color} width={1.2} dashed opacity={0.8} />}
        {pts.map((p, i) => (
          <PointMark key={i} at={cl(p)} color={color} r={2.6} />
        ))}
        {Math.hypot(mean[0], mean[1]) > 0.12 && <Arrow to={cl(mean)} color="var(--viz-5)" width={2.2} />}
      </Plot>
    </div>
  );
}

export default function VarianceCollapse({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [etaFrac, setEtaFrac] = useState(0.7);
  const [mFrac, setMFrac] = useState(1);
  const [kind, setKind] = useState<VrKind>('svrg');
  const [axis, setAxis] = useState<Axis>('passes');
  const narrow = useNarrow();
  const eta = etaFrac / VR.Lmax;

  const traces = useMemo(
    () => ({
      sgd: runVR('sgd', eta, mFrac, E, STRIDE, SEED),
      svrg: runVR('svrg', eta, mFrac, E, STRIDE, SEED),
      saga: runVR('saga', eta, mFrac, E, STRIDE, SEED),
      gd: runVR('gd', 1 / VR.Lf, mFrac, E, STRIDE, SEED),
    }),
    [eta, mFrac],
  );

  const total = E / STRIDE + 1;
  const stepper = useStepper(total, { interval: 60, startAtEnd: true });
  const f = Math.min(stepper.step, total - 1);

  const xSgd = traces.sgd.frames[f].x;
  const xVr = traces[kind].frames[f].x;
  const xt = traces.svrg.snap![f];
  const cSgd = cloud('sgd', xSgd);
  const cVr = kind === 'svrg' ? cloud('svrg', xVr, xt) : cloud('saga', xVr, undefined, traces.saga.table![f]);
  const passes = (f * STRIDE) / VR_N;
  const G = scaleFor([...cSgd.pts, ...cVr.pts]);
  const xSvrg = traces.svrg.frames[f].x;
  const lipBound = VR.Lmax * VR.Lmax * dist2(xSvrg, xt);

  const series = (['sgd', 'svrg', 'saga', 'gd'] as const).map((m) => ({
    name: m === 'gd' ? (en ? 'GD (step 1/L)' : 'GD (paso 1/L)') : m.toUpperCase(),
    color: COL[m],
    dashed: m === 'gd',
    points: thin(
      traces[m].frames
        .map((fr) => [axis === 'passes' ? fr.evals / VR_N : fr.iters, dist2(fr.x, VR.xs)] as [number, number])
        .filter(([, v]) => v > 1e-16 && Number.isFinite(v)),
      300,
    ),
  }));
  const maxIter = Math.max(...(['sgd', 'svrg', 'saga', 'gd'] as const).map((m) => traces[m].frames[total - 1].iters));

  const pathOf = (m: 'sgd' | 'svrg' | 'saga') => traces[m].frames.slice(0, f + 1).map((fr) => fr.x);

  const reset = () => {
    setEtaFrac(0.7);
    setMFrac(1);
    setKind('svrg');
    setAxis('passes');
    stepper.setPlaying(false);
    stepper.setStep(total - 1);
  };

  const ratio = cVr.variance / Math.max(cSgd.variance, 1e-30);
  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (axis === 'iters') {
    status = { tone: 'warn', text: (en ? "Counting iterations makes SVRG look better than it is (each iteration evaluates two gradients and each epoch adds a full gradient of $n$ evaluations), while GD spends a full pass per iteration and looks unbeatable. Return to the passes axis for a fair comparison." : 'Contando iteraciones, SVRG parece mejor de lo que es (cada iteración suya evalúa dos gradientes y cada época añade un gradiente completo de $n$ evaluaciones) y GD, que gasta una pasada entera por iteración, parece imbatible. Vuelve al eje de pasadas para la comparación justa.') };
  } else if (passes < 3) {
    status =
      kind === 'svrg'
        ? { tone: 'info', text: (en ? "Immediately after refreshing the reference, $\\vb{x} = \\tilde{\\vb{x}}$ and the SVRG cloud is a single point; it spreads as the iterate moves away. SGD is broad from the start. Play and see what happens near $\\vb{x}^\\star$." : 'Justo después de renovar la referencia, $\\vb{x} = \\tilde{\\vb{x}}$ y la nube de SVRG es un solo punto; se abre a medida que el iterado se separa de la referencia. La de SGD es ancha desde el principio. Reproduce y mira qué pasa al acercarse a $\\vb{x}^\\star$.') }
        : { tone: 'info', text: (en ? "In SAGA each example has its own reference: the point where it was last evaluated. The cloud shrinks as the table fills with gradients computed near the current iterate. SGD is broad from the start." : 'En SAGA cada ejemplo tiene su propia referencia: el punto donde se evaluó por última vez. La nube se encoge a medida que la tabla se llena de gradientes calculados cerca del iterado actual. La de SGD es ancha desde el principio.') };
  } else if (ratio < 1e-3) {
    status = { tone: 'good', text: en ? `The ${kind.toUpperCase()} estimator variance is ${sci(ratio, 2)} times that of SGD. The red cloud never shrinks: at $\\vb{x}^\\star$ it remains $\\frac{1}{n}\\sum_i \\norm{\\grad f_i(\\vb{x}^\\star)}^2$.` : `La varianza del estimador de ${kind.toUpperCase()} es ${sci(ratio, 2)} veces la de SGD. La nube roja no se encoge nunca: en $\\vb{x}^\\star$ sigue siendo $\\frac{1}{n}\\sum_i \\norm{\\grad f_i(\\vb{x}^\\star)}^2$.` };
  } else {
    status = {
      tone: 'info',
      text:
        kind === 'svrg'
          ? (en ? "The SVRG cloud shrinks whenever the reference point $\\tilde{\\vb{x}}$ is refreshed; the SGD cloud does not." : 'La nube de SVRG se encoge cada vez que se renueva el punto de referencia $\\tilde{\\vb{x}}$; la de SGD, no.')
          : (en ? "The SAGA cloud shrinks as its table refreshes with gradients closer to the optimum; the SGD cloud does not." : 'La nube de SAGA se encoge a medida que la tabla se renueva con gradientes cada vez más cercanos al óptimo; la de SGD, no.'),
    };
  }

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Play and watch the two estimator clouds. Change the step and the length of the SVRG inner loop." : "Reproduce y mira las dos nubes de estimadores. Cambia el paso y la longitud del bucle interno de SVRG."}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={() => `${num(passes, 1)} ${en ? 'passes' : 'pasadas'}`} />
          <Slider label={en ? "Step $\\eta$ in units of $1/L_{\\max}$" : "Paso $\\eta$ en unidades de $1/L_{\\max}$"} value={etaFrac} min={0.05} max={1.5} step={0.01} onChange={setEtaFrac} format={(v) => num(v, 2)} color="var(--viz-1)" />
          <Slider label={en ? "SVRG inner loop, $m/n$" : "Bucle interno de SVRG, $m/n$"} value={mFrac} min={0.25} max={4} step={0.25} onChange={setMFrac} format={(v) => `${num(v, 2)}`} />
          <Segmented<VrKind> label={en ? "Right-hand cloud" : "Nube de la derecha"} value={kind} onChange={setKind} options={[{ value: 'svrg', label: 'SVRG' }, { value: 'saga', label: 'SAGA' }]} />
          <Segmented<Axis> label={en ? "Horizontal axis" : "Eje horizontal"} value={axis} onChange={setAxis} options={[{ value: 'passes', label: en ? 'Passes' : 'Pasadas' }, { value: 'iters', label: en ? 'Iterations' : 'Iteraciones' }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "SGD estimator variance" : "Varianza del estimador de SGD"} value={sci(cSgd.variance)} color={COL.sgd} />
          <Readout label={en ? `${kind.toUpperCase()} estimator variance` : `Varianza del estimador de ${kind.toUpperCase()}`} value={sci(cVr.variance)} color={COL[kind]} emphasis />
          {kind === 'svrg' && <Readout label={en ? "Bound $L_{\\max}^2\\norm{\\vb{x} - \\tilde{\\vb{x}}}^2$" : "Cota $L_{\\max}^2\\norm{\\vb{x} - \\tilde{\\vb{x}}}^2$"} value={sci(lipBound)} />}
          <Readout label="$\norm{\vb{x} - \vb{x}^\star}^2$: SGD" value={sci(dist2(xSgd, VR.xs))} color={COL.sgd} />
          <Readout label={`$\\norm{\\vb{x} - \\vb{x}^\\star}^2$: ${kind.toUpperCase()}`} value={sci(dist2(xVr, VR.xs))} color={COL[kind]} />
          <Readout label={en ? "$L_{\\max}$, $\\mu$ and $\\kappa = L_{\\max}/\\mu$" : "$L_{\\max}$, $\\mu$ y $\\kappa = L_{\\max}/\\mu$"} value={`${num(VR.Lmax, 1)}, ${num(VR.mu, 2)} ${en ? 'and' : 'y'} ${num(VR.Lmax / VR.mu, 0)}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={[-3.2, 2.4]} y={[-1.7, 2.5]} height={narrow ? 210 : 250} grid={false} ticks={false} ariaLabel={en ? "Contours of f and SGD, SVRG and SAGA paths" : "Curvas de nivel de f y trayectorias de SGD, SVRG y SAGA"}>
          <Contours f={(a, b) => vrGap([a, b])} levels={LEVELS} color="var(--viz-4)" width={1} />
          <Curve points={pathOf('sgd')} color={COL.sgd} width={1.4} opacity={0.8} />
          <Curve points={pathOf(kind)} color={COL[kind]} width={1.8} />
          <PointMark at={xSgd} color={COL.sgd} r={4.5} />
          <PointMark at={xVr} color={COL[kind]} r={4.5} />
          {kind === 'svrg' && <PointMark at={xt} color={COL.svrg} r={6.5} hollow />}
          <PointMark at={VR.xs} color="var(--ink)" r={3} />
          <Label at={VR.xs} tex="\vb{x}^\star" offset={[8, 16]} color="var(--ink-2)" />
          <PointMark at={VR_X0} color="var(--ink)" r={3.5} hollow />
        </Plot>
        <div style={{ margin: '0.3rem 0 0.4rem' }}>
          <Legend
            items={[
              { label: 'SGD', color: COL.sgd, kind: 'dot' },
              { label: kind === 'svrg' ? (en ? 'SVRG (circle: reference $\\tilde{\\vb{x}}$)' : 'SVRG (círculo: referencia $\\tilde{\\vb{x}}$)') : 'SAGA', color: COL[kind], kind: 'dot' },
              { label: en ? '$\\grad f(\\vb{x})$, the cloud mean' : '$\\grad f(\\vb{x})$, la media de la nube', color: 'var(--viz-5)', kind: 'arrow' },
            ]}
          />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem', minWidth: 0 }}>
        <CloudPlot locale={locale} pts={cSgd.pts} mean={cSgd.mean} variance={cSgd.variance} color={COL.sgd} title={en ? "SGD estimators" : "Estimadores de SGD"} narrow={narrow} G={G} />
        <CloudPlot locale={locale} pts={cVr.pts} mean={cVr.mean} variance={cVr.variance} color={COL[kind]} title={en ? `${kind.toUpperCase()} estimators` : `Estimadores de ${kind.toUpperCase()}`} narrow={narrow} G={G} />
      </div>
      <div style={{ minWidth: 0, marginTop: '0.5rem' }}>
        <LineChart
          height={narrow ? 200 : 220}
          marker={axis === 'passes' ? passes : undefined}
          series={series}
          x={{ label: axis === 'passes' ? (en ? 'gradients evaluated / n (passes)' : 'gradientes evaluados / n (pasadas)') : (en ? 'iterations' : 'iteraciones'), domain: [0, axis === 'passes' ? E / VR_N : maxIter] }}
          y={{ label: '‖x − x*‖²', log: true, domain: [1e-12, 30] }}
        />
      </div>
    </Widget>
  );
}
