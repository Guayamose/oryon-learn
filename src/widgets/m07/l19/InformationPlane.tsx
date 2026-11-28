import { useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Slider, Select, Segmented, Readout, Legend, Callout, RichText, Player, useStepper, useNarrow, num, VIZ, type Vec2 } from '@/widgets/kit';
import { PLANE, PLANE_HY, type PlaneEstimator } from './planeData';
import { PlotText } from './lib';

/*
  Interactivo 2 de m07-l19: el plano de información y sus artefactos.
  Pregunta: la «fase de compresión» del plano de información, ¿es una propiedad de la red o del estimador?
  Trayectorias precalculadas (planeData.ts) de las cinco capas ocultas de una red 12-10-7-5-4-3-2 entrenada con
  tanh o con ReLU en una tarea de 12 bits (las 4096 entradas). El lector elige activación y estimador (binning con
  8, 30 o 100 intervalos, ruido gaussiano añadido con σ = 0.1 o 0.01, o el conteo exacto) y recorre las épocas.
  La compresión medida (máximo de I(X;T) menos valor final) aparece, cambia de tamaño o desaparece con el estimador.
*/

type Act = 'tanh' | 'relu';
const EST: { value: PlaneEstimator; label: string }[] = [
  { value: 'bin30', label: 'Binning, 30 intervalos (2017)' },
  { value: 'bin8', label: 'Binning, 8 intervalos' },
  { value: 'bin100', label: 'Binning, 100 intervalos' },
  { value: 'kde0.1', label: 'Ruido añadido, σ = 0.1' },
  { value: 'kde0.01', label: 'Ruido añadido, σ = 0.01' },
  { value: 'exact', label: 'Exacto (vectores distintos en float32)' },
];
const LAYERS = ['capa 1 (10)', 'capa 2 (7)', 'capa 3 (5)', 'capa 4 (4)', 'capa 5 (3)'];
const LCOL = [VIZ(1), VIZ(3), VIZ(4), VIZ(7), VIZ(8)];

function message(act: Act, est: PlaneEstimator, comp: number, en: boolean) {
  if (en) {
    if (est === 'exact') return act === 'relu'
      ? { tone: 'warn' as const, text: 'Exact value: with ReLU the 4096 inputs produce 4096 distinct vectors in all layers (apart from a few collisions in early epochs). Everything lies at $(12, H(Y))$: the plane is trivial, with neither fitting nor compression.' }
      : { tone: 'warn' as const, text: `Even “exact” shows deep-layer compression (${num(comp, 1)} bits in layer 5), but not from the ideal network: tanh saturates and many float32 inputs yield exactly the same $\\pm 1$ vector. Floating-point arithmetic does the discretization.` };
    if (act === 'tanh') return comp > 1
      ? { tone: 'info' as const, text: `Layer 5 rises to its maximum then loses ${num(comp, 1)} bits: the “compression phase”. With tanh, activations saturate as weights grow and fall into fewer bins. Change the estimator and see how its size changes.` }
      : { tone: 'info' as const, text: `With this estimator layer-5 compression is only ${num(comp, 1)} bits.` };
    return est.startsWith('kde')
      ? { tone: 'good' as const, text: `With ReLU and added noise there is no appreciable compression (${num(comp, 2)} bits in layer 5), yet the network generalizes: ${num(100 * PLANE.relu.acc[PLANE.relu.acc.length - 1][1], 1)}% test accuracy. This is the central Saxe et al. (2018) argument: generalization does not require compression.` }
      : { tone: 'info' as const, text: `With ReLU, bins reach the layer's maximum activation, which grows during training: bins widen and an apparent ${num(comp, 1)}-bit compression appears that the noise estimator does not see.` };
  }
  const big = comp > 1;
  if (est === 'exact')
    return act === 'relu'
      ? { tone: 'warn' as const, text: 'Valor exacto: con ReLU las 4096 entradas dan 4096 vectores distintos en todas las capas (salvo unas pocas colisiones en las primeras épocas). Todo está en $(12, H(Y))$: el plano es trivial, no hay ni ajuste ni compresión.' }
      : { tone: 'warn' as const, text: `Incluso «exacto» hay compresión en las capas profundas (${num(comp, 1)} bits en la capa 5), pero no es de la red ideal: tanh satura y en float32 muchas entradas dan exactamente el mismo vector $\\pm 1$. La discretización la hace la aritmética de coma flotante.` };
  if (act === 'tanh')
    return big
      ? { tone: 'info' as const, text: `La capa 5 sube hasta su máximo y luego pierde ${num(comp, 1)} bits: la «fase de compresión». Con tanh las activaciones se saturan al crecer los pesos y caen en menos intervalos. Cambia el estimador y mira cómo cambia su tamaño.` }
      : { tone: 'info' as const, text: `Con este estimador la compresión de la capa 5 es de solo ${num(comp, 1)} bits.` };
  return est.startsWith('kde')
    ? { tone: 'good' as const, text: `Con ReLU y ruido añadido no hay compresión apreciable (${num(comp, 2)} bits en la capa 5) y, aun así, la red generaliza: ${num(100 * PLANE.relu.acc[PLANE.relu.acc.length - 1][1], 1)} % en test. Es el argumento central de Saxe et al. (2018): la generalización no necesita la compresión.` }
    : { tone: 'info' as const, text: `Con ReLU el binning usa intervalos que llegan hasta la activación máxima de la capa, que crece al entrenar: los intervalos se ensanchan y aparece una compresión aparente de ${num(comp, 1)} bits que el estimador con ruido no ve.` };
}

