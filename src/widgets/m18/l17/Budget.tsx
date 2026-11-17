import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, BarChart, num } from '@/widgets/kit';

/** Cuenta un MoE SwiGLU sin sesgos ni estados de entrenamiento. */
export default function Budget() {
  const [experts,setExperts]=useState(64),[k,setK]=useState(6),[shared,setShared]=useState(2);
  const [width,setWidth]=useState(2048),[hidden,setHidden]=useState(1408);
  const [preset,setPreset]=useState('manual');
  const per=3*width*hidden, router=width*experts;
  const total=(experts+shared)*per+router, active=(k+shared)*per+router;
  function choose(value:string) {
    setPreset(value);
    const p=value==='mixtral'?[8,2,0,4096,14336]:value==='v3'?[256,8,1,7168,2048]:value==='olmoe'?[64,8,0,2048,1024]:[64,6,2,2048,1408];
    setExperts(p[0]);setK(p[1]);setShared(p[2]);setWidth(p[3]);setHidden(p[4]);
  }
  return <Widget hint="Cuenta tres matrices por experto SwiGLU y una matriz de router; omite sesgos, activaciones, descartes y comunicación. Las referencias son dimensiones de una capa, no modelos completos." onReset={()=>choose('manual')}
    controls={<><Segmented label="Configuración" value={preset} options={[{value:'manual',label:'Manual'},{value:'mixtral',label:'Mixtral'},{value:'v3',label:'V3'},{value:'olmoe',label:'OLMoE'}]} onChange={choose} /><Slider label="Expertos enrutados" min={8} max={256} step={8} value={experts} onChange={v=>{setExperts(v);setPreset('manual');}} /><Slider label="Expertos activos k" min={1} max={8} step={1} value={k} onChange={v=>{setK(v);setPreset('manual');}} /><Slider label="Expertos compartidos" min={0} max={4} step={1} value={shared} onChange={v=>{setShared(v);setPreset('manual');}} /><Slider label="Anchura d" min={512} max={7168} step={256} value={width} onChange={v=>{setWidth(v);setPreset('manual');}} /><Slider label="Anchura de cada experto" min={256} max={14336} step={128} value={hidden} onChange={v=>{setHidden(v);setPreset('manual');}} /></>}
    readouts={<><Readout label="Parámetros totales" value={num(total,0)} /><Readout label="Parámetros activos por token" value={num(active,0)} emphasis /><Readout label="FLOPs forward aproximados" value={num(2*active,0)} /><Readout label="Pesos BF16, GB decimales" value={num(2*total/1e9,3)} /></>}>
    <BarChart data={[{label:'Totales',value:total/1e6},{label:'Activos',value:active/1e6}]} y={{label:'Millones de parámetros'}} height={220} />
  </Widget>;
}
