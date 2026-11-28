import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,Button,Readout,LineChart} from '@/widgets/kit';
import {casinoModel,infer,simulate} from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function DishonestCasino({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [p,setP]=useState(.05),[q,setQ]=useState(.1),[seed,setSeed]=useState(7);
 const data=useMemo(()=>simulate(casinoModel(.05,.1),100,seed),[seed]);
 const r=useMemo(()=>infer(casinoModel(p,q),data.obs),[p,q,data]);
 const series=(name:string,a:number[],color:string)=>({name,points:a.map((v,i)=>[i+1,v] as [number,number]),color});
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Change inference-model transitions or generate another sequence. The truth is synthetic and shown for comparison.':'Cambia las transiciones del modelo de inferencia o genera otra secuencia. La verdad es sintética y se muestra para comparar.'} onReset={()=>{setP(.05);setQ(.1);setSeed(7);}} controls={<><Slider label={en?'Fair to loaded':'Justo a cargado'} min={.01} max={.3} step={.01} value={p} onChange={setP}/><Slider label={en?'Loaded to fair':'Cargado a justo'} min={.01} max={.3} step={.01} value={q} onChange={setQ}/><Button onClick={()=>setSeed(seed+1)}>{en?'Another sequence':'Otra secuencia'}</Button></>} readouts={<><Readout label={en?'Seed':'Semilla'} value={String(seed)}/><Readout label={en?'Log likelihood':'Log-verosimilitud'} value={r.loglik.toFixed(2)}/><Readout label={en?'Time with truly loaded die':'Tiempo con dado cargado real'} value={String(data.states.reduce((a,b)=>a+b,0))}/></>}>
 <LineChart height={300} x={{label:en?'roll':'tirada'}} y={{label:en?'state / probability':'estado / probabilidad',domain:[0,1]}} series={[series(en?'Filtering P(loaded)':'Filtrado P(cargado)',r.f.map(v=>v[1]),'var(--viz-1)'),series(en?'Smoothing P(loaded)':'Suavizado P(cargado)',r.gamma.map(v=>v[1]),'var(--viz-5)'),series('Viterbi 0/1',r.path,'var(--viz-2)'),series(en?'True state 0/1':'Estado verdadero 0/1',data.states,'var(--viz-3)')]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'100 synthetic rolls: fair is uniform; loaded has probability 0.5 for six and 0.1 for each other face. The generating chain uses 0.05 and 0.10 as switch probabilities. Lines connect discrete times; smoothing also uses future rolls.':'100 tiradas sintéticas: justo uniforme; cargado con probabilidad 0.5 para el seis y 0.1 para cada otra cara. La cadena generadora usa 0.05 y 0.10 como probabilidades de cambio. Las curvas lineales unen tiempos discretos; suavizar usa también tiradas futuras.'}</p>
 </Widget>;
}
