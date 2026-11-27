import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

/** Error típico bajo un modelo de parejas con exactitud 0.5 e igual probabilidad de discordancias. */
export default function PairedPrecision() {
  const [count, setCount] = useState(200);
  const [discord, setDiscord] = useState(20);
  const d = discord / 100;
  const paired = (n: number) => Math.sqrt(d / n) * 100;
  const unpaired = (n: number) => Math.sqrt(0.5 / n) * 100;
  const ns = Array.from({length: 50}, (_, i) => 20 + 20 * i);
  return <Widget layout="bottom" hint="Cambia la discordancia y el número de preguntas para comparar errores típicos de dos diseños."
    onReset={() => { setCount(200); setDiscord(20); }}
    controls={<>
      <Slider label="Preguntas n" value={count} min={20} max={1000} step={20} onChange={setCount} />
      <Slider label="Discordancia d" value={discord} min={0} max={100} step={5} onChange={setDiscord} format={v => `${v} %`} />
    </>}
    readouts={<>
      <Readout label="Error típico pareado (pp)" value={num(paired(count), 2)} />
      <Readout label="Error típico no pareado (pp)" value={num(unpaired(count), 2)} />
    </>}>
    <LineChart series={[
      {name: 'Mismas preguntas', color: 'var(--viz-1)', points: ns.map(n => [n, paired(n)] as [number, number])},
      {name: 'Preguntas independientes', color: 'var(--viz-5)', points: ns.map(n => [n, unpaired(n)] as [number, number])},
    ]} x={{label: 'Preguntas por variante', domain: [20, 1000]}} y={{label: 'Error típico (pp)'}} height={240} />
  </Widget>;
}
