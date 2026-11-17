import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import result from './transcoder-results.json';

/** Compara qué objeto reconstruye cada diccionario y muestra mediciones propias. */
export default function DictionaryComparison(){
 const [mode,setMode]=useState('transcoder');
 const descriptions:Record<string,string>={sae:'Residual de entrada → latentes → residual reconstruido.',transcoder:'Entrada de la MLP → latentes → salida aproximada de la MLP.',crosscoder:'Activaciones emparejadas de dos modelos → latentes compartidos → ambas reconstrucciones.'};
 const metric=mode==='transcoder'?`FVU ${num(result.transcoder_fvu,3)}`:mode==='crosscoder'?`MSE conjunta ${num(result.crosscoder_mse,3)}`:'Ver SAE en Tracr';
 return <Widget layout="bottom" hint="Alterna entre los objetos que se reconstruyen; solo el transcoder aproxima la MLP." onReset={()=>setMode('transcoder')} controls={<Segmented label="Diccionario" value={mode} onChange={setMode} options={[{value:'sae',label:'SAE'},{value:'transcoder',label:'Transcoder'},{value:'crosscoder',label:'Crosscoder'}]}/>} readouts={<><Readout label="Medición en este ejemplo" value={metric}/><Readout label="Decisiones conservadas por transcoder" value="16 / 16"/></>}>
 <div style={{padding:'1rem',textAlign:'center'}}><div style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'center',gap:'.5rem'}}>{[mode==='crosscoder'?'Dos modelos':mode==='sae'?'Residual':'Entrada MLP','Codificador','Latentes dispersos','Decodificador',mode==='crosscoder'?'Dos reconstrucciones':mode==='sae'?'Residual estimado':'Salida MLP estimada'].map((label,i)=><div key={label} style={{display:'flex',alignItems:'center',gap:'.5rem'}}>{i>0&&<span aria-hidden="true">→</span>}<span style={{border:'1px solid var(--line)',padding:'.7rem',borderRadius:'var(--r-sm)'}}>{label}</span></div>)}</div><p>{descriptions[mode]}</p><p>La corrección con el residuo de error iguala los logits en el punto original; una intervención puede revelar diferencias.</p></div>
 </Widget>;
}
