import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, BarChart, num } from '@/widgets/kit';

/** Compara dos trayectorias explícitas en una carrera de juguete. */
export default function RewardGallery({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [bonus, setBonus] = useState(0);
  const [once, setOnce] = useState(false);
  const loop = once ? 3 : 6;
  const race = 3 + bonus;
  return (
    <Widget locale={locale} hint={english ? 'Reward the finish or pay each target only once. Compare the two trajectories.' : 'Premia la meta o paga cada objetivo una sola vez. Compara las dos trayectorias.'}
      onReset={() => { setBonus(0); setOnce(false); }}
      controls={<><Slider label={english ? 'Finish bonus' : 'Bonificación por terminar'} value={bonus} min={0} max={8} step={1} onChange={setBonus} />
        <Toggle label={english ? 'Pay each target only once' : 'Pagar cada objetivo una sola vez'} checked={once} onChange={setOnce} /></>}
      readouts={<><Readout label={english ? 'Loop: finishes' : 'Vuelta: termina'} value="No" /><Readout label={english ? 'Race: finishes' : 'Carrera: termina'} value={english ? 'Yes' : 'Sí'} />
        <Readout label={english ? 'Best reward' : 'Mejor recompensa'} value={loop === race ? (english ? 'Tie' : 'Empate') : loop > race ? (english ? 'Loop' : 'Vuelta') : (english ? 'Race' : 'Carrera')} /></>}>
      <BarChart data={[{ label: english ? 'Loop' : 'Vuelta', value: loop }, { label: english ? 'Race' : 'Carrera', value: race }]} />
      <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', margin: '0.5rem 0 0' }}>
        {english ? 'Model: the loop makes six total touches across three targets; the race touches three and finishes. Each eligible touch pays' : 'Modelo: la vuelta hace seis toques en total a tres objetivos; la carrera toca tres y termina. Cada toque que recibe pago suma'} {num(1, 0)} {english ? 'point.' : 'punto.'}
      </p>
    </Widget>
  );
}
