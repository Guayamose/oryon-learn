import {useState} from 'react';
import {Widget,Select,Readout} from '@/widgets/kit';
const q=101,u=[3,8,15,20],m=[[0,23,45,67],[0,0,11,31],[0,0,0,41],[0,0,0,0]],slopes=[7,13,19];
const mod=(x:number)=>((x%q)+q)%q;
const messages=u.map((value,i)=>mod(value+m[i].slice(i+1).reduce((a,b)=>a+b,0)-m.slice(0,i).reduce((a,row)=>a+row[i],0)));
export default function MaskRecovery(){
 const [drop,setDrop]=useState('none'),lost=drop==='0',active=lost?[1,2,3]:[0,1,2,3];
 const masks=slopes.map((a,j)=>{const s=m[0][j+1],share1=mod(s+a),share2=mod(s+2*a);return mod(2*share1-share2)});
 const masked=mod(active.reduce((sum,i)=>sum+messages[i],0)),correction=lost?mod(masks.reduce((a,b)=>a+b,0)):0;
 const total=mod(masked+correction),original=mod(active.reduce((sum,i)=>sum+u[i],0));
 return <Widget locale="en" layout="bottom" hint="Algebraic example with masks and fixed shares, not a secure cryptographic protocol." onReset={()=>setDrop('none')}
  controls={<Select label="Drop out before sending" value={drop} onChange={setDrop} options={[{value:'none',label:"None"},{value:'0',label:"Client 0"}]}/>}
  readouts={<><Readout label="Received sum" value={String(masked)}/><Readout label="Correction" value={String(correction)}/><Readout label="Recovered sum" value={String(total)}/><Readout label="Survivor sum" value={String(original)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>Updates and toy masks in Z₁₀₁. Each pair uses a mask with opposite signs. Masked messages by client: {messages.join(', ')}; {lost?"client 0 does not send":"everyone sends"}.</div>
   <div>{lost?`The masks of the pairs of 0 are recovered as ${masks.join(', ')} from two values of a linear polynomial per mask. The correction eliminates the masks that remained without counterpart.`:"With everyone present, the masks are canceled without reconstruction."}</div>
   <div>The shares and masks here are deterministic and public to be able to check the arithmetic. A real system needs secure key establishment, thresholds, and authentication; this figure does not provide those properties.</div></div>
 </Widget>;
}
