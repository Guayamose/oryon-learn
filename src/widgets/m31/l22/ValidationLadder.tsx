import { useState } from 'react';
import { Widget, Readout } from '@/widgets/kit';
const levels=[{name:'Cuadrática',risk:'Un error de signo o de corrección de sesgo aparece en una trayectoria conocida.',next:'Si no coincide con la referencia, corrige antes de avanzar.'},{name:'Logística sintética',risk:'Una diferencia de escalas puede alterar convergencia y estabilidad.',next:'Si falla el gradiente numérico o la pérdida, vuelve a la implementación.'},{name:'CNN pequeña',risk:'La normalización y el presupuesto pueden cambiar la interpretación del mecanismo.',next:'Controla coste y tasa efectiva antes de estudiar generalización.'},{name:'Benchmark',risk:'Una ventaja puede no transferirse a otros datos, semillas o presupuestos.',next:'Documenta las condiciones y resultados negativos; no declares universalidad.'}];
export default function ValidationLadder(){
 const [level,setLevel]=useState(0);return <Widget layout="bottom" hint="Un peldaño es una prueba distinta, no un certificado automático del siguiente." onReset={()=>setLevel(0)} readouts={<Readout label="Peldaño" value={`${level+1} / 4`}/> }>
  <div style={{display:'flex',flexWrap:'wrap',gap:'.5rem'}}>{levels.map((x,i)=><button key={x.name} type="button" aria-pressed={level===i} onClick={()=>setLevel(i)} style={{padding:'.5rem',border:'1px solid var(--line)',borderRadius:'.35rem',background:i===level?'rgba(53,132,215,.35)':'var(--surface)',color:'var(--ink)',transition:'background .2s ease'}}>{i+1}. {x.name}</button>)}</div>
  <p><strong>Fallo que puede revelar:</strong> {levels[level].risk}</p><p><strong>Decisión:</strong> {levels[level].next}</p>
  <button type="button" onClick={()=>setLevel(Math.max(0,level-1))} disabled={level===0}>Retroceder</button>{' '}<button type="button" onClick={()=>setLevel(Math.min(3,level+1))} disabled={level===3}>Avanzar</button>
 </Widget>;
}
