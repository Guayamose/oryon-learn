import { useState } from 'react';
import { Legend, Readout, Toggle, Widget, num, r2, useWidth } from '@/widgets/kit';

export type Assumptions={mtr:boolean;mts:boolean;miv:boolean;unconfounded:boolean};
/** Solución exacta de los 16 LP para la distribución observada fija descrita abajo. */
export function manskiBounds(a:Assumptions):[number,number]|null {
  if(a.miv&&a.unconfounded)return null;
  const point=305/1122;
  if(a.unconfounded)return [point,point];
  const upper=a.mts&&a.miv?407/1700:a.mts?point:a.miv?7/20:59/100;
  return [a.mtr?0:-41/100,upper];
}
const initial:Assumptions={mtr:false,mts:false,miv:false,unconfounded:false};
export default function ManskiBoundsBuilder(){
  const [assumptions,setAssumptions]=useState<Assumptions>(initial),[ref,width]=useWidth<HTMLDivElement>(640,260);
  const interval=manskiBounds(assumptions),left=54,right=width-16;
  const x=(v:number)=>left+(v+1)/2*(right-left),paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  const set=(key:keyof Assumptions)=>(checked:boolean)=>setAssumptions(s=>({...s,[key]:checked}));
  return <Widget layout="bottom" hint="Activa supuestos y observa cómo cambian las cotas o si dejan de ser compatibles."
    onReset={()=>setAssumptions(initial)} controls={<><Toggle label="Respuesta monótona (MTR)" checked={assumptions.mtr} onChange={set('mtr')}/><Toggle label="Selección monótona (MTS)" checked={assumptions.mts} onChange={set('mts')}/><Toggle label="Covariable instrumental monótona (MIV)" checked={assumptions.miv} onChange={set('miv')}/><Toggle label="Ignorabilidad incondicional" checked={assumptions.unconfounded} onChange={set('unconfounded')}/></>}
    readouts={interval?<><Readout label="Cota inferior" value={num(interval[0],4)}/><Readout label="Cota superior" value={num(interval[1],4)} emphasis/><Readout label="Anchura" value={num(interval[1]-interval[0],4)}/></>:<Readout label="Conjunto identificado" value="Vacío" emphasis/>}>
    <p style={paragraph}>El segmento gris muestra el ATE compatible con los datos sin las restricciones opcionales; el segmento de color muestra el conjunto compatible con los supuestos activos. Un punto indica identificación puntual.</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="157" viewBox={'0 0 '+width+' 157'} role="img" aria-label="Cotas del efecto medio de tratamiento antes y después de imponer supuestos">
      <line x1={x(0)} x2={x(0)} y1="12" y2="118" stroke="var(--ink-2)" strokeDasharray="4 3"/>
      <text x="4" y="39" fill="var(--ink-2)" fontSize="11">Base</text>
      <line x1={x(-.41)} x2={x(.59)} y1="35" y2="35" stroke="var(--ink-2)" strokeWidth="7" strokeLinecap="round"/>
      <text x="4" y="84" fill="var(--ink-2)" fontSize="11">Actual</text>
      {interval?(Math.abs(interval[1]-interval[0])<1e-12?<circle cx={r2(x(interval[0]))} cy="80" r="6" fill="var(--viz-1)"/>:
        <line x1={r2(x(interval[0]))} x2={r2(x(interval[1]))} y1="80" y2="80" stroke="var(--viz-1)" strokeWidth="7" strokeLinecap="round"/>):
        <text x={(left+right)/2} y="84" textAnchor="middle" fill="var(--viz-2)" fontSize="12">Conjunto vacío</text>}
      {[-1,-.5,0,.5,1].map(t=><text key={t} x={x(t)} y="132" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{num(t,1)}</text>)}
      <text x={(left+right)/2} y="153" textAnchor="middle" fill="var(--ink)" fontSize="12">E[Y(1) − Y(0)]</text>
    </svg></div>
    <Legend items={[{label:'Sin supuestos opcionales',color:'var(--ink-2)'},{label:'Supuestos activos',color:'var(--viz-1)'}]}/>
    {interval?<p style={paragraph}>Conjunto: [{num(interval[0],4)}; {num(interval[1],4)}]. Es un conjunto de identificación poblacional, no un intervalo de confianza.</p>:
      <p style={paragraph}><strong>Supuestos incompatibles con esta distribución.</strong> MIV e ignorabilidad incondicional, impuestas juntas, no admiten ninguna distribución latente compatible con los datos. El conjunto está vacío; no hay un punto que mostrar.</p>}
    <p style={paragraph}>Tabla sintética de P(T,Y | Z), con P(Z=0)=P(Z=1)=0,5. En cada fila, las columnas son (T,Y)=(0,0), (0,1), (1,0), (1,1):</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(5,minmax(0,1fr))',gap:'.25rem',fontSize:'var(--text-sm)',fontVariantNumeric:'tabular-nums',textAlign:'center',color:'var(--ink)'}}>
      {['Z','00','01','10','11','0','0,51','0,11','0,13','0,25','1','0,02','0,04','0,54','0,40'].map((v,i)=><span key={i} style={{padding:'.15rem',fontWeight:i<5||i%5===0?600:400}}>{v}</span>)}
    </div>
    <p style={paragraph}>Y y ambos resultados potenciales son binarios; suponemos consistencia. MTR exige Y(1)≥Y(0) para cada persona. MTS exige E[Y(a)|T=1]≥E[Y(a)|T=0] para a=0 y 1. MIV exige E[Y(a)|Z=1]≥E[Y(a)|Z=0] para ambos tratamientos: no afirma que Z sea una IV válida ni que aumente el tratamiento de cada persona.</p>
    <p style={paragraph}>La última opción exige (Y(0),Y(1)) independiente de T, sin condicionar en Z; ambos brazos tienen probabilidad positiva. Las cotas de esta tabla son soluciones agudas de un programa lineal sobre P(Y(0),Y(1),T | Z). Los 16 estados se pueden comprobar con el modelo de la lección. Añadir restricciones puede vaciar el conjunto. Véanse <a href="https://ipcid.org/evaluation/outros_temas/Manski%20-%20Nonparametric%20Bounds.pdf" target="_blank" rel="noreferrer">Manski (1990)</a> y <a href="https://www.nber.org/system/files/working_papers/t0224/t0224.pdf" target="_blank" rel="noreferrer">Manski y Pepper (2000)</a>.</p>
  </Widget>;
}
