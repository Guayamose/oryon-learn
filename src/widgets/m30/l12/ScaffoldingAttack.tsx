import ScaffoldingAttackEnglish from './ScaffoldingAttack.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, BarChart, Readout, num } from '@/widgets/kit';

type Row=[number,number,number];
const observed:Row[]=[[0,0,0],[0,0,1],[1,1,0],[1,1,1]];
const bit=(m:number,j:number)=>(m&(1<<j))!==0;
const weight=(n:number)=>n===1?1/6:1/3;
/** Juego finito exacto con un detector probabilístico y distribución explícita. */
function ScaffoldingAttackSpanish(){
  const [q,setQ]=useState(.9),[mode,setMode]=useState<'marginal'|'condicional'>('marginal'),[model,setModel]=useState<'oculto'|'sesgado'>('oculto');
  const x:Row=[1,1,0];
  const f=(r:Row)=>{if(model==='sesgado')return r[0];const p=r[0]===r[1]?q:1-q;return p*r[0]+(1-p)*r[2]};
  const value=(mask:number)=>{
    const pool=mode==='condicional'?observed.filter(r=>r.every((v,j)=>!bit(mask,j)||v===x[j])):observed;
    return pool.reduce((s,r)=>{const z=r.map((v,j)=>bit(mask,j)?x[j]:v) as Row;return s+f(z)},0)/pool.length;
  };
  const phi=[0,1,2].map(j=>{let s=0;for(let mask=0;mask<8;mask++){if(bit(mask,j))continue;let n=0;for(let k=0;k<3;k++)if(bit(mask,k))n++;s+=weight(n)*(value(mask|(1<<j))-value(mask))}return s});
  const coupled=f([1,1,0])-f([0,0,0]);
  return <Widget layout="bottom" hint="El detector es un modelo explícito: devuelve q en pares coherentes y 1−q en incoherentes. Compara juegos, no presupongas que uno revela siempre la variable sensible."
    onReset={()=>{setQ(.9);setMode('marginal');setModel('oculto')}}
    controls={<><Slider label="Separación del detector q" value={q} min={.5} max={1} step={.05} onChange={setQ}/><Segmented label="Juego" value={mode} onChange={setMode} options={[{value:'marginal',label:'Marginal'},{value:'condicional',label:'Condicional'}]}/><Segmented label="Modelo" value={model} onChange={setModel} options={[{value:'oculto',label:'Andamiaje'},{value:'sesgado',label:'Sensible'}]}/></>}
    readouts={<><Readout label="Predicción factual" value={num(f(x),3)}/><Readout label="Cambio acoplado de grupo y proxy" value={num(coupled,3)}/><Readout label="Suma de atribuciones" value={num(phi.reduce((a,b)=>a+b,0),3)}/></>}>
    <BarChart data={[{label:'Grupo',value:phi[0]},{label:'Proxy',value:phi[1]},{label:'Neutra',value:phi[2]}]}/>
  </Widget>;
}


export default function ScaffoldingAttack({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <ScaffoldingAttackEnglish /> : <ScaffoldingAttackSpanish />;
}
