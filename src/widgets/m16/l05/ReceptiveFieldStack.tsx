import { useState } from 'react';
import { Button, Readout, Segmented, Select, Slider, Widget, num } from '@/widgets/kit';

type Kind = 'conv' | 'pool';
type Padding = 'same' | 'valid';
type Layer = { kind: Kind; k: number; d: number; s: number; padding: Padding };
type Computed = Layer & { p: number; size: number };
const defaultLayer = (): Layer => ({kind:'conv',k:3,d:1,s:1,padding:'same'});
const preset = (ds: number[]): Layer[] => ds.map(d=>({...defaultLayer(),d}));

function calculate(config: Layer[], chosenY: number, chosenX: number) {
  const layers: Computed[] = [];
  let size = 31, r = 1, jump = 1, center = 0.5;
  for (const layer of config) {
    const {k,d,s,padding} = layer;
    const p = padding === 'same' ? d * (k - 1) / 2 : 0;
    size = Math.floor((size + 2*p - d*(k-1) - 1)/s)+1;
    layers.push({...layer,p,size});
    r += (k-1)*d*jump;
    center += ((k-1)*d/2-p)*jump;
    jump *= s;
  }
  if (layers.some(layer=>layer.size<1)) return {layers,size:0,r,jump,center,qy:0,qx:0,routes:new Map<string,number>()};
  const qy=Math.min(chosenY,size-1),qx=Math.min(chosenX,size-1);
  let routes=new Map<string,number>([[`${qy},${qx}`,1]]);
  for (let level=layers.length-1;level>=0;level--) {
    const {k,d,s,p}=layers[level], previousSize=level ? layers[level-1].size : 31;
    const next=new Map<string,number>();
    for (const [key,count] of routes) {
      const [y,x]=key.split(',').map(Number);
      for(let a=0;a<k;a++) for(let b=0;b<k;b++) {
        const yy=y*s-p+a*d,xx=x*s-p+b*d;
        if(yy>=0&&xx>=0&&yy<previousSize&&xx<previousSize){const id=`${yy},${xx}`;next.set(id,(next.get(id)??0)+count);}
      }
    }
    routes=next;
  }
  return {layers,size,r,jump,center,qy,qx,routes};
}

