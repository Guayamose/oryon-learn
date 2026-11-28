import { useState } from 'react';
import { Readout, Slider, Widget, num } from '@/widgets/kit';
import characterActivations from './activaciones-cortas.json';

export type CellReport={short:boolean;seed:number;device:string;python:string;torch:string;source_name:string;source_sha256:string;source_characters:number;training_steps:number;window:number;batch:number;hidden:number;vocabulary:number;evaluation_text:string;evaluation_oov:number;cells:number[][];incremental_logits_max_error:number;incremental_cell_max_error:number};

export function validReport(data:CellReport):boolean {
  if(!data||typeof data.short!=='boolean'||!Number.isInteger(data.seed)||typeof data.device!=='string'||typeof data.python!=='string'||typeof data.torch!=='string'||typeof data.source_name!=='string'||!/^[0-9a-f]{64}$/.test(data.source_sha256)||
     !Number.isInteger(data.training_steps)||data.training_steps<1||!Number.isInteger(data.hidden)||data.hidden<2||data.hidden>2048||typeof data.evaluation_text!=='string'||!Array.isArray(data.cells))return false;
  const chars=Array.from(data.evaluation_text);
  return chars.length>=2&&chars.length===data.cells.length&&data.cells.every(row=>Array.isArray(row)&&row.length===data.hidden&&row.every(Number.isFinite))&&
    Number.isInteger(data.evaluation_oov)&&data.evaluation_oov>=0&&data.evaluation_oov<=chars.length&&
    Number.isFinite(data.incremental_logits_max_error)&&data.incremental_logits_max_error>=0&&data.incremental_logits_max_error<=1e-4&&
    Number.isFinite(data.incremental_cell_max_error)&&data.incremental_cell_max_error>=0&&data.incremental_cell_max_error<=1e-4;
}

