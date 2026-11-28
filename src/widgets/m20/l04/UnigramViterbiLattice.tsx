import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Slider, Widget, num, rng } from '@/widgets/kit';
import styles from './lattice.module.css';

const MODEL=[{token:'a',p:.20},{token:'b',p:.10},{token:'ab',p:.25},{token:'ba',p:.15},{token:'aba',p:.20},{token:'c',p:.10}];
type Edge={start:number;end:number;token:string;p:number};
type Partial={score:number;path:string[]}|null;
function graph(text:string){
  const chars=Array.from(text), n=chars.length;
  const edges:Edge[]=chars.flatMap((_,i)=>MODEL.filter(x=>chars.slice(i,i+Array.from(x.token).length).join('')===x.token).map(x=>({start:i,end:i+Array.from(x.token).length,...x})));
  const dp:Partial[]=Array(n+1).fill(null);dp[0]={score:0,path:[]};
  const snapshots:Partial[][]=[dp.slice()];
  for(let i=0;i<n;i++){
    for(const e of edges.filter(x=>x.start===i)){
      if(!dp[i])continue;
      const score=dp[i]!.score+Math.log(e.p),path=[...dp[i]!.path,e.token],old=dp[e.end];
      if(!old||score>old.score||(score===old.score&&path.join('\u0000')<old.path.join('\u0000')))dp[e.end]={score,path};
    }
    snapshots.push(dp.slice());
  }
  return {chars,edges,snapshots};
}
function backwards(n:number,edges:Edge[],alpha:number){
  const values=Array(n+1).fill(0);values[n]=1;
  for(let i=n-1;i>=0;i--)for(const e of edges.filter(x=>x.start===i))values[i]+=Math.pow(e.p,alpha)*values[e.end];
  return values;
}
function pathCount(n:number,edges:Edge[]){
  const count=Array(n+1).fill(0);count[n]=1;
  for(let i=n-1;i>=0;i--)for(const e of edges.filter(x=>x.start===i))count[i]+=count[e.end];
  return count[0];
}
function listPaths(n:number,edges:Edge[],limit:number){
  const out:{tokens:string[];weight:number}[]=[];
  const visit=(i:number,tokens:string[],weight:number)=>{
    if(out.length>=limit)return;
    if(i===n){out.push({tokens,weight});return;}
    for(const e of edges.filter(x=>x.start===i))visit(e.end,[...tokens,e.token],weight*e.p);
  };
  visit(0,[],1);return out;
}
function sample(n:number,edges:Edge[],alpha:number,seed:number){
  const beta=backwards(n,edges,alpha),random=rng(seed),output:string[]=[];
  if(beta[0]===0)return null;
  let i=0;
  while(i<n){
    const options=edges.filter(e=>e.start===i&&beta[e.end]>0);
    const draw=random.uniform()*beta[i];let sum=0,chosen=options[options.length-1];
    for(const e of options){sum+=Math.pow(e.p,alpha)*beta[e.end];if(draw<sum){chosen=e;break;}}
    output.push(chosen.token);i=chosen.end;
  }
  return output;
}
const INITIAL='aba';
export default function UnigramViterbiLattice({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [text,setText]=useState(INITIAL),[position,setPosition]=useState(0),[alpha,setAlpha]=useState(1),[draw,setDraw]=useState(0);
  const {chars,edges,snapshots}=useMemo(()=>graph(text),[text]);
  const n=chars.length, pos=Math.min(position,n), beta=backwards(n,edges,alpha), original=backwards(n,edges,1)[0];
  const count=pathCount(n,edges),paths=listPaths(n,edges,8),best=snapshots[n][n],prefix=snapshots[pos][pos];
  const sampled=sample(n,edges,alpha,2004+draw);
  const lineY=125, graphWidth=Math.max(360,n*90+60), x=(i:number)=>30+i*90;
  const edgeHeight=(e:Edge)=>25+30*(e.end-e.start-1);
  let selectedStart=0;
  const selected=new Set<string>();
  for(const token of prefix?.path??[]){const end=selectedStart+Array.from(token).length;selected.add(`${selectedStart}:${end}:${token}`);selectedStart=end;}
  return <Widget locale={locale} layout="bottom" hint={tr("Avanza Viterbi y cambia α para muestrear caminos completos.")} onReset={()=>{setText(INITIAL);setPosition(0);setAlpha(1);setDraw(0);}}
    controls={<><Slider label={tr("Posiciones procesadas")} min={0} max={Math.max(0,n)} step={1} value={pos} onChange={setPosition}/><Slider label={tr("Exponente de muestreo α")} min={0} max={4} step={.25} value={alpha} onChange={setAlpha}/></>}
    readouts={<><div>{""}{tr("Caminos completos")}{""}<br/><strong>{count}</strong></div><div>{""}{tr("Suma de pesos a α=1")}{""}<br/><strong>{num(original,6)}</strong></div><div>{""}{tr("Mejor camino final")}{""}<br/><strong>{best?num(Math.exp(best.score),6):tr("Sin cobertura")}</strong></div></>}>
    <label htmlFor="unigram-word"><strong>{""}{tr("Palabra editable")}{""}</strong></label>
    <input id="unigram-word" value={text} maxLength={12} onChange={e=>{setText(e.target.value);setPosition(0);setDraw(0);}} className={styles.wordInput}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Modelo explícito: a=.20, b=.10, ab=.25, ba=.15, aba=.20, c=.10. Cada arco consume un token; el texto se procesa por puntos de código. La entrada admite hasta 12 unidades UTF-16.")}{""}</p>
    {!count&&<p role="alert">{""}{tr("Ningún camino cubre esta palabra con el vocabulario indicado.")}{""}</p>}
    {n>3&&<p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Si la lattice no cabe, desplázala horizontalmente.")}{""}</p>}
    <div style={{overflowX:'auto'}}><svg viewBox={`0 0 ${graphWidth} 165`} role="img" aria-label={tr("Lattice de posiciones y subpalabras; los arcos resaltados forman el mejor prefijo procesado")} style={{width:'100%',maxWidth:graphWidth,minWidth:n>3?graphWidth:undefined,height:'auto',display:'block'}}>
      {edges.map((e,i)=>{const start=x(e.start),end=x(e.end),height=edgeHeight(e),active=selected.has(`${e.start}:${e.end}:${e.token}`);return <path key={i} d={`M ${start} ${lineY} Q ${(start+end)/2} ${lineY-height*2} ${end} ${lineY}`} fill="none" stroke={active?'var(--viz-1)':'var(--ink-3)'} strokeWidth={active?3:1.5}/>;})}
      {edges.map((e,i)=>{const center=(x(e.start)+x(e.end))/2,y=lineY-edgeHeight(e)-7;return <g key={i}><rect x={center-39} y={y-12} width="78" height="17" rx="3" fill="var(--surface)"/><text x={center} y={y} textAnchor="middle" fill="var(--ink)" fontSize="13">{e.token} ({num(e.p,2)})</text></g>;})}
      {Array.from({length:n+1},(_,i)=><g key={i}><circle cx={x(i)} cy={lineY} r="5" fill={i===pos?'var(--viz-1)':'var(--ink)'}/><text x={x(i)} y={lineY+22} textAnchor="middle" fill="var(--ink-2)" fontSize="13">{i}</text></g>)}
    </svg></div>
    <p style={{fontSize:'var(--text-sm)'}}>{""}{tr("Mejor prefijo hasta posición")}{" "}{pos}: <strong>{prefix?prefix.path.length?prefix.path.join(' | '):tr("(vacío)"):tr("sin camino")}</strong>{""}{tr(". Mejor camino completo:")}{" "}<strong>{best?best.path.length?best.path.join(' | '):tr("(vacío)"):tr("sin camino")}</strong>.</p>
    <div style={{display:'flex',gap:'.5rem',alignItems:'center',flexWrap:'wrap'}}><button type="button" onClick={()=>setDraw(x=>x+1)} disabled={!count} style={{border:'1px solid var(--line)',background:'var(--surface)',color:'var(--ink)',borderRadius:5,padding:'.4rem .6rem'}}>{""}{tr("Nueva muestra")}{""}</button><span style={{fontSize:'var(--text-sm)'}}>{""}{tr("Muestra (semilla")}{" "}{2004+draw}): <strong>{sampled?sampled.length?sampled.join(' | '):tr("(vacío)"):tr("sin camino")}</strong></span></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Se muestrea cada arco con probabilidad proporcional a p(token)")}{""}<sup>α</sup> {" "}{tr("por la suma de los pesos de sus continuaciones. α=0 es uniforme entre caminos completos; α=1 usa sus probabilidades posteriores. El resultado cambia al pulsar el botón.")}{""}</p>
    <div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}><strong>{""}{tr("Primeros caminos y posterior para α=")}{""}{num(alpha,2)}</strong>{paths.map((path,i)=><div key={i}>{path.tokens.join(' | ')||tr("(vacío)")}: {num(beta[0]?Math.pow(path.weight,alpha)/beta[0]:0,6)}</div>)}{count>paths.length&&<div>{""}{tr("Se muestran")}{" "}{paths.length} de {count} {" "}{tr("caminos.")}{""}</div>}</div>
  </Widget>;
}
