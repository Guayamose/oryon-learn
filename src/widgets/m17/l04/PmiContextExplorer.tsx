import { useMemo, useState } from 'react';
import { Readout, Slider, Widget, num, r2 } from '@/widgets/kit';

type Word='gato'|'perro'|'ave';
type Context='duerme'|'come'|'vuela';
const words:Word[]=['gato','perro','ave'];
const contexts:Context[]=['duerme','come','vuela'];
// Diez pares dirigidos de juguete, no observaciones de un corpus real.
const pairs:[Word,Context][]=[
  ['gato','duerme'],['gato','duerme'],['gato','come'],
  ['perro','come'],['perro','vuela'],['perro','vuela'],['perro','vuela'],
  ['ave','duerme'],['ave','vuela'],['ave','vuela'],
];

function analyze(alpha:number){
  const counts=words.map(word=>contexts.map(context=>pairs.filter(pair=>pair[0]===word&&pair[1]===context).length));
  const rows=counts.map(row=>row.reduce((a,b)=>a+b,0));
  const columns=contexts.map((_,j)=>counts.reduce((sum,row)=>sum+row[j],0));
  const weights=columns.map(count=>count**alpha),denominator=weights.reduce((a,b)=>a+b,0);
  const q=weights.map(weight=>weight/denominator);
  const cells=counts.map((row,i)=>row.map((count,j)=>{
    const joint=count/pairs.length,wordProbability=rows[i]/pairs.length,contextProbability=columns[j]/pairs.length;
    const pmi=count?Math.log((count/rows[i])/q[j]):-Infinity;
    return {count,joint,wordProbability,contextProbability,q:q[j],pmi,ppmi:Math.max(0,pmi)};
  }));
  return {counts,rows,columns,q,cells};
}
const displayPmi=(value:number)=>Number.isFinite(value)?num(value,3):'−∞';

export default function PmiContextExplorer(){
  const [alpha,setAlpha]=useState(1),[word,setWord]=useState<Word>('gato'),[context,setContext]=useState<Context>('duerme');
  const data=useMemo(()=>analyze(alpha),[alpha]);
  const i=words.indexOf(word),j=contexts.indexOf(context),selected=data.cells[i][j];
  const maxPpmi=Math.max(1,...data.cells.flat().map(cell=>cell.ppmi));
  const reset=()=>{setAlpha(1);setWord('gato');setContext('duerme');};
  return <Widget layout="bottom" ariaLabel="PMI y suavizado de la marginal de contexto" onReset={reset}
    hint="Selecciona un par en la matriz y cambia α para comparar la PMI empírica con la marginal suavizada."
    controls={<Slider label="Exponente de la marginal de contexto α" min={.1} max={2} step={.05} value={alpha} onChange={setAlpha} format={value=>num(value,2)}/>}
    readouts={<>
      <Readout label="Recuento del par" value={`${selected.count} / ${pairs.length}`}/>
      <Readout label="p(palabra, contexto)" value={num(selected.joint,4)}/>
      <Readout label="p(palabra)" value={num(selected.wordProbability,4)}/>
      <Readout label="p(contexto) empírica" value={num(selected.contextProbability,4)}/>
      <Readout label="qα(contexto)" value={num(selected.q,4)}/>
      <Readout label="PMIα, nats" value={displayPmi(selected.pmi)} emphasis/>
      <Readout label="PPMIα, nats" value={num(selected.ppmi,3)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Matriz construida con diez pares dirigidos de juguete: (gato, duerme) dos veces; (gato, come), (perro, come) y (ave, duerme) una vez cada uno; (perro, vuela) tres veces y (ave, vuela) dos. Las etiquetas son ilustrativas, no datos lingüísticos.</p>
    <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',textAlign:'center'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>Palabra / contexto</th>{contexts.map(item=><th scope="col" key={item}>{item}</th>)}</tr></thead><tbody>
      {words.map((item,row)=><tr key={item}><th scope="row" style={{textAlign:'left'}}>{item}</th>{contexts.map((next,column)=>{
        const cell=data.cells[row][column],active=item===word&&next===context;
        return <td key={next} style={{padding:3}}><button type="button" aria-pressed={active} aria-label={`${item}, ${next}: ${cell.count} pares, PPMI ${num(cell.ppmi,3)} nats`} onClick={()=>{setWord(item);setContext(next);}} style={{position:'relative',width:'100%',minWidth:74,minHeight:52,border:`${active?2:1}px solid ${active?'var(--accent)':'var(--line)'}`,borderRadius:4,background:'var(--surface)',color:'var(--ink)',cursor:'pointer',overflow:'hidden'}}>
          <span aria-hidden="true" style={{position:'absolute',inset:0,background:'var(--viz-1)',opacity:r2(.07+.5*cell.ppmi/maxPpmi)}}/><span style={{position:'relative',display:'block'}}>C = {cell.count}</span><span style={{position:'relative',display:'block',fontSize:'var(--text-xs)'}}>PPMI {num(cell.ppmi,2)}</span>
        </button></td>;
      })}</tr>)}
    </tbody></table></div>
    <p aria-live="polite" aria-atomic="true" style={{fontSize:'var(--text-sm)'}}>Par seleccionado: <strong>{word} → {context}</strong>. Fila: {data.rows[i]} pares; columna: {data.columns[j]} pares; total: {pairs.length}. PMIα: {displayPmi(selected.pmi)} nats; PPMIα: {num(selected.ppmi,3)} nats. El sombreado representa PPMI recortada; un par no observado y otro con PMI negativa pueden compartir valor cero.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Primero se normalizan las masas de pares dividiendo por {pairs.length}. La marginal de palabra procede de esas mismas parejas. Para los contextos se calcula qα(c) = C_c^α / Σ_j C_j^α; las tres q suman {num(data.q.reduce((a,b)=>a+b,0),4)}. A α = 1, q coincide con la marginal empírica. El ajuste no modifica los recuentos ni la conjunta.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>PMIα = ln[p(w,c)/(p(w)qα(c))] y PPMIα = max(PMIα, 0). Si el par tiene recuento cero, la PMI empírica extendida vale −∞ y la PPMI vale cero; aquí todas las marginales del vocabulario elegido son positivas. El valor elevado de un par raro no prueba causalidad ni sinonimia.</p>
  </Widget>;
}
