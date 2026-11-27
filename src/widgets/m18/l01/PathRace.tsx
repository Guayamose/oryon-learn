import { useEffect, useState } from 'react';
import { Widget, Slider, Player, useStepper, Readout, BarChart } from '@/widgets/kit';

/** Propagación a través de aristas con conectividad recurrente, local, dilatada y completa. */
export default function PathRace() {
  const [t, setT] = useState(32); const [k, setK] = useState(3);
  const stepper = useStepper(64, {interval: 250});
  useEffect(() => { stepper.setStep(1); }, []);
  const s = stepper.step;
  const local = Math.ceil((t - 1) / (k - 1));
  const dilated = Math.ceil(Math.log(1 + (t - 1) / (k - 1)) / Math.log(2));
  const counts = [Math.min(t, 1 + s), Math.min(t, 1 + s * (k - 1)), Math.min(t, 1 + (k - 1) * (2 ** s - 1)), s >= 1 ? t : 1];
  return <Widget hint="Reproduce las capas y cambia T o k. Cada barra muestra cuántas posiciones puede alcanzar la señal." onReset={() => {setT(32); setK(3); stepper.reset(); stepper.setStep(1);}}
    controls={<><Slider label="Longitud T" value={t} min={4} max={64} step={1} onChange={setT} /><Slider label="Ancho causal k" value={k} min={2} max={5} step={1} onChange={setK} /><Player stepper={stepper} label={n => `paso ${n}`} /></>}
    readouts={<><Readout label="Pasos RNN / CNN / dilatada / atención" value={`${t-1} / ${local} / ${dilated} / 1`} /><Readout label="Términos de atención por capa" value={`${t*t}d + ${t}d²`} /></>}>
    <BarChart data={['RNN', 'CNN', 'Dilatada', 'Atención'].map((label, i) => ({label, value: counts[i]}))} />
  </Widget>;
}
