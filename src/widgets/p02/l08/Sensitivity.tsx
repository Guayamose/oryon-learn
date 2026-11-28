import { useState } from 'react';
import { Widget, Slider, Select, Readout } from '@/widgets/kit';
import data from './results.json';
import type {Locale} from '@/lib/i18n';

export default function Sensitivity({locale='es'}:{locale?:Locale}){
 const english=locale==='en';
 const [which,setWhich]=useState<'NSW_PSID_OLS'|'Card_OLS'>('NSW_PSID_OLS');
 const [rt,setRt]=useState(.02),[ry,setRy]=useState(.02);const row=data.sensitivity[which];
 const beta=(x:number,y:number)=>row.beta-Math.sign(row.beta)*row.se_classical*Math.sqrt(row.df)*Math.sqrt(x*y/(1-x));
 const px=(x:number)=>70+x/.3*330,py=(y:number)=>360-y/.3*330;
 const points=Array.from({length:61},(_,i)=>{const x=(i+1)*.3/61, y=(row.beta/(row.se_classical*Math.sqrt(row.df)))**2*(1-x)/x;return [x,y] as const;}).filter(([,y])=>y<=.3);
 const path=points.map(([x,y],i)=>`${i?'L':'M'}${px(x).toFixed(2)},${py(y).toFixed(2)}`).join(' ');
 return <Widget layout="bottom" hint={english?'OLS and classical errors; the bias sign is chosen to reduce the estimate. The benchmark is an observed covariate, not proof of no confounding.':'OLS y errores clásicos; el signo del sesgo se elige para reducir la estimación. El punto de referencia es una covariable observada, no una prueba de ausencia de confusión.'} onReset={()=>{setWhich('NSW_PSID_OLS');setRt(.02);setRy(.02);}} controls={<><Select label={english?'Model':'Modelo'} value={which} options={[{value:'NSW_PSID_OLS',label:'NSW / PSID, OLS'},{value:'Card_OLS',label:'Card, OLS'}]} onChange={setWhich}/><Slider label={english?'Partial R² with treatment':'R² parcial con tratamiento'} value={rt} min={0} max={.3} step={.01} onChange={setRt}/><Slider label={english?'Partial R² with outcome':'R² parcial con resultado'} value={ry} min={0} max={.3} step={.01} onChange={setRy}/></>} readouts={<><Readout label={english?'Observed coefficient':'Coeficiente observado'} value={row.beta.toFixed(which==='Card_OLS'?4:1)}/><Readout label={english?'Hypothetically adjusted':'Ajustado hipotético'} value={beta(rt,ry).toFixed(which==='Card_OLS'?4:1)}/><Readout label={english?'RV to reduce to zero':'RV para llevar a cero'} value={`${(100*row.rv_point_null).toFixed(2)} %`}/></>}>
 <svg viewBox="0 0 470 430" role="img" aria-label={english?'Contour where hypothetical bias nullifies the OLS coefficient; circle is the chosen confounder and square the reference covariate':'Contorno donde el sesgo hipotético anula el coeficiente OLS; círculo es el confusor elegido y cuadrado la covariable de referencia'} style={{width:'100%',height:'auto',maxHeight:430}}>
  {Array.from({length:20},(_,i)=>Array.from({length:20},(_,j)=>{const x=(i+.5)*.015,y=(j+.5)*.015;return <rect key={`${i}-${j}`} x={px(i*.015)} y={py((j+1)*.015)} width="16.6" height="16.6" fill={beta(x,y)>=0?'var(--viz-1)':'var(--viz-2)'} opacity="0.32"/>;}))}
  <path d={path} fill="none" stroke="var(--ink)" strokeWidth="3"/>
  <circle cx={px(rt)} cy={py(ry)} r="7" fill="var(--ink)"/>
  {row.benchmark_r_t<=.3&&row.benchmark_r_y<=.3&&<rect x={px(row.benchmark_r_t)-6} y={py(row.benchmark_r_y)-6} width="12" height="12" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3"/>}
  {[0,.1,.2,.3].map(v=><g key={v}><text x={px(v)} y="385" textAnchor="middle" fontSize="20" fill="var(--ink-muted)">{v}</text><text x="60" y={py(v)+6} textAnchor="end" fontSize="20" fill="var(--ink-muted)">{v}</text></g>)}
  <text x="235" y="417" textAnchor="middle" fontSize="20" fill="var(--ink-muted)">{english?'Partial R² with treatment':'R² parcial con tratamiento'}</text>
  <text transform="translate(18,195) rotate(-90)" textAnchor="middle" fontSize="20" fill="var(--ink-muted)">{english?'Partial R² with outcome':'R² parcial con resultado'}</text>
 </svg><p>{english?'Blue: adjusted coefficient remains positive; orange: it reaches zero or changes sign. The line is the zero contour, the circle the chosen scenario, and the square the observed reference: ':'Azul: el coeficiente ajustado sigue siendo positivo; naranja: llega a cero o cambia de signo. La línea es el contorno cero, el círculo el escenario elegido y el cuadrado la referencia observada: '}{english?(which==='NSW_PSID_OLS'?'1975 earnings':'age'):row.benchmark}.</p>
 </Widget>;
}
