import { useState } from 'react';
import { Widget, Slider, Readout, Plot, Segment, Arrow, Curve, Legend, num } from '@/widgets/kit';

/** Apertura bajo un modelo de gradientes ideal: un borde o dos direcciones independientes. */
export default function ApertureLab({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [angle,setAngle]=useState(30),[vx,setVx]=useState(.8),[vy,setVy]=useState(-.4),[radius,setRadius]=useState(.8);
 const th=angle*Math.PI/180,n:[number,number]=[Math.cos(th),Math.sin(th)],t:[number,number]=[-Math.sin(th),Math.cos(th)];
 const normal=vx*n[0]+vy*n[1],corner=radius>=1.5;
 const estimate:[number,number]=corner?[vx,vy]:[normal*n[0],normal*n[1]];
 const len=Math.min(radius,1.5);const circle:[number,number][]=Array.from({length:101},(_,i)=>[radius*Math.cos(2*Math.PI*i/100),radius*Math.sin(2*Math.PI*i/100)]);
 return <Widget hint={english ? "Change velocity and radius. In the model, the edge constrains only its normal component; including an endpoint adds an independent gradient." : "Cambia la velocidad y el radio. En el modelo, el borde solo restringe su componente normal; al incluir un extremo se añade un gradiente independiente."}
  onReset={()=>{setAngle(30);setVx(.8);setVy(-.4);setRadius(.8);}}
  controls={<><Slider label={english ? "Normal angle (degrees)" : "Ángulo de la normal (grados)"} value={angle} min={0} max={180} step={5} onChange={setAngle} />
   <Slider label={english ? "Horizontal velocity" : "Velocidad horizontal"} value={vx} min={-1.5} max={1.5} step={.1} onChange={setVx} />
   <Slider label={english ? "Vertical velocity" : "Velocidad vertical"} value={vy} min={-1.5} max={1.5} step={.1} onChange={setVy} />
   <Slider label={english ? "Window radius" : "Radio de ventana"} value={radius} min={.4} max={1.8} step={.1} onChange={setRadius} /></>}
  readouts={<><Readout label={english ? "Normal component" : "Componente normal"} value={num(normal,2)} />
   <Readout label={english ? "Independent gradients" : "Gradientes independientes"} value={corner?'2':'1'} />
   <Readout label={english ? "Estimate" : "Estimación"} value={`(${num(estimate[0],2)}, ${num(estimate[1],2)})`} /></>}>
  <Legend items={[{label:(english ? 'true velocity' : 'velocidad real'),color:'var(--viz-1)',kind:'arrow'},{label:(english ? 'estimate' : 'estimación'),color:'var(--viz-5)',kind:'arrow'}]} />
  <Plot x={[-2.1,2.1]} y={[-2.1,2.1]} height={280} grid={false} ariaLabel={english ? "Edge in a window and true and estimated velocities" : "Borde dentro de una ventana y velocidades real y estimada"}>
   <Curve points={circle} color="var(--ink-2)" width={1.5} />
   <Segment from={[-len*t[0],-len*t[1]]} to={[len*t[0],len*t[1]]} color="var(--ink)" width={5} />
   <Arrow to={[vx,vy]} color="var(--viz-1)" width={2.5} />
   <Arrow to={estimate} color="var(--viz-5)" width={2.5} />
  </Plot>
  <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{english ? "The window is idealized: showing an endpoint assumes a second independent noiseless gradient. In real images the structure matrix must be checked." : "La ventana es una idealización: al mostrar un extremo se supone un segundo gradiente independiente y sin ruido. En imágenes reales hay que comprobar la matriz de estructura."}</p>
 </Widget>;
}
