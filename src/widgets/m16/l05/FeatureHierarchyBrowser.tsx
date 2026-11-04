import { useState } from 'react';
import { Readout, Select, Widget, num } from '@/widgets/kit';
import dataset from './features-short.json';

type Stage = 'conv1' | 'layer1' | 'layer2' | 'layer3' | 'layer4';
const stages: Stage[] = ['conv1','layer1','layer2','layer3','layer4'];

// Reduce únicamente la presentación: cada celda es la media de un bloque del mapa medido.
function displayMap(map: number[][]) {
  const h=map.length, w=map[0].length, rows=Math.min(28,h), cols=Math.min(28,w);
  return Array.from({length:rows},(_,y)=>Array.from({length:cols},(_,x)=>{
    const y0=Math.floor(y*h/rows), y1=Math.floor((y+1)*h/rows), x0=Math.floor(x*w/cols), x1=Math.floor((x+1)*w/cols);
    let sum=0, count=0; for(let i=y0;i<y1;i++) for(let j=x0;j<x1;j++){sum+=map[i][j];count++;}
    return sum/count;
  }));
}

export default function FeatureHierarchyBrowser() {
  const [stage,setStage]=useState<Stage>('conv1'),[choice,setChoice]=useState('0'),[image,setImage]=useState('0');
  const info=dataset.features[stage], channel=info.channels[Number(choice)], item=channel.per_image[Number(image)], record=dataset.records[Number(image)];
  const map=displayMap(item.map), max=Math.max(1e-20,...map.flat().map(Math.abs));
  const [y0,x0,y1,x1]=item.input_box_yxyx, filter=stage === 'conv1' ? dataset.first_layer_filters[channel.channel] : null;
  const filterMax=filter ? Math.max(1e-20,...filter.flat(2).map(Math.abs)) : 1;
  return <Widget layout="bottom" hint="Compara el mapa, el máximo espacial y las imágenes de mayor activación." onReset={()=>{setStage('conv1');setChoice('0');setImage('0');}}
    controls={<><Select<Stage> label="Capa" value={stage} onChange={setStage} options={stages.map(value=>({value,label:value}))}/><Select label="Canal seleccionado" value={choice} onChange={setChoice} options={info.channels.map((c,i)=>({value:String(i),label:`Canal ${c.channel}`}))}/><Select label="Imagen" value={image} onChange={setImage} options={dataset.records.map((r,i)=>({value:String(i),label:`${r.label.split(',')[0]} · ${r.index}`}))}/></>}
    readouts={<><Readout label="Máximo espacial" value={num(item.max,4)} emphasis/><Readout label="Posición del máximo" value={`${item.location[0]}, ${item.location[1]}`}/><Readout label="Caja teórica" value={`${info.rf}×${info.rf}`}/><Readout label="Caja recortada por el borde" value={item.clipped?'Sí':'No'}/><Readout label="Top-1 / etiqueta" value={`${record.top1} / ${record.imagenet_class}`}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>ResNet18 ImageNet preentrenada y seis imágenes de validación. El marco indica la caja estructural del máximo espacial, limitada a la imagen; no prueba qué píxeles causaron la respuesta. El mapa muestra promedios por bloques, con escala propia por imagen y canal.</p>
    <div style={{display:'flex',gap:16,flexWrap:'wrap',alignItems:'start'}}>
      <div><div style={{fontSize:'var(--text-xs)'}}>Imagen y caja del máximo</div><svg viewBox="0 0 224 224" role="img" aria-label={`Imagen ${record.label} con caja estructural`} style={{display:'block',width:'100%',maxWidth:224,height:'auto',border:'1px solid var(--line)'}}><image href={`data:${record.image_mime};base64,${record.image_base64}`} width="224" height="224"/><rect x={x0} y={y0} width={x1-x0} height={y1-y0} fill="none" stroke="var(--viz-2)" strokeWidth="2"/></svg></div>
      <div><div style={{fontSize:'var(--text-xs)'}}>Mapa de activación</div><svg viewBox={`0 0 ${map[0].length} ${map.length}`} role="img" aria-label={`Activación del canal ${channel.channel}`} shapeRendering="crispEdges" style={{display:'block',width:180,maxWidth:'100%',height:'auto',background:'var(--viz-surface)',border:'1px solid var(--line)'}}>{map.map((line,y)=>line.map((v,x)=><rect key={`${y},${x}`} x={x} y={y} width="1" height="1" fill={v<0?'var(--viz-2)':'var(--viz-1)'} opacity={Math.abs(v)/max}/>))}</svg><div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Azul positivo, naranja negativo.</div></div>
      {filter && <div><div style={{fontSize:'var(--text-xs)'}}>Pesos del filtro: R, G, B</div><div style={{display:'flex',gap:4}}>{filter.map((plane,c)=><svg key={c} viewBox="0 0 7 7" role="img" aria-label={`Pesos del canal de entrada ${['rojo','verde','azul'][c]}`} shapeRendering="crispEdges" style={{width:45,height:45,background:'var(--viz-surface)',border:'1px solid var(--line)'}}>{plane.map((line,y)=>line.map((v,x)=><rect key={`${y},${x}`} x={x} y={y} width="1" height="1" fill={v<0?'var(--viz-2)':'var(--viz-1)'} opacity={Math.abs(v)/filterMax}/>))}</svg>)}</div></div>}
    </div>
    <p style={{fontSize:'var(--text-sm)'}}>Parches de las tres imágenes con mayor máximo espacial entre las seis de la sonda. Las cajas de capas profundas pueden abarcar toda la imagen:</p>
    <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>{channel.top_images.map((i,rank)=>{const [top,left,bottom,right]=channel.per_image[i].input_box_yxyx;return <button key={i} type="button" onClick={()=>setImage(String(i))} aria-pressed={Number(image)===i} style={{background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line)',borderRadius:6,padding:6,textAlign:'left',maxWidth:140,cursor:'pointer'}}><svg viewBox={`${left} ${top} ${right-left} ${bottom-top}`} aria-hidden="true" style={{width:70,height:70,display:'block',overflow:'hidden'}}><image href={`data:${dataset.records[i].image_mime};base64,${dataset.records[i].image_base64}`} width="224" height="224"/></svg><span style={{fontSize:'var(--text-xs)'}}>{rank+1}. {dataset.records[i].label}<br/>Máximo {num(channel.per_image[i].max,3)}{channel.per_image[i].clipped?' · borde':''}</span></button>})}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Los cuatro canales de cada capa se eligieron por la media de sus máximos en estas mismas seis imágenes; el top 3 ordena imágenes, no píxeles. Las respuestas no reciben etiquetas semánticas automáticas ni son por sí solas atribuciones causales.</p>
  </Widget>;
}
