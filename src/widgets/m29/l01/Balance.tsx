import { useState } from 'react';
import { Widget, Plot, FunctionGraph, Draggable, Segment, Slider, Readout, num } from '@/widgets/kit';

/** Balance exacto de un modo de difusión: los extremos delimitan el volumen. */
export default function Balance({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [a, setA] = useState(0.8);
  const [b, setB] = useState(2.5);
  const [t, setT] = useState(0.2);
  const e = Math.exp(-t);
  const jin = e * Math.sin(a);
  const jout = e * Math.sin(b);
  const rate = jin - jout;
  return <Widget hint={en?'Drag the endpoints along the horizontal axis. Change time and compare fluxes with the interior change.':'Arrastra los extremos sobre el eje horizontal. Cambia el tiempo y compara los flujos con la variación interior.'} onReset={() => { setA(0.8); setB(2.5); setT(0.2); }}
    controls={<Slider label={en?'Time $t$':'Tiempo $t$'} value={t} min={0} max={2} step={0.05} onChange={setT} />}
    readouts={<><Readout label={en?'Flux at left endpoint $j(a)$':'Flujo en el extremo izquierdo $j(a)$'} value={num(jin, 3)} /><Readout label={en?'Flux at right endpoint $j(b)$':'Flujo en el extremo derecho $j(b)$'} value={num(jout, 3)} /><Readout label={en?'Total change $dM/dt$':'Variación total $dM/dt$'} value={num(rate, 3)} emphasis /><Readout label={en?'Change per length':'Variación por longitud'} value={num(rate / (b-a), 3)} /></>}>
    <Plot x={[-0.4, 6.3]} y={[-0.25, 2.1]} equal={false} height={260} xLabel={en?'position x':'posición x'} yLabel={en?'concentration c':'concentración c'} ariaLabel={en?'Concentration profile and control volume':'Perfil de concentración y volumen de control'}>
      <FunctionGraph f={(x) => 1 + e * Math.cos(x)} domain={[0,6.28]} color="var(--viz-1)" width={2.5} />
      <Segment from={[a, 0]} to={[a, 1 + e*Math.cos(a)]} color="var(--viz-2)" dashed />
      <Segment from={[b, 0]} to={[b, 1 + e*Math.cos(b)]} color="var(--viz-3)" dashed />
      <Draggable value={[a, 0]} onChange={(p) => setA(Math.max(0, Math.min(b-0.1, p[0])))} color="var(--viz-2)" name={en?'left endpoint':'extremo izquierdo'} />
      <Draggable value={[b, 0]} onChange={(p) => setB(Math.min(6.28, Math.max(a+0.1, p[0])))} color="var(--viz-3)" name={en?'right endpoint':'extremo derecho'} />
    </Plot>
  </Widget>;
}
