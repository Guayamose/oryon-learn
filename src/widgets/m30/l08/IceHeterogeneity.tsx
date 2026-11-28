import { useState } from 'react';
import { Widget, Plot, FunctionGraph, Toggle, Legend } from '@/widgets/kit';

/** ICE para f(x,z)=xz: poblaciones opuestas que desaparecen al promediar. */
export default function IceHeterogeneity({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [center, setCenter] = useState(false);
  const [interaction, setInteraction] = useState(1);
  return <Widget hint={en?"Enable centering: all curves meet at x = −1, but their opposite slopes remain.":"Activa el centrado: todas las curvas coinciden en x = −1, pero sus pendientes opuestas permanecen."} onReset={()=>{setCenter(false);setInteraction(1);}}
    controls={<><Toggle label={en?"Center at x = −1":"Centrar en x = −1"} checked={center} onChange={setCenter}/><Toggle label={en?"Show interaction":"Mostrar interacción"} checked={interaction===1} onChange={v=>setInteraction(v?1:0)}/></>}>
    <Legend items={[{label:'z = +1',color:'var(--viz-1)',kind:'line'},{label:'z = −1',color:'var(--viz-2)',kind:'line'},{label:'PDP',color:'var(--ink-2)',kind:'line'}]}/>
    <Plot x={[-2,2]} y={[-3.5,3.5]} equal={false} height={260} xLabel="x" yLabel={en?"prediction":"predicción"} ariaLabel={en?"Individual curves and mean":"Curvas individuales y media"}>
      <FunctionGraph f={x=>interaction*(x+(center?1:0))} color="var(--viz-1)" width={2.5}/>
      <FunctionGraph f={x=>-interaction*(x+(center?1:0))} color="var(--viz-2)" width={2.5}/>
      <FunctionGraph f={()=>0} color="var(--ink-2)" width={2} />
    </Plot>
  </Widget>;
}
