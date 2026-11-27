import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num, pct } from '@/widgets/kit';
import recorded from './results.json';

type Point = { n: number; reward: number; domain: number; lo: number; hi: number; kl_bound: number };
type Run = { best_of_n: Point[]; development_prompts: number; scope: string };

/** Curvas medidas en desarrollo; el lector puede cargar su propia ejecución. */
export default function BestOfNRun() {
  const [run, setRun] = useState<Run | null>(recorded);
  const [choice, setChoice] = useState(1);
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState('Ejecución propia: 117 avisos de desarrollo; una época de modelo de recompensa.');
  const row = run?.best_of_n[choice - 1];
  async function load(file?: File) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as Run;
      if (!Number.isInteger(data.development_prompts) || data.development_prompts < 1 || typeof data.scope !== 'string' ||
          !Array.isArray(data.best_of_n) || data.best_of_n.length !== 16 || data.best_of_n.some((p, i) =>
            p.n !== i + 1 || !Number.isFinite(p.reward) || !Number.isFinite(p.domain) || !Number.isFinite(p.lo) ||
            !Number.isFinite(p.hi) || !Number.isFinite(p.kl_bound) || p.domain < 0 || p.domain > 1 || p.lo < 0 || p.hi > 1 || p.lo > p.hi))
        throw new Error('El archivo no contiene la curva best-of-n esperada.');
      setRun(data); setChoice(1); setMessage(`Datos cargados: ${data.scope}; ${data.development_prompts} avisos de desarrollo.`);
    } catch (error) {
      setRun(null); setMessage(error instanceof Error ? error.message : 'No se pudo leer el archivo.');
    }
  }
  return <Widget layout="bottom" hint="Elige n o carga tu resultado. El intervalo remuestrea componentes; la cota de KL no es una medición de KL."
    onReset={() => { setRun(recorded); setChoice(1); setVersion(v => v + 1); setMessage('Ejecución propia: 117 avisos de desarrollo; una época de modelo de recompensa.'); }}
    controls={<><label>Resultado JSON <input key={version} type="file" accept="application/json,.json" onChange={e => void load(e.currentTarget.files?.[0])} /></label>
      {run && <Slider label="Candidatas n" value={choice} min={1} max={16} step={1} onChange={setChoice} />}</>}
    readouts={row ? <><Readout label="Exactitud de dominio" value={`${pct(row.domain)} [${pct(row.lo)}, ${pct(row.hi)}]`} />
      <Readout label="Recompensa media" value={num(row.reward, 3)} /><Readout label="Cota de KL" value={num(row.kl_bound, 3)} /></> : undefined}>
    <p style={{margin: '0 0 0.8rem', color: 'var(--ink-2)'}}>{message}</p>
    {run && <><LineChart height={220} x={{label: 'Candidatas n', domain: [1, 16]}} y={{label: 'Exactitud', domain: [0, 1]}}
      series={[{name: 'Exactitud', color: 'var(--viz-1)', points: run.best_of_n.map(p => [p.n, p.domain])}]} />
      <LineChart height={220} x={{label: 'Candidatas n', domain: [1, 16]}} y={{label: 'Recompensa media'}}
        series={[{name: 'Recompensa', color: 'var(--viz-5)', points: run.best_of_n.map(p => [p.n, p.reward])}]} /></>}
  </Widget>;
}
