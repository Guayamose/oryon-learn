import RareBoundsEnglish from './RareBounds.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget, Slider, LineChart, Readout, num} from '@/widgets/kit';

function cdf(k:number,n:number,p:number){
  if(p<=0)return 1;if(p>=1)return k>=n?1:0;
  let term=Math.exp(n*Math.log1p(-p)),sum=term;
  for(let i=0;i<k;i++){term*=((n-i)/(i+1))*p/(1-p);sum+=term;}
  return Math.min(1,sum);
}
function upper(k:number,n:number){
  if(k>=n)return 1;
  let lo=0,hi=1;
  for(let i=0;i<50;i++){const mid=(lo+hi)/2;if(cdf(k,n,mid)>.05)lo=mid;else hi=mid;}
  return (lo+hi)/2;
}
function RareBoundsSpanish(){
  const [n,setN]=useState(1000),[k,setK]=useState(0),[target,setTarget]=useState(.001);
  const ns=[10,20,50,100,200,500,1000,2000,5000,10000];
  const exact=ns.map(x=>[x,upper(Math.min(k,x),x)] as [number,number]);
  const rule=ns.map(x=>[x,Math.min(1,3/x)] as [number,number]);
  const required=Math.floor(Math.log(.05)/Math.log1p(-target))+1;
  return <Widget layout="bottom" hint="Cota binomial unilateral del 95 %. La regla del tres es una aproximación solo para cero fallos; las pruebas deben ser independientes y representativas." onReset={()=>{setN(1000);setK(0);setTarget(.001);}}
    controls={<><Slider label="Número de pruebas" min={10} max={10000} step={10} value={n} onChange={setN}/><Slider label="Fallos observados" min={0} max={9} step={1} value={k} onChange={setK}/><Slider label="Objetivo de cota" min={.001} max={.05} step={.001} value={target} onChange={setTarget} format={v=>num(v,3)}/></>}
    readouts={<><Readout label="Cota exacta unilateral" value={num(upper(k,n),4)}/><Readout label="Regla del tres si k=0" value={num(Math.min(1,3/n),4)}/><Readout label="Pruebas sin fallos para bajar del objetivo" value={String(required)}/></>}>
    <LineChart series={[{name:'Cota exacta',points:exact,color:'var(--viz-1)'},{name:'3/n (cero fallos)',points:rule,color:'var(--viz-2)',dashed:true}]} x={{label:'Pruebas (logarítmico)',domain:[10,10000],log:true}} y={{label:'Cota superior',domain:[.0001,1],log:true}} marker={n}/>
  </Widget>;
}


export default function RareBounds({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <RareBoundsEnglish /> : <RareBoundsSpanish />;
}
