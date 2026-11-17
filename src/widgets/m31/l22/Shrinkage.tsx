import { useState } from 'react';
import { Widget, Slider, Readout, BarChart } from '@/widgets/kit';

/** Con preacondicionador congelado, muestra solo el componente de penalización. */
export default function Shrinkage(){
 const [lambda,setLambda]=useState(.1);const [scale,setScale]=useState(10);const lr=.01, w=1;
 const l2large=lr*lambda*w/scale,l2small=lr*lambda*w/.1,decay=lr*lambda*w;
 return <Widget layout="bottom" hint="Aproximación con denominadores fijados: no es una trayectoria de Adam completo, donde el término L2 también altera momentos." onReset={()=>{setLambda(.1);setScale(10);}} controls={<><Slider label="Coeficiente λ" value={lambda} min={0} max={1} step={.05} onChange={setLambda}/><Slider label="Denominador grande" value={scale} min={1} max={10} step={1} onChange={setScale}/></>} readouts={<Readout label="Denominador pequeño" value="0.1"/>}>
  <BarChart data={[{label:'L2, grande',value:l2large},{label:'L2, pequeño',value:l2small},{label:'Desacoplado, ambos',value:decay}]} y={{label:'Magnitud del paso de penalización'}}/>
  <p>Pesos iguales a 1, tasa 0,01 y denominadores fijos. El decaimiento multiplicativo es igual por coordenada, pero su tamaño sigue dependiendo de la tasa.</p>
 </Widget>;
}
