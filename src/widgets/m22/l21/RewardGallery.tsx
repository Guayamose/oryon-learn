import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, BarChart, num } from '@/widgets/kit';

/** Compara dos trayectorias explícitas en una carrera de juguete. */
export default function RewardGallery() {
  const [bonus, setBonus] = useState(0);
  const [once, setOnce] = useState(false);
  const loop = once ? 3 : 6;
  const race = 3 + bonus;
  return (
    <Widget hint="Premia la meta o paga cada objetivo una sola vez. Compara las dos trayectorias."
      onReset={() => { setBonus(0); setOnce(false); }}
      controls={<><Slider label="Bonificación por terminar" value={bonus} min={0} max={8} step={1} onChange={setBonus} />
        <Toggle label="Pagar cada objetivo una sola vez" checked={once} onChange={setOnce} /></>}
      readouts={<><Readout label="Vuelta: termina" value="No" /><Readout label="Carrera: termina" value="Sí" />
        <Readout label="Mejor recompensa" value={loop === race ? 'Empate' : loop > race ? 'Vuelta' : 'Carrera'} /></>}>
      <BarChart data={[{ label: 'Vuelta', value: loop }, { label: 'Carrera', value: race }]} />
      <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', margin: '0.5rem 0 0' }}>
        Modelo: la vuelta toca seis veces tres objetivos; la carrera toca tres y termina. Cada objetivo paga {num(1, 0)} punto.
      </p>
    </Widget>
  );
}