export default function InformationPlane({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [act, setAct] = useState<Act>('tanh');
  const [est, setEst] = useState<PlaneEstimator>('bin30');
  const run = PLANE[act];
  const T = run.epochs.length;
  const stepper = useStepper(T, { interval: 260, startAtEnd: true });
  const k = Math.min(stepper.step, T - 1);
  const traj = run.est[est];
  const deep = traj.map((snap) => snap[4][0]);
  const maxDeep = Math.max(...deep.slice(0, k + 1));
  const comp = maxDeep - deep[k];

  const reset = () => {
    setAct('tanh');
    setEst('bin30');
    stepper.setPlaying(false);
    stepper.setStep(T - 1);
  };
  const msg = message(act, est, Math.max(...deep) - deep[T - 1], en);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Choose activation and estimator, and play through epochs. Each color is a layer; the large point is the current epoch." : "Elige activación y estimador, y recorre las épocas con el reproductor. Cada color es una capa; el punto grande es la época actual."}
      controls={
        <>
          <Segmented
            label={en ? "Activation" : "Activación"}
            value={act}
            onChange={(a) => setAct(a)}
            options={[
              { value: 'tanh', label: 'tanh' },
              { value: 'relu', label: 'ReLU' },
            ]}
          />
          <Select label={en ? "Information estimator" : "Estimador de la información"} value={est} options={en ? EST.map((o) => ({ ...o, label: ({bin30:'Binning, 30 bins (2017)',bin8:'Binning, 8 bins',bin100:'Binning, 100 bins','kde0.1':'Added noise, σ = 0.1','kde0.01':'Added noise, σ = 0.01',exact:'Exact (distinct float32 vectors)'} as Record<PlaneEstimator,string>)[o.value] })) : EST} onChange={setEst} />
          <Slider label={en ? "Epoch" : "Época"} value={k} min={0} max={T - 1} step={1} onChange={(v) => stepper.setStep(Math.round(v))} format={(i) => String(run.epochs[Math.round(i)])} />
          <Player stepper={stepper} label={(i) => `${en ? 'epoch' : 'época'} ${run.epochs[i]}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Epoch" : "Época"} value={String(run.epochs[k])} />
          <Readout label={en ? "Accuracy (training / test)" : "Exactitud (entrenamiento / test)"} value={`${num(100 * run.acc[k][0], 1)} % / ${num(100 * run.acc[k][1], 1)} %`} />
          <Readout label={en ? "Layer 5: measured $I(X;T)$" : "Capa 5: $I(X;T)$ medida"} value={`${num(deep[k], 2)} bits`} color={LCOL[4]} />
          <Readout label={en ? "Layer 5: measured $I(T;Y)$" : "Capa 5: $I(T;Y)$ medida"} value={`${num(traj[k][4][1], 3)} bits`} color={LCOL[4]} />
          <Readout label={en ? "Compression measured so far (layer 5)" : "Compresión medida hasta ahora (capa 5)"} value={`${num(comp, 2)} bits`} emphasis />
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[0, 12.6]} y={[0, 1.08]} equal={false} height={narrow ? 300 : 380} grid="major" margin={{ left: 46, bottom: 38, top: 10, right: 12 }} xLabel="I(X;T) (bits)" yLabel="I(T;Y) (bits)" ariaLabel={en ? "Information plane: layer trajectories during training" : "Plano de información: trayectorias de las capas durante el entrenamiento"}>
        <Segment from={[12, 0.12]} to={[12, 1.08]} color="var(--ink-3)" width={1} dashed />
        <Segment from={[0, PLANE_HY]} to={[12.6, PLANE_HY]} color="var(--ink-2)" width={1.25} dashed />
        <PlotText at={[12, 0.5]} anchor="end" offset={[-6, 0]} style={{ fontSize: 11 }}>
          H(X) = 12
        </PlotText>
        <PlotText at={[11.5, PLANE_HY]} anchor="end" offset={[0, -9]} style={{ fontSize: 11 }}>
          H(Y) = I(X;Y)
        </PlotText>
        {LAYERS.map((_, l) => {
          const pts: Vec2[] = traj.slice(0, k + 1).map((snap) => [snap[l][0], snap[l][1]]);
          return (
            <g key={l}>
              <Curve points={pts} color={LCOL[l]} width={1.75} opacity={0.75} />
              {pts.map((p, i) => (
                <PointMark key={i} at={p} color={LCOL[l]} r={2.2} />
              ))}
              <PointMark at={pts[pts.length - 1]} color={LCOL[l]} r={6} />
            </g>
          );
        })}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            ...LAYERS.map((l, i) => ({ label: en ? l.replace('capa', 'layer') : l, color: LCOL[i], kind: 'line' as const })),
            { label: en ? '$H(Y)$: ceiling of $I(T;Y)$' : '$H(Y)$: techo de $I(T;Y)$', color: 'var(--ink-2)', kind: 'dash' as const },
          ]}
        />
      </div>
    </Widget>
  );
}
