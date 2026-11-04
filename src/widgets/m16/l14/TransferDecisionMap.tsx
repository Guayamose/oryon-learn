import { useState } from 'react';
import { Readout, Select, Widget, pct } from '@/widgets/kit';

type Size = 'pocos' | 'medios' | 'muchos';
type Shift = 'similar' | 'intermedio' | 'distinto';
type Method = 'LP' | 'FT' | 'LP-FT';
type Estimate = { method: Method; accuracy: number; interval: number };

// Kumar et al., tabla 2: exactitud OOD e intervalos al 90 % publicados.
const studies: {id:string; label:string; description:string; values:Estimate[]}[] = [
  {id:'stl', label:'CIFAR-10 → STL', description:'Evaluación fuera de distribución en STL.', values:[
    {method:'LP',accuracy:85.1,interval:0.2},{method:'FT',accuracy:82.4,interval:0.4},{method:'LP-FT',accuracy:90.7,interval:0.3}]},
  {id:'cifar101', label:'CIFAR-10.1', description:'Otra muestra de la tarea CIFAR-10.', values:[
    {method:'LP',accuracy:82.7,interval:0.2},{method:'FT',accuracy:92.3,interval:0.4},{method:'LP-FT',accuracy:93.5,interval:0.1}]},
  {id:'domainnet', label:'DomainNet', description:'Cambio entre dominios visuales.', values:[
    {method:'LP',accuracy:79.7,interval:0.6},{method:'FT',accuracy:55.5,interval:2.2},{method:'LP-FT',accuracy:80.7,interval:0.9}]},
  {id:'fmow', label:'FMoW', description:'Cambio geográfico en imágenes de satélite.', values:[
    {method:'LP',accuracy:36.6,interval:0.0},{method:'FT',accuracy:32.0,interval:3.5},{method:'LP-FT',accuracy:36.8,interval:1.3}]},
];
const sizes: {value:Size; label:string}[] = [{value:'pocos',label:'Pocos'}, {value:'medios',label:'Intermedios'}, {value:'muchos',label:'Muchos'}];
const shifts: {value:Shift; label:string}[] = [{value:'distinto',label:'Distinto'}, {value:'intermedio',label:'Intermedio'}, {value:'similar',label:'Similar'}];
const advice: Record<Shift,Record<Size,string>> = {
  similar:{pocos:'Empieza por una sonda; compara después ajuste parcial.',medios:'Compara sonda y ajuste parcial con selección en validación.',muchos:'Compara ajuste parcial y completo; conserva la sonda como control.'},
  intermedio:{pocos:'Contrasta sonda y LP-FT con regularización.',medios:'Contrasta sonda, ajuste parcial y LP-FT.',muchos:'Compara ajuste completo y LP-FT, junto con una sonda.'},
  distinto:{pocos:'Mide primero sonda y LP-FT; no des por útil el preentrenamiento.',medios:'Compara sonda, ajuste parcial y LP-FT en el dominio objetivo.',muchos:'Compara ajuste completo, LP-FT y entrenamiento desde cero con presupuestos declarados.'},
};
const colors: Record<Method,string> = {'LP':'var(--viz-1)','FT':'var(--viz-2)','LP-FT':'var(--viz-3)'};

