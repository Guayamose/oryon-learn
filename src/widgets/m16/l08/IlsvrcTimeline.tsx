import { useState } from 'react';
import { Readout, Select, Widget, num, r2 } from '@/widgets/kit';

// Cifras redondeadas del gráfico de los organizadores en la presentación ILSVRC 2017.
const years=[
  {year:2010,error:28,model:'Descriptores y clasificación',diagram:'Características diseñadas → clasificador',note:'El gráfico de los organizadores redondea este valor; la arquitectura no es una sola CNN.'},
  {year:2011,error:26,model:'Descriptores y clasificación',diagram:'Características diseñadas → clasificador',note:'El gráfico resume el resultado anual, no una cifra de parámetros de una red individual.'},
  {year:2012,error:16,model:'Familia AlexNet',diagram:'5 convoluciones → 3 capas densas',note:'El artículo informa de aproximadamente 60 millones de parámetros para una red; la entrada de competición combina varias redes.'},
  {year:2013,error:12,model:'Familia de redes convolucionales',diagram:'Convoluciones → clasificador',note:'Resultado anual redondeado en la presentación; no se asigna aquí un número de parámetros a la combinación presentada.'},
  {year:2014,error:7,model:'GoogLeNet / Inception',diagram:'Ramas 1×1, 3×3, 5×5 y pooling → concatenación',note:'GoogLeNet tiene 22 capas con pesos; el resultado del desafío corresponde a una combinación de modelos y recortes.'},
  {year:2015,error:3.6,model:'Redes residuales',diagram:'Bloques residuales → promedio → clasificador',note:'El artículo de ResNet evalúa redes de hasta 152 capas; la entrada ganadora es un ensemble.'},
  {year:2016,error:3,model:'Combinación de modelos',diagram:'Modelos entrenados → combinación de predicciones',note:'El punto es el resultado anual redondeado, no una medición de una sola arquitectura.'},
  {year:2017,error:2.3,model:'Squeeze-and-Excitation',diagram:'Bloques convolucionales → recalibración de canales',note:'La entrada ganadora usa la familia SENet; el artículo ofrece una cifra más precisa que el gráfico redondeado.'},
];

export default function IlsvrcTimeline(){
  const [chosen,setChosen]=useState('2012');
  const current=years.find(y=>String(y.year)===chosen)!;
  return <Widget layout="bottom" hint="Selecciona un año y distingue la entrada de competición de una red individual." onReset={()=>setChosen('2012')}
    controls={<Select label="Año" value={chosen} onChange={setChosen} options={years.map(y=>({value:String(y.year),label:String(y.year)}))}/>}
    readouts={<><Readout label="Error del resumen anual" value={`${num(current.error,1)} %`} emphasis/><Readout label="Familia" value={current.model}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Resumen anual aproximado del error de clasificación: los puntos son las cifras redondeadas del gráfico de los organizadores, no resultados medidos por esta lección. Las entradas pueden combinar modelos y recortes.</p>
    <svg viewBox="0 0 380 205" role="img" aria-label="Evolución del error de clasificación resumido por año" style={{display:'block',width:'100%',maxWidth:680,height:'auto',overflow:'visible'}}>
      {[0,10,20,30].map(v=><g key={v}><line x1="42" x2="365" y1={r2(158-v*4.3)} y2={r2(158-v*4.3)} stroke="var(--line)"/><text x="37" y={r2(162-v*4.3)} textAnchor="end" fill="var(--ink-2)" fontSize="10">{v} %</text></g>)}
      {years.map((y,i)=>{const x=50+i*39,height=y.error*4.3;return <g key={y.year} onClick={()=>setChosen(String(y.year))} style={{cursor:'pointer'}}><rect x={x} y={r2(158-height)} width="25" height={r2(height)} fill={String(y.year)===chosen?'var(--viz-2)':'var(--viz-1)'} opacity="0.8"/><text x={x+12.5} y="177" textAnchor="middle" fill="var(--ink-2)" fontSize="9">{y.year}</text></g>;})}
      <text x="200" y="198" textAnchor="middle" fill="var(--ink-2)" fontSize="10">Año del desafío</text>
    </svg>
    <div style={{padding:'0.75rem',border:'1px solid var(--line)',borderRadius:8}}><strong>{current.year}: {current.model}</strong><div aria-label={`Esquema de ${current.model}`} style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:6,margin:'0.5rem 0'}}>{current.diagram.split(' → ').map((part,i)=><span key={part} style={{display:'contents'}}>{i>0&&<span aria-hidden="true" style={{color:'var(--ink-2)'}}>→</span>}<span style={{padding:'0.3rem 0.5rem',border:'1px solid var(--line)',borderRadius:5,background:'var(--viz-surface)',fontSize:'var(--text-xs)'}}>{part}</span></span>)}</div><p style={{margin:0,color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{current.note}</p></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Fuente del gráfico: <a href="https://image-net.org/static_files/files/ILSVRC2017_overview.pdf" target="_blank" rel="noreferrer">resumen ILSVRC 2017</a>. Detalles de arquitectura: artículos de <a href="https://proceedings.neurips.cc/paper_files/paper/2012/file/c399862d3b9d6b76c8436e924a68c45b-Paper.pdf" target="_blank" rel="noreferrer">AlexNet</a>, <a href="https://arxiv.org/abs/1409.4842" target="_blank" rel="noreferrer">GoogLeNet</a>, <a href="https://arxiv.org/abs/1512.03385" target="_blank" rel="noreferrer">ResNet</a> y <a href="https://arxiv.org/abs/1709.01507" target="_blank" rel="noreferrer">SENet</a>. El redondeo y los protocolos de concurso pueden dar cifras distintas de los artículos; consulta cada fuente antes de compararlas.</p>
  </Widget>;
}
