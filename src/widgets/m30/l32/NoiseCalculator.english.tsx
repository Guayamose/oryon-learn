import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';

function rdp(a:number,q:number,s:number){let lc=0;const z:number[]=[];for(let j=0;j<=a;j++){if(j)lc+=Math.log(a-j+1)-Math.log(j);z.push(lc+j*Math.log(q)+(a-j)*Math.log1p(-q)+j*(j-1)/(2*s*s));}const m=Math.max(...z);return(m+Math.log(z.reduce((sum,v)=>sum+Math.exp(v-m),0)))/(a-1);}
function epsilon(q:number,s:number,steps:number,delta:number){let best=Infinity;for(let a=2;a<=64;a++)best=Math.min(best,steps*rdp(a,q,s)+Math.log(1/delta)/(a-1));return best;}
export default function NoiseCalculator(){
 const [N,setN]=useState(10000),[batch,setBatch]=useState(500),[epochs,setEpochs]=useState(3),[target,setTarget]=useState(5),[power,setPower]=useState(5);
 const q=batch/N,steps=Math.ceil(epochs/q),delta=10**(-power);let lo=.2,hi=50;
 const possible=epsilon(q,hi,steps,delta)<=target;
 if(possible)for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(epsilon(q,mid,steps,delta)>target)lo=mid;else hi=mid;}
 const shown=Math.ceil(hi*1e6)/1e6;
 return <Widget locale="en" layout="bottom" hint="Poisson sampling and add/remove adjacency only; the bound uses integer orders 2 to 64 and standard conversion. Hyperparameter selection is not included." onReset={()=>{setN(10000);setBatch(500);setEpochs(3);setTarget(5);setPower(5);}}
  controls={<><Slider label="Public N" value={N} min={1000} max={10000} step={1000} onChange={setN}/><Slider label="Expected batch" value={batch} min={50} max={500} step={50} onChange={setBatch}/><Slider label="Expected epochs" value={epochs} min={1} max={10} step={1} onChange={setEpochs}/><Slider label="Target ε" value={target} min={.5} max={10} step={.5} onChange={setTarget}/><Slider label="δ = 10^(−value)" value={power} min={3} max={9} step={1} onChange={setPower}/></>}
  readouts={<><Readout label="q and steps" value={`${num(q,3)} · ${steps}`}/><Readout label="Approximate σ" value={possible?num(shown,6):"outside search range"}/><Readout label="Noise standard deviation on mean, C=1" value={possible?num(shown/batch,6):"not available"}/></>}>
  <div style={{padding:'1rem'}}>Binary search for σ in [0.2, 50], shown with six decimals rounded up. It is a floating point calculation, not a numerical certification. The noise added to the sum has standard deviation σC per coordinate; dividing by the public expected batch size gives σC/(qN). The curve depends on the number of steps actually performed and the accounting method.</div>
 </Widget>;
}
