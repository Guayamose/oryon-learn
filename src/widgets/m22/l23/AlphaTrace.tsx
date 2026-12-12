import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Select, Readout, LineChart, num } from '@/widgets/kit';
import traces from './sac_traces.json';

type Mode = keyof typeof traces;
export default function AlphaTrace({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [mode, setMode] = useState<Mode>('menos3');
  const rows = traces[mode];
  const last = rows[rows.length - 1];
  return <Widget locale={localeOverride} hint={en ? "Select the target and compare traces. These are short runs with one seed." : "Selecciona el objetivo y compara las trazas. Son ejecuciones cortas, con una sola semilla."}
    onReset={() => setMode('menos3')}
    controls={<Select label={en ? "Target entropy" : "Entropía objetivo"} value={mode} onChange={setMode}
      options={[{value:'menos3',label:'−3'}, {value:'mas3',label:(en ? "+3 (infeasible)" : '+3 (inviable)')}]} />}
    readouts={<><Readout label={en ? "Final α" : "α final"} value={num(last.alpha,3)} />
      <Readout label={en ? "Final estimated entropy" : "Entropía estimada final"} value={num(last.entropy,3)} />
      <Readout label={en ? "Final mean return" : "Retorno medio final"} value={num(last.mean_return,2)} /></>}>
    <LineChart series={[{name:'α',points:rows.map(r => [r.step,r.alpha] as [number,number]),color:'var(--viz-1)'}]}
      x={{label:(en ? "transitions" : 'transiciones'),domain:[256,1024]}} y={{label:(en ? "temperature α" : 'temperatura α')}} height={170} />
    <LineChart series={[{name:(en ? "Estimated entropy" : 'Entropía estimada'),points:rows.map(r => [r.step,r.entropy] as [number,number]),color:'var(--viz-2)'},
      {name:(en ? "Target" : 'Objetivo'),points:rows.map(r => [r.step,r.target_entropy] as [number,number]),color:'var(--ink-2)',dashed:true}]}
      x={{label:(en ? "transitions" : 'transiciones'),domain:[256,1024]}} y={{label:(en ? "entropy" : 'entropía')}} height={170} />
    <LineChart series={[{name:(en ? "Evaluation return" : 'Retorno de evaluación'),points:rows.map(r => [r.step,r.mean_return] as [number,number]),color:'var(--viz-3)'}]}
      x={{label:(en ? "transitions" : 'transiciones'),domain:[256,1024]}} y={{label:(en ? "raw return" : 'retorno bruto')}} height={170} />
  </Widget>;
}