export default function TransferDecisionMap() {
  const [size,setSize]=useState<Size>('pocos'), [shift,setShift]=useState<Shift>('similar'), [studyId,setStudyId]=useState('stl');
  const study=studies.find(item=>item.id===studyId)!;
  const reset=()=>{setSize('pocos');setShift('similar');setStudyId('stl');};
  return <Widget layout="bottom" hint="Elige una casilla y compara después los resultados publicados de cada estrategia." onReset={reset}
    controls={<Select label="Experimento publicado" value={studyId} onChange={setStudyId} options={studies.map(item=>({value:item.id,label:item.label}))}/>}
    readouts={<><Readout label="Tu escenario" value={`${sizes.find(v=>v.value===size)!.label}, ${shifts.find(v=>v.value===shift)!.label.toLowerCase()}`} emphasis/>
      <Readout label="Mayor valor puntual OOD" value={`${study.values.reduce((best,v)=>v.accuracy>best.accuracy?v:best).method} · ${pct(Math.max(...study.values.map(v=>v.accuracy))/100,1)}`}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Sitúa tu problema según tu criterio. El tamaño es relativo a su complejidad y el cambio de dominio es una valoración cualitativa, no una distancia medida. Cada casilla propone comparaciones iniciales, no predice la estrategia ganadora.</p>
    <strong style={{fontSize:'var(--text-sm)'}}>Dominio ↓ · datos etiquetados →</strong>
    <div role="group" aria-label="Mapa de escenarios de transferencia" style={{display:'grid',gridTemplateColumns:'minmax(70px, 1fr) repeat(3, minmax(0, 1.5fr))',gap:5,alignItems:'stretch',marginTop:8}}>
      <span aria-hidden="true"/>{sizes.map(s=><span key={s.value} style={{fontSize:'var(--text-xs)',textAlign:'center',color:'var(--ink-2)'}}>{s.label}</span>)}
      {shifts.flatMap(sh=>[<span key={`${sh.value}-label`} style={{alignSelf:'center',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{sh.label}</span>,...sizes.map(sz=><button key={`${sh.value}-${sz.value}`} type="button" aria-pressed={shift===sh.value&&size===sz.value} aria-label={`${sz.label} datos, dominio ${sh.label.toLowerCase()}`} onClick={()=>{setSize(sz.value);setShift(sh.value);}} style={{minHeight:48,border:`1px solid ${shift===sh.value&&size===sz.value?'var(--accent)':'var(--line-strong)'}`,borderRadius:6,background:shift===sh.value&&size===sz.value?'var(--accent-soft)':'var(--surface-2)',color:'var(--ink)',fontSize:'var(--text-xs)',cursor:'pointer'}}>{shift===sh.value&&size===sz.value?'Elegido':'Explorar'}</button>)])}
    </div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}><strong>Hipótesis para empezar:</strong> {advice[shift][size]}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Estos nombres describen grados cualitativos elegidos por ti, sin umbrales universales. Considera también número de clases, etiquetas, preprocesado y presupuesto. Usa validación representativa para escoger y reserva test para la evaluación final.</p>
    <div style={{marginTop:16}}><strong style={{fontSize:'var(--text-sm)'}}>Evidencia independiente: {study.label}</strong>
      <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',margin:'5px 0 10px'}}>{study.description} Exactitud OOD publicada en escala de 0 a 100 %, con intervalos de confianza al 90 % sobre tres ejecuciones.</p>
      {study.values.map(value=><div key={value.method} style={{display:'grid',gridTemplateColumns:'48px minmax(80px,1fr) 100px',gap:8,alignItems:'center',margin:'8px 0'}}>
        <strong style={{fontSize:'var(--text-xs)'}}>{value.method}</strong>
        <div aria-label={`${value.method}: ${value.accuracy} por ciento, intervalo más menos ${value.interval} puntos`} style={{position:'relative',height:14,background:'var(--surface-2)',border:'1px solid var(--line)'}}>
          <span style={{display:'block',height:'100%',width:`${value.accuracy}%`,background:colors[value.method]}}/>
          <span style={{position:'absolute',top:-3,left:`${value.accuracy-value.interval}%`,width:`${2*value.interval}%`,height:18,borderLeft:'2px solid var(--ink)',borderRight:'2px solid var(--ink)'}}/>
        </div>
        <span style={{fontSize:'var(--text-xs)',textAlign:'right',whiteSpace:'nowrap'}}>{value.accuracy.toFixed(1)} ± {value.interval.toFixed(1)} %</span>
      </div>)}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>LP: sonda lineal. FT: ajuste completo. LP-FT: sonda seguida de ajuste completo. El mayor valor puntual no establece por sí solo una diferencia estadística; el intervalo ±0,0 de FMoW está redondeado en la tabla y no prueba ausencia de variación. Los cuatro ejemplos no están situados en el mapa: sus distancias y tamaños no se han convertido en las categorías anteriores. Los valores corresponden al protocolo de <a href="https://arxiv.org/html/2202.10054" target="_blank" rel="noreferrer">Kumar y colaboradores, tabla 2</a>; no garantizan el orden de las estrategias en otro problema.</p>
  </Widget>;
}
