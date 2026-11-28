import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { BarChart, LineChart, Player, Readout, Slider, Widget, num, pct, useStepper } from '@/widgets/kit';

const SIZE = 6;
const HORIZON = 80;
type Point = [number, number];

/** Ley exacta por iteración de μP para un ciclo dirigido con probabilidad de quedarse. */
function distributions(lazy: number) {
  const laws: number[][] = [[1, 0, 0, 0, 0, 0]];
  for (let n = 0; n < HORIZON; n++) {
    const previous = laws[n];
    laws.push(previous.map((v, i) => lazy * v + (1 - lazy) * previous[(i + SIZE - 1) % SIZE]));
  }
  return laws;
}

const distance = (law: number[]) => law.reduce((sum, value) => sum + Math.abs(value - 1 / SIZE), 0) / 2;

/** Muestra la oscilación periódica y la convergencia de su versión perezosa. */
export default function PeriodicOscillation({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [lazy, setLazy] = useState(0);
  const stepper = useStepper(HORIZON + 1, { interval: 500 });
  const laws = useMemo(() => distributions(lazy), [lazy]);
  const reference = useMemo(() => distributions(0.5), []);
  const n = stepper.step;
  const law = laws[n];
  const even = law[0] + law[2] + law[4];
  const series = [
    { name: `${en ? "Selected laziness: " : "Pereza elegida: "}${num(lazy, 2)}`, color: 'var(--viz-1)', points: laws.map((v, t): Point => [t, distance(v)]) },
    { name: tr("Referencia: pereza 0,50"), color: 'var(--viz-2)', dashed: true, points: reference.map((v, t): Point => [t, distance(v)]) },
  ];
  return <Widget locale={locale} layout="bottom" onReset={() => { setLazy(0); stepper.reset(); }} hint={tr("Reproduce la cadena sin pereza; después prueba 0,05, 0,50 y 0,95. La distribución estacionaria es la misma en todos los casos.")} controls={<>
    <Slider label={tr("Probabilidad de quedarse, λ")} value={lazy} min={0} max={0.95} step={0.05} onChange={(v) => { setLazy(v); stepper.reset(); }} />
    <div style={{ gridColumn: '1 / -1', minWidth: 0 }}><Player locale={locale} stepper={stepper} label={(t) => `${en ? "step " : "paso "}${t}`} /></div>
  </>} readouts={<>
    <Readout label={tr("Masa en estados pares")} value={pct(even, 1)} />
    <Readout label={tr("Distancia TV a la uniforme")} value={num(distance(law), 4)} />
    <Readout label={tr("Probabilidad estacionaria por estado")} value={pct(1 / SIZE, 1)} />
  </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Se parte del estado 0. En cada paso se permanece con probabilidad λ; si no, se avanza en el ciclo 0 → 1 → 2 → 3 → 4 → 5 → 0. Cada barra es una probabilidad de la ley exacta en el paso elegido.")}{"\n    "}</p>
    <BarChart data={law.map((value, i) => ({ label: String(i), value }))} y={{ label: tr("probabilidad"), domain: [0, 1] }} height={230} color="var(--viz-1)" />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem 0' }}>{""}{tr("La distancia a la distribución uniforme se calcula sumando la mitad de las diferencias absolutas. La línea discontinua usa el mismo ciclo con λ = 0,50.")}{""}</p>
    <LineChart series={series} x={{ label: tr("paso n"), domain: [0, HORIZON] }} y={{ label: tr("distancia TV"), domain: [0, 1] }} height={230} marker={n} endDots={false} hover={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0.4rem' }}>
      {"\n      "}{tr("Con λ = 0 la ley gira sin converger, aunque la uniforme sea estacionaria. Con 0 < λ < 1 aparecen retornos en pasos consecutivos y la cadena es aperiódica. Con λ próximo a 1, quedarse demasiado a menudo también retrasa la mezcla.")}{"\n    "}</p>
  </Widget>;
}
