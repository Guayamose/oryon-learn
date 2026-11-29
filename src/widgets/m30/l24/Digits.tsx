import DigitsEnglish from './Digits.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useRef,useState,type PointerEvent} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from './digits.json';
const W1=data.weights[0],W2=data.weights[1],b1=data.biases[0],b2=data.biases[1];
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
function forward(x:number[]){
 const h=b1.map((b,j)=>Math.max(0,b+x.reduce((s,v,i)=>s+v*W1[i][j],0)));
 const z=b2.map((b,k)=>b+h.reduce((s,v,j)=>s+v*W2[j][k],0)),m=Math.max(...z),a=z.map(v=>Math.exp(v-m)),sum=a.reduce((s,v)=>s+v,0);
 return {h,z,p:a.map(v=>v/sum)};
}
function back(x:number[],dz:number[]){const {h}=forward(x),dh=h.map((v,j)=>v>0?dz.reduce((s,g,k)=>s+g*W2[j][k],0):0);return x.map((_,i)=>dh.reduce((s,g,j)=>s+g*W1[i][j],0));}
function pred(x:number[]){const p=forward(x).p,k=p.indexOf(Math.max(...p));return {k,p:p[k]};}
function grad(x:number[],y:number){const p=forward(x).p;p[y]-=1;return back(x,p);}
function project(x:number[],base:number[],e:number,norm:number){let d=x.map((v,i)=>v-base[i]);if(norm===0)d=d.map(v=>Math.max(-e,Math.min(e,v)));else{let n=Math.hypot(...d);if(n>e&&n>0)d=d.map(v=>v*e/n);}return d.map((v,i)=>clamp(base[i]+v));}
function direction(g:number[],norm:number){if(norm===0)return g.map(Math.sign);let n=Math.hypot(...g);return g.map(v=>n?v/n:0);}
function pgd(base:number[],y:number,e:number,norm:number,steps:number){
 let best=base.slice(),bestP=forward(base).p[y],bestBad=pred(base).k!==y;let state=1234567;
 for(let restart=0;restart<2;restart++){
  let x=restart===0?base.slice():project(base.map(v=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return v+(state/4294967296*2-1)*e;}),base,e,norm);
  for(let t=0;t<steps;t++){
   let g=direction(grad(x,y),norm);x=project(x.map((v,i)=>v+(e/4)*g[i]),base,e,norm);
   let p=forward(x).p[y],bad=pred(x).k!==y;
   if((bad&&!bestBad)||(bad===bestBad&&p<bestP)){best=x.slice();bestP=p;bestBad=bad;}
  }
 }return best;
}
function cw(base:number[],target:number){
 let best:number[]|null=null,bestDist=Infinity;
 for(const c of [.1,1,10,100]){
  let w=base.map(x=>Math.atanh(2*Math.min(1-1e-6,Math.max(1e-6,x))-1)),m=w.map(()=>0),v=w.map(()=>0);
  for(let t=1;t<=100;t++){
   let tan=w.map(Math.tanh),x=tan.map(z=>(z+1)/2),out=forward(x),other=out.z.reduce((best,z,i)=>i!==target&&(best<0||z>out.z[best])?i:best,-1),margin=out.z[other]-out.z[target];
   let dist=x.reduce((s,z,i)=>s+(z-base[i])**2,0);if(pred(x).k===target&&dist<bestDist){best=x.slice();bestDist=dist;}
   let dz=out.z.map(()=>0);if(margin>0){dz[other]=1;dz[target]=-1;}let gz=back(x,dz);
   for(let i=0;i<w.length;i++){let g=(2*(x[i]-base[i])+c*gz[i])*.5*(1-tan[i]*tan[i]);m[i]=.9*m[i]+.1*g;v[i]=.999*v[i]+.001*g*g;w[i]-=.05*(m[i]/(1-.9**t))/(Math.sqrt(v[i]/(1-.999**t))+1e-8);}
  }
 }return best;
}
function Tiles({x,label,delta=false}:{x:number[],label:string,delta?:boolean}){return <div><p style={{fontSize:'.8rem',margin:'.4rem 0'}}>{label}</p><div role="img" aria-label={label} style={{display:'grid',gridTemplateColumns:'repeat(8,1fr)',width:'min(100%, 150px)',aspectRatio:'1',background:'#111'}}>{x.map((v,i)=><span key={i} style={{background:delta?`rgb(${Math.round(255*Math.max(0,v))},${Math.round(255*Math.max(0,-v))},0)`:`rgb(${Math.round(clamp(v)*255)},${Math.round(clamp(v)*255)},${Math.round(clamp(v)*255)})`}}/>)}</div></div>}
function DigitsSpanish(){
 const [sample,setSample]=useState(3),[label,setLabel]=useState(3),[target,setTarget]=useState(8),[attack,setAttack]=useState(1),[norm,setNorm]=useState(0),[eps,setEps]=useState(15),[pixels,setPixels]=useState(data.examples[3].pixels),[adv,setAdv]=useState<number[]|null>(null),[note,setNote]=useState(''),grid=useRef<HTMLDivElement>(null);
 const clean=pred(pixels),attacked=adv?pred(adv):null,e=eps/100;
 function choose(i:number){setSample(i);setLabel(i);setPixels(data.examples[i].pixels.slice());setAdv(null);setNote('');}
 function paint(ev:PointerEvent<HTMLDivElement>){const r=grid.current?.getBoundingClientRect();if(!r)return;const col=Math.floor((ev.clientX-r.left)/r.width*8),row=Math.floor((ev.clientY-r.top)/r.height*8);if(col<0||col>7||row<0||row>7)return;setPixels(old=>{const next=old.slice();next[row*8+col]=1;return next});setAdv(null);setNote('');}
 function run(){if(attack===2&&target===clean.k){setAdv(null);setNote('La clase objetivo ya coincide con la predicción inicial; elige otra.');return;}let a:number[]|null;if(attack===0){const g=direction(grad(pixels,label),norm);a=project(pixels.map((v,i)=>v+e*g[i]),pixels,e,norm);}else if(attack===1)a=pgd(pixels,label,e,norm,20);else a=cw(pixels,target);if(a){setAdv(a);setNote(attack===2?'Objetivo alcanzado; se muestran los mejores intentos entre cuatro constantes.':'Ataque ejecutado.');}else{setAdv(null);setNote('No se encontró el objetivo con estas cuatro constantes y 100 pasos.');}}
 let delta=adv?adv.map((v,i)=>v-pixels[i]):pixels.map(()=>0),linf=Math.max(...delta.map(Math.abs)),l2=Math.hypot(...delta);
 return <Widget hint="Carga un ejemplo o dibuja sobre la rejilla; FGSM y PGD son no dirigidos, C&W busca la clase objetivo." onReset={()=>{setAttack(1);setNorm(0);setEps(15);setTarget(8);choose(3)}} controls={<><Slider label="Ejemplo / etiqueta" min={0} max={9} step={1} value={sample} onChange={choose}/><Slider label="Etiqueta de referencia" min={0} max={9} step={1} value={label} onChange={v=>{setLabel(v);setAdv(null);setNote('')}}/><Slider label="Ataque: 0 FGSM, 1 PGD, 2 C&W" min={0} max={2} step={1} value={attack} onChange={v=>{setAttack(v);setAdv(null);setNote('')}}/><Slider label="Norma: 0 L∞, 1 L2 (FGSM/PGD)" min={0} max={1} step={1} value={norm} onChange={v=>{setNorm(v);setAdv(null);setNote('')}}/><Slider label="ε × 100 (FGSM/PGD)" min={0} max={30} step={1} value={eps} onChange={v=>{setEps(v);setAdv(null);setNote('')}}/><Slider label="Objetivo C&W" min={0} max={9} step={1} value={target} onChange={v=>{setTarget(v);setAdv(null);setNote('')}}/></>} readouts={<><Readout label="Predicción original" value={`${clean.k} (${num(clean.p*100,1)} %)`}/><Readout label="Predicción atacada" value={attacked?`${attacked.k} (${num(attacked.p*100,1)} %)`:'sin ataque'} emphasis/><Readout label="||δ||∞" value={num(linf,3)}/><Readout label="||δ||₂" value={num(l2,3)}/></>}>
 <div style={{padding:'1rem'}}><p>Dibuja en la rejilla de entrada con ratón o toque. Puedes activar cada celda con teclado.</p><div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:'.6rem'}}><div><p style={{fontSize:'.8rem',margin:'.4rem 0'}}>Entrada editable</p><div ref={grid} role="group" aria-label="Lienzo de 8 por 8" onPointerDown={ev=>{ev.currentTarget.setPointerCapture(ev.pointerId);paint(ev)}} onPointerMove={ev=>{if(ev.buttons||ev.pointerType==='touch'&&ev.pressure>0)paint(ev)}} style={{display:'grid',gridTemplateColumns:'repeat(8,1fr)',width:'min(100%, 150px)',aspectRatio:'1',touchAction:'none',background:'#111'}}>{pixels.map((v,i)=><button key={i} type="button" aria-label={`Fila ${Math.floor(i/8)+1}, columna ${i%8+1}`} onClick={ev=>{if(ev.detail===0){setPixels(old=>old.map((x,j)=>j===i?1-x:x));setAdv(null);setNote('')}}} style={{padding:0,border:'1px solid #333',minWidth:0,background:`rgb(${Math.round(v*255)},${Math.round(v*255)},${Math.round(v*255)})`}}/>)}</div></div><Tiles x={adv??pixels} label="Atacada"/><Tiles x={delta.map(v=>Math.max(-1,Math.min(1,v*4)))} label="δ × 4: rojo +, verde −" delta/></div><div style={{display:'flex',gap:'.5rem',flexWrap:'wrap',marginTop:'1rem'}}><button type="button" onClick={run} style={{padding:".45rem .7rem",borderRadius:6,border:"1px solid var(--line-strong)",background:"var(--viz-surface)",color:"var(--ink)"}}>Ejecutar ataque</button><button type="button" onClick={()=>{setPixels(Array(64).fill(0));setAdv(null);setNote('')}} style={{padding:".45rem .7rem",borderRadius:6,border:"1px solid var(--line-strong)",background:"var(--viz-surface)",color:"var(--ink)"}}>Borrar dibujo</button></div>{note&&<p role="status">{note}</p>}<p style={{color:'var(--ink-2)'}}>FGSM y PGD usan la norma y ε elegidos, con recorte a [0,1]. C&W es dirigido, minimiza L2 y no usa ε; prueba cuatro constantes y puede fallar. La confianza es del modelo, no una probabilidad de corrección garantizada.</p><p>Exactitud sobre 200 ejemplos de test, calculada aparte con L∞: azul FGSM, naranja PGD (12 pasos, tres inicios).</p><svg viewBox="0 0 400 175" role="img" aria-label="Exactitud empírica frente a epsilon" style={{width:'100%',maxWidth:450}}><line x1="35" y1="135" x2="365" y2="135" stroke="var(--ink-2)"/>{(['fgsm','pgd'] as const).map((key,j)=><polyline key={key} points={data.curve.map((r,i)=>`${r2(35+r.eps/.3*330)},${r2(135-r[key]*105)}`).join(' ')} fill="none" stroke={j===0?'var(--viz-1)':'var(--viz-2)'} strokeWidth="2"/>)}{data.curve.map((r,i)=><text key={r.eps} x={r2(35+r.eps/.3*330)} y="155" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{r.eps}</text>)}<text x="9" y="33" fill="var(--ink-2)" fontSize="10">1</text><text x="9" y="138" fill="var(--ink-2)" fontSize="10">0</text></svg><p style={{color:'var(--ink-2)'}}>Datos sklearn digits, pixeles divididos por 16; partición y entrenamiento fijados. La exactitud incluye errores limpios y es una cota superior empírica de robustez frente a estos ataques, no una certificación.</p></div></Widget>
}


export default function Digits({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <DigitsEnglish /> : <DigitsSpanish />;
}
