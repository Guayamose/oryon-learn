import NoiseCalculatorEnglish from './NoiseCalculator.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';

function rdp(a:number,q:number,s:number){let lc=0;const z:number[]=[];for(let j=0;j<=a;j++){if(j)lc+=Math.log(a-j+1)-Math.log(j);z.push(lc+j*Math.log(q)+(a-j)*Math.log1p(-q)+j*(j-1)/(2*s*s));}const m=Math.max(...z);return(m+Math.log(z.reduce((sum,v)=>sum+Math.exp(v-m),0)))/(a-1);}
function epsilon(q:number,s:number,steps:number,delta:number){let best=Infinity;for(let a=2;a<=64;a++)best=Math.min(best,steps*rdp(a,q,s)+Math.log(1/delta)/(a-1));return best;}
function NoiseCalculatorSpanish(){
 const [N,setN]=useState(10000),[batch,setBatch]=useState(500),[epochs,setEpochs]=useState(3),[target,setTarget]=useState(5),[power,setPower]=useState(5);
 const q=batch/N,steps=Math.ceil(epochs/q),delta=10**(-power);let lo=.2,hi=50;
 const possible=epsilon(q,hi,steps,delta)<=target;
 if(possible)for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(epsilon(q,mid,steps,delta)>target)lo=mid;else hi=mid;}
 const shown=Math.ceil(hi*1e6)/1e6;
 return <Widget layout="bottom" hint="Solo Poisson y vecindad añadir/quitar; la cota usa órdenes enteros 2 a 64 y conversión estándar. No contabiliza selección de hiperparámetros." onReset={()=>{setN(10000);setBatch(500);setEpochs(3);setTarget(5);setPower(5);}}
  controls={<><Slider label="N público" value={N} min={1000} max={10000} step={1000} onChange={setN}/><Slider label="Lote esperado" value={batch} min={50} max={500} step={50} onChange={setBatch}/><Slider label="Épocas esperadas" value={epochs} min={1} max={10} step={1} onChange={setEpochs}/><Slider label="ε objetivo" value={target} min={.5} max={10} step={.5} onChange={setTarget}/><Slider label="δ = 10^(−valor)" value={power} min={3} max={9} step={1} onChange={setPower}/></>}
  readouts={<><Readout label="q y pasos" value={`${num(q,3)} · ${steps}`}/><Readout label="σ aproximado" value={possible?num(shown,6):'fuera de la rejilla'}/><Readout label="Desviación sobre media, C=1" value={possible?num(shown/batch,6):'no disponible'}/></>}>
  <div style={{padding:'1rem'}}>Búsqueda binaria de σ en [0,2; 50], mostrada con seis decimales redondeados hacia arriba. Es un cálculo en punto flotante, no una certificación numérica. El ruido añadido a la suma tiene desviación σC por coordenada; dividir por el lote esperado público produce σC/(qN). La curva depende del número de pasos realmente realizado y del método de contabilización.</div>
 </Widget>;
}


export default function NoiseCalculator({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <NoiseCalculatorEnglish /> : <NoiseCalculatorSpanish />;
}
