import {useState} from 'react';
import {Widget,Select,Segmented,Readout,num} from '@/widgets/kit';
import raw from './sentiment-results.json';
import styles from './Checklist.module.css';
type Key=keyof typeof raw.templates;type Expect='invariance'|'direction';
const keys=Object.keys(raw.templates) as Key[];
const titles:Record<Key,string>={positive:'Maravillosa',negative:'Horrible',negation:'No maravillosa',bad:'Mala',not_bad:'No mala',boring:'Aburrida',never_boring:'Nunca aburrida',not_only:'No solo buena'};
const pairs:Partial<Record<Key,{other:Key;less:boolean}>>={positive:{other:'negation',less:true},bad:{other:'not_bad',less:false},boring:{other:'never_boring',less:false}};
/** Resultados reales precalculados de DistilBERT SST-2; no ejecuta una red en el navegador. */
export default function Checklist(){
 const [template,setTemplate]=useState(raw.templates.positive);const [expect,setExpect]=useState<Expect>('invariance');
 const key=keys.find(k=>raw.templates[k]===template);const pair=key?pairs[key]:undefined;
 const first=key?raw.rows[0][key]>=.5:false;
 const rows=key?raw.rows.map(r=>{const value=r[key],other=pair?r[pair.other]:null;const fail=expect==='invariance'?((value>=.5)!==first):other===null?null:(pair!.less?other>=value:other<=value);return {name:r.name,value,other,fail};}):[];
 const usable=expect==='invariance'?!!key:!!pair;const failures=usable?rows.filter(r=>r.fail).length:0;
 return <Widget layout="bottom" hint="Elige una plantilla y edítala. Hay puntuaciones solo para las plantillas precalculadas; para otras, ejecuta el laboratorio local." onReset={()=>{setTemplate(raw.templates.positive);setExpect('invariance');}} controls={<><Select label="Plantilla precalculada" value={key??'custom'} onChange={v=>{if(v!=='custom')setTemplate(raw.templates[v as Key]);}} options={[...(key?[]:[{value:'custom',label:'Personalizada'}]),...keys.map(k=>({value:k,label:titles[k]}))]}/><Segmented label="Expectativa" value={expect} onChange={setExpect} options={[{value:'invariance',label:'Invariancia'},{value:'direction',label:'Dirección'}]}/></>} readouts={<><Readout label="Validación SST-2" value={`${num(raw.accuracy,3)} (${raw.n_validation} frases)`}/><Readout label="Fallos de la plantilla" value={usable?`${failures} / ${rows.length}`:'sin resultado'}/></>}>
 <label style={{display:'block',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Plantilla con hueco {'{name}'}<textarea value={template} onChange={e=>setTemplate(e.target.value)} rows={2} className={styles.editor}/></label>
 {!key?<p>No hay predicciones precalculadas para esta edición. Ejecuta el laboratorio local con la nueva plantilla antes de interpretarla.</p>:!usable?<p>La prueba direccional está definida para las plantillas «Maravillosa», «Mala» y «Aburrida» y sus variantes con negación.</p>:<div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)'}}><thead><tr><th>Nombre</th><th>Prob. positiva</th>{expect==='direction'&&<th>Variante</th>}<th>Resultado</th></tr></thead><tbody>{rows.map(r=><tr key={r.name}><td>{r.name}</td><td>{num(r.value,4)}</td>{expect==='direction'&&<td>{num(r.other!,4)}</td>}<td>{r.fail?'Fallo':'Pasa'}</td></tr>)}</tbody></table></div>}
 <p>Invariancia compara la clase con la de Alex; dirección compara probabilidades con la variante negada. Resultados de seis nombres y plantillas concretas, no una tasa general de errores en negación.</p>
 </Widget>;
}
