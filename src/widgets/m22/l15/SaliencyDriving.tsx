import {useState} from 'react';
import {Segmented, Widget, num} from '@/widgets/kit';
import sample from './driving-saliency.json';

type View = 'value' | 'advantage';
function Heatmap({values,color,label}:{values:number[][];color:string;label:string}) {
  const maximum=Math.max(...values.flat(),1e-12);
  return <svg viewBox="0 0 100 100" role="img" aria-label={label} style={{width:'100%',height:'auto',maxWidth:220}}>
    {values.map((row,y)=>row.map((value,x)=><rect key={x+':'+y}
      x={x*10} y={y*10} width="10" height="10" fill={color}
      fillOpacity={.08+.9*value/maximum} stroke="var(--surface)" strokeWidth=".5"/>))}
  </svg>;
}
function Road(){
  return <svg viewBox="0 0 100 100" role="img" aria-label="Posición del coche y obstáculos en la carretera" style={{width:'100%',height:'auto',maxWidth:220}}>
    {sample.player.map((row,y)=>row.map((_,x)=><rect key={x+':'+y} x={x*10} y={y*10} width="10" height="10"
      fill={sample.player[y][x]?'var(--viz-1)':sample.cars[y][x]?'var(--viz-3)':'var(--surface-2)'}
      stroke="var(--surface)" strokeWidth=".5"/>))}
  </svg>;
}
export default function SaliencyDriving() {
  const [view,setView]=useState<View>('value');
  const values=view==='value'?sample.value_gradient:sample.advantage_gradient;
  const maximum=Math.max(...values.flat());
  const average=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;
  return <Widget layout="bottom" hint="Compara qué celdas afectan localmente a cada rama." onReset={()=>setView('value')}
    controls={<Segmented label="Rama" value={view} onChange={v=>setView(v as View)} options={[
      {value:'value',label:'Valor V'},{value:'advantage',label:'Ventaja centrada'}
    ]}/>}
    readouts={<><div>Acción voraz<br/><strong>{sample.greedy_action}</strong></div>
      <div>Máximo del mapa<br/><strong>{num(maximum,4)}</strong></div></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:16}}>
      <div><strong>Estado observado</strong><Road/></div>
      <div><strong>{view==='value'?'Gradiente de V':'Gradiente de ventaja'}</strong><Heatmap values={values} color={view==='value'?'var(--viz-1)':'var(--viz-2)'} label={view==='value'?'Sensibilidad local del valor':'Sensibilidad local de la ventaja centrada de la acción voraz'}/></div>
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Juego propio de cinco carriles; entrenamiento {sample.quick?'QUICK':'completo'} con semilla {sample.seed}, {sample.steps} pasos y {sample.updates} actualizaciones. En {sample.scores.dueling.length} escenarios de evaluación, limitados a 100 pasos, la supervivencia media fue {num(average(sample.scores.dueling),1)} con la política voraz y {num(average(sample.scores.random),1)} con acciones aleatorias. Es una sola semilla de entrenamiento en este juego, no una comparación general ni una reproducción de Enduro.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>En el tablero, azul es el coche y verdes los obstáculos. Las acciones 0, 1 y 2 mueven a la izquierda, mantienen el carril o mueven a la derecha. La fase del generador es {sample.phase[0].findIndex(x=>x===1)} de 0 a 3. Instantánea tras {sample.probe_steps} pasos. Cada mapa suma el valor absoluto del gradiente sobre los tres canales de entrada y se normaliza por su propio máximo para mostrar su forma; el número superior permite comparar magnitudes. El laboratorio genera los mapas y contrasta una componente de cada gradiente por diferencias finitas. Un gradiente local no demuestra causalidad.</p>
  </Widget>;
}