export default function ReceptiveFieldStack({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [config,setConfig]=useState<Layer[]>(()=>preset([1,1,1])),[active,setActive]=useState('0'),[unitY,setUnitY]=useState(15),[unitX,setUnitX]=useState(15);
  const index=Math.min(Number(active),config.length-1), layer=config[index], data=calculate(config,unitY,unitX);
  const update=(change:Partial<Layer>)=>setConfig(current=>current.map((v,i)=>i===index?{...v,...change}:v));
  const applyPreset=(ds:number[])=>{setConfig(preset(ds));setActive('0');setUnitY(15);setUnitX(15);};
  const max=Math.max(1,...data.routes.values()), cy=data.center+data.qy*data.jump,cx=data.center+data.qx*data.jump;
  const x0=Math.max(0,cx-data.r/2),y0=Math.max(0,cy-data.r/2),x1=Math.min(31,cx+data.r/2),y1=Math.min(31,cy+data.r/2);
  return <Widget layout="bottom" hint={en?"Add layers and compare the box with paths to the unit.":"Añade capas y compara la caja con las rutas hacia la unidad."} onReset={()=>applyPreset([1,1,1])}
    controls={<><Select label={en?"Layer to edit":"Capa que editas"} value={String(index)} onChange={setActive} options={config.map((v,i)=>({value:String(i),label:`${i+1}: ${v.kind==='conv'?(en?"Convolution":"Convolución"):'Pooling'}`}))}/><Segmented<Kind> label={en?"Operation":"Operación"} value={layer.kind} onChange={kind=>update({kind})} options={[{value:'conv',label:(en?"Convolution":"Convolución")}, {value:'pool',label:'Pooling'}]}/><Segmented label={en?"Square kernel":"Kernel cuadrado"} value={String(layer.k)} onChange={v=>update({k:Number(v)})} options={[{value:'3',label:'3×3'}, {value:'5',label:'5×5'}]}/><Segmented label="Stride" value={String(layer.s)} onChange={v=>update({s:Number(v)})} options={[{value:'1',label:'1'}, {value:'2',label:'2'}]}/><Segmented label={en?"Dilation":"Dilatación"} value={String(layer.d)} onChange={v=>update({d:Number(v)})} options={[{value:'1',label:'1'}, {value:'2',label:'2'}, {value:'4',label:'4'}]}/><Segmented<Padding> label="Padding" value={layer.padding} onChange={padding=>update({padding})} options={[{value:'same',label:(en?"Symmetric":"Simétrico")}, {value:'valid',label:(en?"No padding":"Sin padding")}]}/><Slider label={en?"Unit row":"Fila de la unidad"} min={0} max={Math.max(1,data.size-1)} step={1} value={data.qy} disabled={data.size<=1} onChange={setUnitY}/><Slider label={en?"Unit column":"Columna de la unidad"} min={0} max={Math.max(1,data.size-1)} step={1} value={data.qx} disabled={data.size<=1} onChange={setUnitX}/></>}
    readouts={<><Readout label={en?"Output shape":"Forma de salida"} value={data.size?`${data.size}×${data.size}`:(en?"Invalid":"No válida")}/><Readout label={en?"Theoretical box":"Caja teórica"} value={`${data.r}×${data.r}`} emphasis/><Readout label={en?"Jump":"Salto"} value={String(data.jump)}/><Readout label={en?"Selected center":"Centro elegido"} value={data.size?`${num(cy,1)}, ${num(cx,1)}`:(en?"Undefined":"No definido")}/><Readout label={en?"Reachable pixels":"Píxeles alcanzables"} value={String(data.routes.size)}/><Readout label={en?"Valid potential paths":"Rutas potenciales válidas"} value={String([...data.routes.values()].reduce((a,b)=>a+b,0))}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?"31×31 input. Edit each layer or add up to four; blue indicates connected positions and its intensity the number of potential paths. The orange frame is the structural box, which can extend outside the image.":"Entrada de 31×31. Edita cada capa o añade hasta cuatro; el azul indica las posiciones conectadas y su intensidad el número de rutas potenciales. El recuadro naranja es la caja estructural, que puede extenderse fuera de la imagen."}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:8,marginBottom:12}}><Button disabled={config.length>=4} onClick={()=>{setConfig([...config,defaultLayer()]);setActive(String(config.length));}}>{en?"Add layer":"Añadir capa"}</Button><Button disabled={config.length<=1} onClick={()=>{setConfig(config.filter((_,i)=>i!==index));setActive('0');}}>{en?"Remove layer":"Eliminar capa"}</Button><Button onClick={()=>applyPreset([1,2,4])}>{en?"Example 1, 2, 4":"Ejemplo 1, 2, 4"}</Button><Button onClick={()=>applyPreset([2,2,2])}>{en?"Example 2, 2, 2":"Ejemplo 2, 2, 2"}</Button></div>
    <div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',marginBottom:8}}>{config.map((v,i)=>`${i+1}: ${v.kind==='conv'?'conv':'pool'} ${v.k}×${v.k}, s=${v.s}, d=${v.d}, ${v.padding==='same'?(en?"symmetric padding":"padding simétrico"):(en?"no padding":"sin padding")}`).join(' · ')}</div>
    <svg viewBox="0 0 31 31" role="img" aria-label={en?`31 by 31 input with ${data.routes.size} connected pixels`:`Entrada 31 por 31, con ${data.routes.size} píxeles conectados`} shapeRendering="crispEdges" style={{display:'block',width:'100%',maxWidth:380,height:'auto',background:'var(--viz-surface)',border:'1px solid var(--line)'}}>{Array.from({length:961},(_,i)=>{const x=i%31,y=Math.floor(i/31),n=data.routes.get(`${y},${x}`)??0;return <rect key={i} x={x} y={y} width="0.94" height="0.94" fill="var(--viz-1)" opacity={n?.15+.85*n/max:.035}/>;})}{data.size>0&&<rect x={x0+.12} y={y0+.12} width={Math.max(0,x1-x0-.24)} height={Math.max(0,y1-y0-.24)} fill="none" stroke="var(--viz-2)" strokeWidth=".18"/>}</svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{data.size===0?(en?"This configuration has no valid output; change the stack. ":"Esta configuración no tiene salida válida; cambia la pila. "):''}{en?"The orange frame is the intersection of the potential box with the image; sides at its boundary may not be edges of the original box. Paths are counted backward respecting each layer’s boundaries. These are potential connections: they omit weights, signs and cancellations; in max pooling the path participating in the gradient depends on input maxima.":"El recuadro naranja es la intersección de la caja potencial con la imagen; sus lados en el borde pueden no ser bordes de la caja original. Las rutas se cuentan hacia atrás respetando los límites de cada capa. Son conexiones potenciales: no incluyen pesos, signos ni cancelaciones; en max pooling, la ruta que participa en el gradiente depende de los máximos de la entrada."}</p>
  </Widget>;
}
