import {useState} from 'react';
import {Widget, Slider, Segmented, LineChart, Readout, num, rng} from '@/widgets/kit';

const ns=[1,2,4,8,16,32,64,128];
function curves(lambda:number){
  const random=rng(9981).uniform;
  const gold=ns.map(()=>0),proxy=ns.map(()=>0), trials=1500;
  for(let t=0;t<trials;t++){
    let best=-Infinity,chosen=0,j=0;
    for(let i=1;i<=128;i++){
      const x=Math.sqrt(-2*Math.log(Math.max(random(),1e-12)))*Math.cos(2*Math.PI*random());
      const truth=-((x-1)**2),score=truth+lambda*x;
      if(score>best){best=score;chosen=truth;}
      if(i===ns[j]){gold[j]+=chosen;proxy[j]+=best;j++;}
    }
  }
  return {gold:gold.map(v=>v/trials),proxy:proxy.map(v=>v/trials)};
}
export default function ProxyGold({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [lambda,setLambda]=useState(3),[axis,setAxis]=useState('n');
  const {gold,proxy}=curves(lambda), coord=(n:number)=>axis==='n'?n:Math.log(n)-(n-1)/n;
  const xs=ns.map(coord), xmax=axis==='n'?128:coord(128);
  const series=[{name:(en ? 'Gold' : 'Oro'),points:xs.map((x,i)=>[x,gold[i]] as [number,number]),color:'var(--viz-1)'},{name:'Proxy',points:xs.map((x,i)=>[x,proxy[i]] as [number,number]),color:'var(--viz-2)'}];
  return <Widget locale={locale} layout="bottom" hint={en ? "Synthetic simulation: normal x, gold = −(x−1)² and proxy = gold + λx. Each N uses the prefix of the same 1,500 lists." : "Simulación sintética: x normal, oro = −(x−1)² y proxy = oro + λx. Cada N usa el prefijo de las mismas 1500 listas."} onReset={()=>{setLambda(3);setAxis('n');}}
    controls={<><Slider label={en ? "Weight λ of spurious signal" : "Peso λ de la señal espuria"} min={0} max={5} step={.1} value={lambda} onChange={setLambda}/><Segmented label={en ? "Horizontal axis" : "Eje horizontal"} value={axis} onChange={setAxis} options={[{value:'n',label:'N'},{value:'kl',label:(en ? 'Theoretical KL' : 'KL teórica')}]}/></>}
    readouts={<><Readout label={en ? "Gold at N=1" : "Oro en N=1"} value={num(gold[0],2)}/><Readout label={en ? "Gold at N=128" : "Oro en N=128"} value={num(gold[7],2)}/><Readout label={en ? "Continuous KL at N=128" : "KL continua en N=128"} value={num(coord(128)===128?Math.log(128)-127/128:coord(128),2)}/></>}>
    <LineChart series={series} x={{label:axis==='n'?(en ? 'N (logarithmic)' : 'N (logarítmico)'):(en ? 'Continuous KL' : 'KL continua'),domain:axis==='n'?[1,xmax]:[0,xmax],log:axis==='n'}} y={{label:(en ? 'Mean reward' : 'Recompensa media')}}/>
  </Widget>;
}
