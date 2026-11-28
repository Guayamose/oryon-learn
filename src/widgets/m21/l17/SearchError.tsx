import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num,LineChart} from '@/widgets/kit';
type Item={tokens:string[];p:number};
function decode(width:number,eos:number){
 let beam:Item[]=[{tokens:[],p:1}];
 for(let depth=0;depth<3;depth++){
  let candidates:Item[]=[];
  for(const h of beam){
   if(h.tokens.at(-1)==='EOS'){candidates.push(h);continue;}
   const options:[string,number][]=depth===0?[['A',1-eos],['EOS',eos]]:depth===1?[['B',.5],['EOS',.5]]:[['EOS',1]];
   for(const [token,p] of options)candidates.push({tokens:[...h.tokens,token],p:h.p*p});
  }
  beam=candidates.sort((a,b)=>b.p-a.p).slice(0,width);
 }
 return beam[0];
}
export default function SearchError({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [e,E]=useState(.4), widths=[1,2,3,4],results=widths.map(w=>decode(w,e)),quality=(x:Item)=>x.tokens.filter(t=>t==='A'||t==='B').length/2;
 return <Widget locale={locale} hint={tr("Modelo finito: EOS o A en la raíz; después de A, B o EOS equiprobables; EOS se fuerza al tercer paso. Calidad de juguete: fracción de la referencia A B encontrada.")} onReset={()=>E(.4)}
 controls={<Slider label={tr("Probabilidad inicial de EOS")} value={e} min={.1} max={.5} step={.05} onChange={E}/>}
 readouts={<><Readout label={tr("Haz 1")} value={results[0].tokens.join(' ')}/><Readout label={tr("Haz 4")} value={results[3].tokens.join(' ')}/><Readout label={tr("Log-probabilidad haz 4")} value={num(Math.log(results[3].p),3)}/></>}>
 <div style={{padding:'.5rem'}}><LineChart height={220} series={[{name:tr("Log-probabilidad del resultado"),color:'var(--viz-1)',points:results.map((x,i)=>[widths[i],Math.log(x.p)] as [number,number])}]} x={{label:tr("Ancho del haz"),domain:[1,4]}} y={{label:tr("Log-probabilidad"),domain:[-3,0]}}/><LineChart height={200} series={[{name:tr("Calidad de juguete"),color:'var(--viz-2)',points:results.map((x,i)=>[widths[i],quality(x)] as [number,number])}]} x={{label:tr("Ancho del haz"),domain:[1,4]}} y={{label:tr("Coincidencia con A B"),domain:[0,1]}}/><p>{""}{tr("El modo exacto es el máximo entre EOS con probabilidad")}{" "}{num(e,2)} {" "}{tr("y A B EOS o A EOS con probabilidad")}{" "}{num((1-e)/2,2)}{""}{tr(". La calidad impuesta aquí no es una métrica de traducción real.")}{""}</p></div>
 </Widget>;
}
