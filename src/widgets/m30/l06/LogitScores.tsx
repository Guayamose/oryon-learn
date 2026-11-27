import {useState} from 'react';
import {Widget, Plot, Contours, Draggable, Segmented, Slider, Readout, num, type Vec2} from '@/widgets/kit';
type Mode='msp'|'max'|'energy';
const scores=(x:number,y:number,c:number,scale:number)=>{
 const z=[x*scale+c,y*scale+c,c], m=Math.max(...z), lse=m+Math.log(z.reduce((s,v)=>s+Math.exp(v-m),0));
 return {msp:Math.exp(m-lse),max:m,energy:-lse};
};
/** Compara scores para logits (sx+c, sy+c, c), separando escala y desplazamiento común. */
export default function LogitScores(){
 const [p,setP]=useState<Vec2>([1.2,-.5]);const [mode,setMode]=useState<Mode>('msp');
 const [c,setC]=useState(0);const [scale,setScale]=useState(1);
 const s=scores(p[0],p[1],c,scale);
 const f=(x:number,y:number)=>scores(x,y,c,scale)[mode];
 const levels=mode==='msp'?[.4,.5,.6,.7,.8,.9]:mode==='max'?[-2,-1,0,1,2,3,4]:[-5,-4,-3,-2,-1,0,1];
 return <Widget layout="bottom" hint="Arrastra el punto y suma la misma constante a los tres logits: MSP queda igual y energía cambia." onReset={()=>{setP([1.2,-.5]);setMode('msp');setC(0);setScale(1);}} controls={<><Segmented label="Curvas de nivel" value={mode} onChange={setMode} options={[{value:'msp',label:'MSP'},{value:'max',label:'Máximo'},{value:'energy',label:'Energía'}]}/><Slider label="Desplazamiento común" min={-3} max={3} step={.1} value={c} onChange={setC}/><Slider label="Escala" min={.2} max={2} step={.1} value={scale} onChange={setScale}/></>} readouts={<><Readout label="MSP" value={num(s.msp,3)}/><Readout label="Logit máximo" value={num(s.max,3)}/><Readout label="Energía" value={num(s.energy,3)}/></>}>
 <div style={{maxWidth:480,margin:'0 auto'}}><Plot x={[-3,3]} y={[-3,3]} ariaLabel="Curvas de nivel en el plano de logits"><Contours f={f} levels={levels} color="var(--viz-1)"/><Draggable name="Dos diferencias de logits" value={p} onChange={setP} constrain={v=>[Math.max(-3,Math.min(3,v[0])),Math.max(-3,Math.min(3,v[1]))]} color="var(--viz-8)" r={7}/></Plot></div>
 <p>El plano representa las diferencias respecto al tercer logit, antes de escalar. La energía más baja corresponde a mayor puntuación de compatibilidad en este convenio.</p>
 </Widget>;
}