export default function CharacterCellActivations({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const data: CellReport = characterActivations;
  if(!validReport(data))return <p role="alert">{en?"There is no valid activation report. Run the character lab and provide its genuine output.":"No hay un informe válido de activaciones. Ejecuta el laboratorio de caracteres y aporta su salida auténtica."}</p>;
  return <ValidCells data={data} en={en}/>;
}

function ValidCells({data,en}:{data:CellReport;en:boolean}) {
  const [cell,setCell]=useState(0),[position,setPosition]=useState(0);
  const chars=Array.from(data.evaluation_text), values=data.cells.map(row=>row[cell]);
  const min=Math.min(...values),max=Math.max(...values),scale=Math.max(Math.abs(min),Math.abs(max),1e-12);
  const background=(value:number)=>`color-mix(in srgb, ${value<0?'var(--viz-2)':'var(--viz-1)'} ${Math.min(65,65*Math.abs(value)/scale)}%, var(--surface))`;
  const character=chars[position]==='\n'?(en?"newline":"salto de línea"):chars[position]===' '?(en?"space":"espacio"):chars[position];
  const reset=()=>{setCell(0);setPosition(0);};
  return <Widget layout="bottom" ariaLabel={en?"LSTM cell activation on Python code":"Activación de celdas de LSTM sobre código Python"} onReset={reset}
    hint={en?"Choose a cell and move through the evaluation example characters.":"Elige una celda y recorre los caracteres del ejemplo de evaluación."}
    controls={<><Slider label={en?"Memory unit":"Unidad de memoria"} min={0} max={data.hidden-1} step={1} value={cell} onChange={setCell}/><Slider label={en?"Observed character":"Carácter observado"} min={0} max={chars.length-1} step={1} value={position} onChange={setPosition} format={v=>`${v+1} / ${chars.length}`}/></>}
    readouts={<><Readout label={en?"Selected character":"Carácter seleccionado"} value={character}/><Readout label={en?"Cell state c":"Estado de celda c"} value={num(values[position],4)}/><Readout label={en?"Range of this unit":"Rango de esta unidad"} value={`${num(min,3)} ${en ? "to" : "a"} ${num(max,3)}`}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Real lab report: {data.short ? "short verification run" : "local training"}, {data.training_steps} updates, seed {data.seed}, {data.hidden} units and {data.evaluation_oov} out-of-vocabulary characters in the example. State is shown after processing each character.</> : <>Informe real del laboratorio: {data.short?'ejecución corta de verificación':'entrenamiento local'}, {data.training_steps} actualizaciones, semilla {data.seed}, {data.hidden} unidades y {data.evaluation_oov} caracteres fuera del vocabulario en el ejemplo. El estado corresponde a después de procesar cada carácter.</>}</p>
    <p style={{fontSize:'var(--text-sm)'}}>{en ? <>Evaluation code, colored by state of unit {cell}:</> : <>Código de evaluación, coloreado por el estado de la unidad {cell}:</>}</p>
    <pre aria-label={data.evaluation_text} style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',border:'1px solid var(--line)',borderRadius:6,padding:10,fontSize:'var(--text-sm)',lineHeight:1.7,background:'var(--surface)'}}>{chars.map((char,i)=><span key={i} aria-hidden="true" title={`${en ? "Position" : "Posición"} ${i+1}: ${num(values[i],4)}`} style={{background:background(values[i]),color:'var(--ink)',outline:i===position?'2px solid var(--ink)':'none'}}>{char}</span>)}</pre>
    <p style={{fontSize:'var(--text-sm)'}}>{en ? <><span style={{color:"var(--viz-2)"}}>●</span> Negative <span style={{color:"var(--viz-1)",marginLeft:12}}>●</span> Positive. Intensity uses the maximum absolute value of this unit in the text; colors are not comparable as absolute magnitudes across units.</> : <><span style={{color:'var(--viz-2)'}}>●</span> Negativo <span style={{color:'var(--viz-1)',marginLeft:12}}>●</span> Positivo. La intensidad usa el máximo valor absoluto de esta unidad en el texto; los colores no son comparables como magnitud absoluta entre unidades.</>}</p>
    <details style={{fontSize:'var(--text-sm)'}}><summary>{en?"View values and provenance":"Ver valores y procedencia"}</summary><p>{en ? <>Training source: {data.source_name}, SHA-256 {data.source_sha256}, Python {data.python}, PyTorch {data.torch}. Windows of {data.window}, batch {data.batch}; maximum incremental parity error in logits {num(data.incremental_logits_max_error,7)} and state {num(data.incremental_cell_max_error,7)}.</> : <>Fuente de entrenamiento: {data.source_name}, SHA-256 {data.source_sha256}, Python {data.python}, PyTorch {data.torch}. Ventanas de {data.window}, lote {data.batch}; paridad incremental máxima en logits {num(data.incremental_logits_max_error,7)} y estado {num(data.incremental_cell_max_error,7)}.</>}</p><div style={{overflowX:'auto',maxHeight:240,overflowY:'auto'}}><table style={{width:'100%',borderCollapse:'collapse'}}><thead><tr><th scope="col">{en?"Position":"Posición"}</th><th scope="col">{en?"Character":"Carácter"}</th><th scope="col">c</th></tr></thead><tbody>{chars.map((char,i)=><tr key={i} style={{borderTop:'1px solid var(--line)'}}><td style={{textAlign:'center'}}>{i+1}</td><td style={{textAlign:'center'}}>{char==='\n'?(en?"newline":"salto de línea"):char===' '?(en?"space":"espacio"):char}</td><td style={{textAlign:'center'}}>{num(values[i],5)}</td></tr>)}</tbody></table></div></details>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The full training source is not included in the report. The complete example does not literally appear in that file, though partial overlap is not ruled out. An activation visually aligned with quotes or parentheses in this fragment does not demonstrate that the unit generally detects that property. The short run only verifies the pipeline.</> : <>La fuente completa de entrenamiento no se incorpora al informe. El ejemplo completo no aparece literalmente en ese archivo, aunque no se descarta coincidencia parcial. Una activación visualmente alineada con comillas o paréntesis en este fragmento no demuestra que la unidad detecte esa propiedad en general. La ejecución corta solo comprueba el recorrido.</>}</p>
  </Widget>;
}
