import { useState } from 'react';
import { Widget, Slider, Readout, BarChart, num, useNarrow } from '@/widgets/kit';

/** Importancias poblacionales para copias gaussianas y un predictor explícito. */
export default function PermutationCopies() {
  const [m, setM] = useState(2);
  const narrow = useNarrow();
  const s2 = 0.25;
  // Z~N(0,1), Xi=Z+eps_i, eps_i~N(0,s²), f=E[Z|X]=sum(Xi)/(m+s²).
  const marginal = 2*(1+s2)/((m+s2)**2);
  const conditional = 2*(s2+s2/(s2+m-1))/((m+s2)**2);
  // Refitting the Bayes linear predictor after dropping one copy, not merely zeroing it.
  const drop = s2/(s2+m-1)-s2/(s2+m);
  return <Widget layout="bottom" hint="Añade copias y compara la pregunta de cada barra. Las fórmulas describen este modelo, no una ley universal."
    onReset={()=>setM(2)} controls={<Slider label="Número de copias" value={m} min={1} max={8} step={1} onChange={setM}/>}
    readouts={<><Readout label="Marginal" value={num(marginal,3)}/><Readout label="Condicional" value={num(conditional,3)}/><Readout label="Eliminación y reajuste" value={num(drop,3)}/></>}>
      <BarChart data={[{label:'Marginal',value:marginal},{label: narrow ? 'Cond.' : 'Condicional',value:conditional},{label: narrow ? 'Reajuste' : 'Eliminar y reajustar',value:drop}]} />
    </Widget>;
}
