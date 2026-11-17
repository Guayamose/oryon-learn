import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
export default function Capacidad(){
 const [turn,setTurn]=useState(20),[spread,setSpread]=useState(5),[Y,setY]=useState(.7),[capital,setCapital]=useState(10);
 const gross=.08,vol=.15,sigma=.02,adv=10_000_000,base=(2+spread)*1e-4;
 const net=(c:number)=>gross-turn*(base+Y*sigma*Math.sqrt(c*turn/(252*adv))),sharpe=(c:number)=>net(c)/vol;
 const cap=(target:number)=>{const budget=(gross-target)/turn-base;return budget>0?(budget/(Y*sigma))**2*(252*adv/turn):null};
 const C=capital*1e6,zero=cap(0),half=cap(gross/2),maxC=100e6,lo=Math.min(0,sharpe(maxC)),hi=Math.max(0,sharpe(0)),span=Math.max(hi-lo,.01);
 const x=(v:number)=>r2(50+400*v/maxC),y=(v:number)=>r2(200-160*(v-lo)/span);
 const pts=Array.from({length:51},(_,i)=>{const c=maxC*i/50;return `${x(c)},${y(sharpe(c))}`}).join(' ');
 return <Widget layout="bottom" hint="Cambia rotación, spread e impacto. Las capacidades solo son válidas para este modelo y estos parámetros." onReset={()=>{setTurn(20);setSpread(5);setY(.7);setCapital(10)}} controls={<><Slider label="Rotación anual (ida)" value={turn} min={1} max={50} step={1} onChange={setTurn}/><Slider label="Medio spread (pb)" value={spread} min={0} max={20} step={1} onChange={setSpread}/><Slider label="Coeficiente de impacto Y" value={Y} min={.2} max={1.5} step={.1} onChange={setY} format={v=>num(v,1)}/><Slider label="Capital (millones)" value={capital} min={1} max={100} step={1} onChange={setCapital}/></>} readouts={<><Readout label="Sharpe neto supuesto" value={num(sharpe(C),3)}/><Readout label="Capital para Sharpe cero" value={zero===null?'Ya no positivo':`${num(zero/1e6,3)} M`}/><Readout label="Capital para mitad del bruto" value={half===null?'Ya inferior':`${num(half/1e6,3)} M`}/></>}>
 <p>Hipótesis: retorno bruto 8 % anual, volatilidad 15 %, 252 días, volumen diario de referencia 10 M monetarios, volatilidad diaria 2 %, comisión 2 pb y coste de impacto medio asumido igual a Yσ√(Q/V). El turnover es suma anual de nocionales negociados dividida por capital.</p>
 <svg viewBox="0 0 500 260" style={{width:'100%',maxWidth:600}} role="img" aria-label={`Sharpe supuesto en ${capital} millones: ${num(sharpe(C),3)}`}><line x1="50" x2="450" y1={y(0)} y2={y(0)} stroke="var(--ink-2)" strokeDasharray="4 4"/><polyline points={pts} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><circle cx={x(C)} cy={y(sharpe(C))} r="5" fill="var(--viz-2)"/><text x="45" y="45" textAnchor="end" fill="var(--ink-2)" fontSize="13">{num(hi,2)}</text><text x="45" y="204" textAnchor="end" fill="var(--ink-2)" fontSize="13">{num(lo,2)}</text><text x="250" y="250" textAnchor="middle" fill="var(--ink-2)" fontSize="15">Capital: 0 a 100 millones</text><text x="10" y="20" fill="var(--ink-2)" fontSize="14">Sharpe neto</text></svg>
 <p>Se supone una operación media diaria de capital × rotación / 252, volumen y riesgo constantes y una relación de impacto aplicada como coste medio. La curva no predice capacidad real; fuera del rango mostrado la raíz indicada es una extrapolación del mismo modelo.</p>
 </Widget>;
}
