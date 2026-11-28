import { useState } from 'react';
import { Readout, Segmented, Select, Widget, num } from '@/widgets/kit';
import experiment from './erf-train-short.json';

type Stage = 'layer1' | 'layer2' | 'layer3' | 'layer4';
type Moment = 'before' | 'after';

export default function EffectiveRFHeatmap({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [stage,setStage] = useState<Stage>('layer1'), [moment,setMoment] = useState<Moment>('before');
  const row=experiment[moment][stage], other=experiment[moment === 'before' ? 'after' : 'before'][stage];
  const max=Math.max(...row.normalized_mass.flat(),...other.normalized_mass.flat(),1e-30);
  const [cy,cx]=row.center_pixel, half=row.theoretical_rf/2;
  const x0=Math.max(0,cx+.5-half),y0=Math.max(0,cy+.5-half),x1=Math.min(32,cx+.5+half),y1=Math.min(32,cy+.5+half);
  return <Widget layout="bottom" hint={en?"Compare the same unit before and after short training.":"Compara la misma unidad antes y después del entrenamiento corto."} onReset={()=>{setStage('layer1');setMoment('before');}}
    controls={<><Select<Stage> label={en?"Stage":"Etapa"} value={stage} onChange={setStage} options={(['layer1','layer2','layer3','layer4'] as Stage[]).map(value=>({value,label:value}))}/><Segmented<Moment> label="Checkpoint" value={moment} onChange={setMoment} options={[{value:'before',label:(en?"Before":"Antes")}, {value:'after',label:(en?"After":"Después")}]}/></>}
    readouts={<><Readout label={en?"Structural box":"Caja estructural"} value={`${row.theoretical_rf}×${row.theoretical_rf}`}/><Readout label={en?"Jump":"Salto"} value={String(row.jump)}/><Readout label={en?"Fixed channel":"Canal fijo"} value={String(row.channel)}/><Readout label={en?"90% mass radius":"Radio de masa 90 %"} value={row.radius_90 == null ? (en?"Undefined":"No definido") : num(row.radius_90,3)} emphasis/><Readout label={en?"Other checkpoint radius":"Radio del otro checkpoint"} value={other.radius_90 == null ? (en?"Undefined":"No definido") : num(other.radius_90,3)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?"Absolute gradient summed over channels and averaged over eight CIFAR-10 test images; the map is normalized to sum to one. Color scale is shared by both stage checkpoints. The orange box marks the intersection of the potential box with the 32×32 image; its sides at the image boundary need not be sides of the original box.":"Gradiente absoluto sumado sobre canales y promediado sobre ocho imágenes de test CIFAR-10; el mapa se normaliza para sumar uno. La escala de color es común a los dos checkpoints de la etapa. El recuadro naranja marca la intersección de la caja potencial con la imagen de 32×32; sus lados en el borde de la imagen no son necesariamente bordes de la caja original."}</p>
    <svg viewBox="0 0 32 32" role="img" aria-label={en?`Sensitivity map for ${stage}, ${moment === 'before' ? 'before' : 'after'} training`:`Mapa de sensibilidad de ${stage}, ${moment === 'before' ? 'antes' : 'después'} de entrenar`} shapeRendering="crispEdges" style={{display:'block',width:'100%',maxWidth:360,height:'auto',background:'var(--viz-surface)',border:'1px solid var(--line)',overflow:'hidden'}}>
      {row.normalized_mass.map((line,y)=>line.map((v,x)=><rect key={`${y},${x}`} x={x} y={y} width="1" height="1" fill="var(--viz-1)" opacity={v/max}/>))}
      <rect x={x0+.15} y={y0+.15} width={Math.max(0,x1-x0-.3)} height={Math.max(0,y1-y0-.3)} fill="none" stroke="var(--viz-2)" strokeWidth=".25"/>
      <circle cx={cx+.5} cy={cy+.5} r=".4" fill="var(--viz-2)"/>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en?"Autograd data from the local cell: same initialized ResNet18, 100 training steps and same probe, eval mode and fixed channel. The box can be much larger than the image. Radius depends on the selected definition and one run does not establish a universal trend.":"Datos de autograd de la celda local: misma ResNet18 inicializada, 100 pasos de entrenamiento y misma sonda, modo eval y canal fijo. La caja puede ser mucho mayor que la imagen. El radio depende de la definición elegida y esta sola ejecución no establece una tendencia universal."}</p>
  </Widget>;
}
