import {useState} from 'react';
import {Widget,Select,Segmented,Readout,num} from '@/widgets/kit';
import raw from './sentiment-results.json';
import styles from './Checklist.module.css';
type Key=keyof typeof raw.templates;type Expect='invariance'|'direction';
const keys=Object.keys(raw.templates) as Key[];
const titles:Record<Key,string>={positive:'Maravillosa',negative:'Horrible',negation:'No maravillosa',bad:'Mala',not_bad:'No mala',boring:'Aburrida',never_boring:'Nunca aburrida',not_only:'No solo buena'};
const pairs:Partial<Record<Key,{other:Key;less:boolean}>>={positive:{other:'negation',less:true},bad:{other:'not_bad',less:false},boring:{other:'never_boring',less:false}};
/** Resultados reales precalculados de DistilBERT SST-2; no ejecuta una red en el navegador. */
export default function Checklist({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const enTitles:Record<Key,string>={positive:'Wonderful',negative:'Horrible',negation:'Not wonderful',bad:'Bad',not_bad:'Not bad',boring:'Boring',never_boring:'Never boring',not_only:'Not only good'};
 const [template,setTemplate]=useState(raw.templates.positive);const [expect,setExpect]=useState<Expect>('invariance');
 const key=keys.find(k=>raw.templates[k]===template);const pair=key?pairs[key]:undefined;
 const first=key?raw.rows[0][key]>=.5:false;
 const rows=key?raw.rows.map(r=>{const value=r[key],other=pair?r[pair.other]:null;const fail=expect==='invariance'?((value>=.5)!==first):other===null?null:(pair!.less?other>=value:other<=value);return {name:r.name,value,other,fail};}):[];
 const usable=expect==='invariance'?!!key:!!pair;const failures=usable?rows.filter(r=>r.fail).length:0;
 return <Widget layout="bottom" hint={en?"Choose a template and edit it. Scores are available only for precomputed templates; run the local lab for others.":"Elige una plantilla y edítala. Hay puntuaciones solo para las plantillas precalculadas; para otras, ejecuta el laboratorio local."} onReset={()=>{setTemplate(raw.templates.positive);setExpect('invariance');}} controls={<><Select label={en?"Precomputed template":"Plantilla precalculada"} value={key??'custom'} onChange={v=>{if(v!=='custom')setTemplate(raw.templates[v as Key]);}} options={[...(key?[]:[{value:'custom',label:en?'Custom':'Personalizada'}]),...keys.map(k=>({value:k,label:en?enTitles[k]:titles[k]}))]}/><Segmented label={en?"Expectation":"Expectativa"} value={expect} onChange={setExpect} options={[{value:'invariance',label:en?'Invariance':'Invariancia'},{value:'direction',label:en?'Direction':'Dirección'}]}/></>} readouts={<><Readout label={en?"SST-2 validation":"Validación SST-2"} value={`${num(raw.accuracy,3)} (${raw.n_validation} ${en?'sentences':'frases'})`}/><Readout label={en?"Template failures":"Fallos de la plantilla"} value={usable?`${failures} / ${rows.length}`:(en?'no result':'sin resultado')}/></>}>
 <label style={{display:'block',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?'Template with placeholder':'Plantilla con hueco'} {'{name}'}<textarea value={template} onChange={e=>setTemplate(e.target.value)} rows={2} className={styles.editor}/></label>
 {!key?<p>{en?'No precomputed predictions exist for this edit. Run the local lab with the new template before interpreting it.':'No hay predicciones precalculadas para esta edición. Ejecuta el laboratorio local con la nueva plantilla antes de interpretarla.'}</p>:!usable?<p>{en?'The directional test is defined for “Wonderful”, “Bad” and “Boring” and their negated variants.':'La prueba direccional está definida para las plantillas «Maravillosa», «Mala» y «Aburrida» y sus variantes con negación.'}</p>:<div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)'}}><thead><tr><th>{en?'Name':'Nombre'}</th><th>{en?'Positive prob.':'Prob. positiva'}</th>{expect==='direction'&&<th>{en?'Variant':'Variante'}</th>}<th>{en?'Result':'Resultado'}</th></tr></thead><tbody>{rows.map(r=><tr key={r.name}><td>{r.name}</td><td>{num(r.value,4)}</td>{expect==='direction'&&<td>{num(r.other!,4)}</td>}<td>{r.fail?(en?'Fail':'Fallo'):(en?'Pass':'Pasa')}</td></tr>)}</tbody></table></div>}
 <p>{en?'Invariance compares the class with Alex’s; direction compares probabilities with the negated variant. Results cover six names and specific templates, not a general negation error rate.':'Invariancia compara la clase con la de Alex; dirección compara probabilidades con la variante negada. Resultados de seis nombres y plantillas concretas, no una tasa general de errores en negación.'}</p>
 </Widget>;
}
