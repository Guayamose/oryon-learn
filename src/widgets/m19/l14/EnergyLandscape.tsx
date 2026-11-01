import { useEffect, useState } from 'react';
import { Legend, Segmented, Slider, Widget, num, useNarrow, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Points3D, Scene3D, Surface } from '@/widgets/kit/Scene3D';
import { energy, trained, type EBM } from './ebm';

type Phase = 'before' | 'positive' | 'negative';

function View({ model }: { model: EBM }) {
  const [index, setIndex] = useState(3);
  const [phase, setPhase] = useState<Phase>('negative');
  const [mounted, setMounted] = useState(false);
  const narrow = useNarrow();
  const theme = useThemeTokens();
  useEffect(() => setMounted(true), []);
  const frame = model.frames[index];
  const weights = frame[phase];
  const surface = (x: number, y: number) => 0.5 * energy(x, y, weights, model);
  const positives = frame.positive_points.filter((_, i) => i % 8 === 0).map(([x, y]): Vec3 => [x, y, surface(x, y) + 0.08]);
  const negatives = frame.negative_points.filter((_, i) => i % 8 === 0).map(([x, y]): Vec3 => [x, y, surface(x, y) + 0.08]);
  return <Widget layout="bottom" hint="Elige un paso y compara los pesos antes de actualizar, después de la fase positiva y después de la negativa; arrastra para girar la superficie." onReset={() => { setIndex(3); setPhase('negative'); }}
    controls={<><Slider label="Actualización guardada" value={index} min={0} max={model.frames.length - 1} step={1} onChange={setIndex} format={i => String(model.frames[i].step)} /><Segmented label="Momento de la actualización" value={phase} onChange={setPhase} options={[{ value: 'before', label: 'Antes' }, { value: 'positive', label: 'Fase positiva' }, { value: 'negative', label: 'Fase negativa' }]} /></>}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>Energía media de datos: fase positiva</span><br /><strong>{num(frame.mean_positive_before, 4)} → {num(frame.mean_positive_after_positive, 4)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>Energía media de negativas: fase negativa</span><br /><strong>{num(frame.mean_negative_before_negative, 4)} → {num(frame.mean_negative_after_negative, 4)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>Actualización</span><br /><strong>{frame.step} / {model.steps}</strong></div></>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>Superficie de energía real; los puntos del minibatch se proyectan sobre ella. La altura representa E(x)/2 y el color se reescala en cada superficie.</p>
      {mounted ? <Scene3D height={narrow ? 300 : 390} camera={narrow ? [5.8, -8.7, 7.5] : [6, -8, 7]} extent={3} grid={false} axisLabels={false} ariaLabel="Superficie de energía y ejemplos de fases positiva y negativa">
        <Surface f={surface} x={[-3, 3]} y={[-3, 3]} resolution={42} opacity={0.92} />
        <Points3D points={positives} color={theme.viz[1]} size={0.06} />
        <Points3D points={negatives} color={theme.viz[2]} size={0.06} />
      </Scene3D> : <div style={{ height: narrow ? 300 : 390 }} />}
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: 'Datos positivos', color: 'var(--viz-2)' }, { label: 'Muestras negativas', color: 'var(--viz-3)' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>EBM con {model.centers.length} bases gaussianas radiales y término cuadrático {num(model.base_lambda / 2, 2)}‖x‖², entrenado {model.steps} pasos sobre {model.train_count} datos de una mezcla conocida. La fase positiva suma el gradiente de características de los datos; la negativa resta el de las partículas persistentes e incluye decaimiento de pesos. Los tres estados son instantáneas de una misma actualización, con las partículas negativas mantenidas fijas durante ella: no son una interpolación. Se muestran 32 puntos de cada minibatch de {model.batch_size}; las energías medias usan el lote completo. Las negativas se aproximan con {model.chain_steps} pasos de Langevin y reinicio aleatorio de probabilidad {num(model.restart_probability, 2)}. Datos y ejecución reproducibles en train_ebm2d.py y ebm-trained.json; semillas {model.data_seed}, {model.batch_seed} y {model.chain_seed}.</p>
    </div>
  </Widget>;
}

export default function EnergyLandscape() {
  return trained ? <View model={trained} /> : <Widget hint="Entrenamiento EBM en curso"><p>El resultado del entrenamiento aún no está disponible.</p></Widget>;
}
