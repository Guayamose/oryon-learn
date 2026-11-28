import { useState } from 'react';
import { Widget, Segmented, Readout, num } from '@/widgets/kit';

type Dataset = 'FB15k' | 'FB15k-237';
const results = {
  'FB15k': { rule:.7054092795158211, transe:.04633494782478209, full:.7156841433613801, coverage:.71875, queries:59071 },
  'FB15k-237': { rule:.00014033418238825715, transe:.08855468526771659, full:.0001401965655253349, coverage:0, queries:20466 },
};

export default function FugaInversas({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [dataset, setDataset] = useState<Dataset>('FB15k');
  const result = results[dataset];
  const bars = [{label:en?'Inverse rule':'Regla inversa',value:result.rule,color:'var(--viz-1)'},{label:en?'Short TransE':'TransE corto',value:result.transe,color:'var(--viz-2)'}];
  return <Widget locale={locale} hint={en?"Compare the same 512 test triples per dataset; change dataset.":"Compara los mismos 512 triples de test en cada conjunto; cambia de conjunto."} onReset={() => setDataset('FB15k')}
    controls={<Segmented label={en?"Dataset":"Conjunto"} value={dataset} onChange={setDataset} options={[{value:'FB15k',label:'FB15k'},{value:'FB15k-237',label:'FB15k-237'}]} />}
    readouts={<><Readout label={en?"Rule coverage, sample":"Cobertura de la regla, muestra"} value={`${num(result.coverage * 100,1)} %`} /><Readout label={en?"Rule MRR on full test":"MRR de la regla en todo test"} value={num(result.full,5)} /><Readout label={en?"Test triples":"Tripletas de test"} value={String(result.queries)} /></>}
  >
    <div style={{display:'grid',gap:'1rem',padding:'1rem'}}>{bars.map(bar => <div key={bar.label}>
      <div style={{display:'flex',justifyContent:'space-between',gap:'0.5rem',color:'var(--ink)'}}><span>{bar.label}</span><span>{num(bar.value,5)}</span></div>
      <div style={{height:'1rem',background:'var(--surface-2)',borderRadius:'0.3rem',overflow:'hidden'}}><div style={{width:`${bar.value * 100}%`,height:'100%',background:bar.color}} /></div>
    </div>)}</div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',padding:'0 1rem'}}>{en?"Filtered MRR with average ties and both directions. The rule uses all training to choose inverses; TransE uses 20 000 positives per epoch for five epochs. The comparison shows leakage; it does not determine the best converged model.":"MRR filtrado con empate medio y ambas direcciones. La regla usa todo entrenamiento para elegir inversas; TransE usa 20 000 positivos por época durante cinco épocas. La comparación muestra la fuga, no determina el mejor modelo convergido."}</p>
  </Widget>;
}
