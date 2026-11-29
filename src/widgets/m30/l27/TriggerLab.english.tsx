import {useState} from 'react';
import {Widget,Slider,Segmented,Button,Readout,rng,num} from '@/widgets/kit';
import raw from './digit-fixture.json';
type Item=[number[],number];type Pos='right'|'left';type Pattern='solid'|'checker';
const data=raw as {train:Item[];test:Item[]};
function patched(a:number[],pos:Pos,size:number,opacity:number,pattern:Pattern){const x=a.map(v=>v/16),col=pos==='right'?8-size:0;for(let r=8-size;r<8;r++)for(let c=col;c<col+size;c++){const target=pattern==='solid'||(r+c)%2===0?1:0;x[r*8+c]=(1-opacity)*x[r*8+c]+opacity*target;}return x;}
function experiment(rate:number,pos:Pos,size:number,opacity:number,pattern:Pattern){
 const r=rng(42), ids=data.train.map((_,i)=>i).filter(i=>data.train[i][1]===0);
 for(let i=ids.length-1;i>0;i--){const j=r.int(0,i);[ids[i],ids[j]]=[ids[j],ids[i]];}
 const poison=new Set(ids.slice(0,Math.round(rate*data.train.length)));
 const rows=data.train.map(([x,y],i)=>({x:poison.has(i)?patched(x,pos,size,opacity,pattern):x.map(v=>v/16),y:poison.has(i)?1:y}));
 const w=Array(64).fill(0);let b=0;
 const predict=(x:number[])=>1/(1+Math.exp(-(b+x.reduce((s,v,i)=>s+v*w[i],0))));
 for(let epoch=0;epoch<35;epoch++){
  const order=rows.map((_,i)=>i);for(let i=order.length-1;i>0;i--){const j=r.int(0,i);[order[i],order[j]]=[order[j],order[i]];}
  for(const i of order){const {x,y}=rows[i],g=predict(x)-y;for(let j=0;j<64;j++)w[j]-=.06*(g*x[j]+.001*w[j]);b-=.06*g;}
 }
 const clean=data.test.filter(([x,y])=>(predict(x.map(v=>v/16))>=.5?1:0)===y).length/data.test.length;
 const nonzero=data.test.filter(([,y])=>!y);
 const asr=nonzero.filter(([x])=>predict(patched(x,pos,size,opacity,pattern))>=.5).length/nonzero.length;
 const moved=nonzero.filter(([x])=>predict(patched(x,pos==='right'?'left':'right',size,opacity,pattern))>=.5).length/nonzero.length;
 return {clean,asr,moved,n:poison.size};
}
/** Modelo binario propio: entrena en el navegador y mide un disparador visual inocuo. */
export default function TriggerLab(){
 const [rate,setRate]=useState(.1);const [pos,setPos]=useState<Pos>('right');const [size,setSize]=useState<'1'|'2'>('2');const [opacity,setOpacity]=useState(1);const [pattern,setPattern]=useState<Pattern>('solid');
 const [out,setOut]=useState<ReturnType<typeof experiment>|null>(null);
 const sample=data.test.find(([,y])=>!y)![0];const patch=patched(sample,pos,Number(size),opacity,pattern);
 return <Widget locale="en" layout="bottom" hint="Configure the patch and press Train. Metrics are recalculated on images not used for training." onReset={()=>{setRate(.1);setPos('right');setSize('2');setOpacity(1);setPattern('solid');setOut(null);}} controls={<><Slider label="Fraction of examples modified" min={0} max={.2} step={.02} value={rate} onChange={v=>{setRate(v);setOut(null);}}/><Segmented label="Position" value={pos} onChange={v=>{setPos(v);setOut(null);}} options={[{value:'left',label:"Left"},{value:'right',label:"Right"}]}/><Segmented label="Size" value={size} onChange={v=>{setSize(v);setOut(null);}} options={[{value:'1',label:'1×1'},{value:'2',label:'2×2'}]}/><Segmented label="Pattern" value={pattern} onChange={v=>{setPattern(v);setOut(null);}} options={[{value:'solid',label:"Solid"},{value:'checker',label:"Checkerboard"}]}/><Slider label="Opacity" min={.2} max={1} step={.2} value={opacity} onChange={v=>{setOpacity(v);setOut(null);}}/><Button onClick={()=>setOut(experiment(rate,pos,Number(size),opacity,pattern))}>Train</Button></>} readouts={out?<><Readout label="Modified examples" value={String(out.n)}/><Readout label="Clean accuracy" value={num(out.clean,3)}/><Readout label="Target rate with patch" value={num(out.asr,3)}/><Readout label="Target rate with shifted patch" value={num(out.moved,3)}/></>:<Readout label="State" value="Press Train"/>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'1rem',maxWidth:320,margin:'0 auto'}}>{[sample.map(v=>v/16),patch].map((arr,i)=><div key={i} style={{minWidth:0}}><p>{i?"With patch":"Original"}</p><div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',aspectRatio:'1'}}>{arr.map((v,j)=><div key={j} style={{background:`color-mix(in srgb,var(--ink) ${Math.round(v*100)}%,var(--viz-surface))`}}/>)}</div></div>)}</div>
 <p>The binary task distinguishes zero from the rest. Modified examples come from our data and are labeled zero; success is measured only on digits whose actual value is not zero.</p>
 </Widget>;
}
