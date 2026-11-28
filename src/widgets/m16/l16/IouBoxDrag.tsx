import { useState, type PointerEvent } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';

type Box = { x:number; y:number; w:number; h:number };
type BoxId = 'a' | 'b';
type Metric = 'iou' | 'giou' | 'diou';
type Drag = { id:BoxId; action:'move'|'resize'; x:number; y:number; box:Box };
type Scores = Record<Metric,number>;
const initialA:Box={x:15,y:17,w:42,h:43};
const initialB:Box={x:42,y:32,w:39,h:46};
const h=0.01, plotX=40, plotY=12, scale=3;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const sx=(x:number)=>r2(plotX+scale*x), sy=(y:number)=>r2(plotY+scale*y);

export function metrics(a:Box,b:Box):Scores {
  const interW=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x));
  const interH=Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
  const intersection=interW*interH, union=a.w*a.h+b.w*b.h-intersection;
  const iou=intersection/union;
  const cw=Math.max(a.x+a.w,b.x+b.w)-Math.min(a.x,b.x);
  const ch=Math.max(a.y+a.h,b.y+b.h)-Math.min(a.y,b.y);
  const giou=iou-(cw*ch-union)/(cw*ch);
  const dx=(a.x+a.w/2)-(b.x+b.w/2), dy=(a.y+a.h/2)-(b.y+b.h/2);
  return {iou,giou,diou:iou-(dx*dx+dy*dy)/(cw*cw+ch*ch)};
}

export function finiteSlopes(a:Box,b:Box,id:BoxId) {
  const selected=id==='a'?a:b, base=metrics(a,b);
  const shifted=(dx:number,dy:number)=>{
    const next={...selected,x:selected.x+dx,y:selected.y+dy};
    return id==='a'?metrics(next,b):metrics(a,next);
  };
  const xp=shifted(h,0), xm=shifted(-h,0), yp=shifted(0,h), ym=shifted(0,-h);
  return (['iou','giou','diou'] as Metric[]).map(metric=>{
    const leftX=(base[metric]-xm[metric])/h, rightX=(xp[metric]-base[metric])/h;
    const leftY=(base[metric]-ym[metric])/h, rightY=(yp[metric]-base[metric])/h;
    return {metric, dx:(leftX+rightX)/2, dy:(leftY+rightY)/2,
      gap:Math.max(Math.abs(leftX-rightX),Math.abs(leftY-rightY))};
  });
}

export default function IouBoxDrag({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [a,setA]=useState<Box>(initialA), [b,setB]=useState<Box>(initialB);
  const [selected,setSelected]=useState<BoxId>('b');
  const [drag,setDrag]=useState<Drag|null>(null);
  const selectedBox=selected==='a'?a:b, setBox=selected==='a'?setA:setB;
  const scores=metrics(a,b), slopes=finiteSlopes(a,b,selected);
  const ix=Math.max(a.x,b.x), iy=Math.max(a.y,b.y);
  const iw=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-ix), ih=Math.max(0,Math.min(a.y+a.h,b.y+b.h)-iy);
  const cx=Math.min(a.x,b.x), cy=Math.min(a.y,b.y);
  const cw=Math.max(a.x+a.w,b.x+b.w)-cx, ch=Math.max(a.y+a.h,b.y+b.h)-cy;
  const reset=()=>{setA(initialA);setB(initialB);setSelected('b');setDrag(null);};
  const location=(event:PointerEvent<SVGSVGElement>)=>{
    const matrix=event.currentTarget.getScreenCTM();
    if (!matrix) return null;
    const point=event.currentTarget.createSVGPoint();point.x=event.clientX;point.y=event.clientY;
    const local=point.matrixTransform(matrix.inverse());
    return {x:(local.x-plotX)/scale,y:(local.y-plotY)/scale};
  };
  const start=(event:PointerEvent<SVGSVGElement>)=>{
    const target=event.target as SVGElement, id=target.dataset.box as BoxId | undefined;
    const action=target.dataset.action as Drag['action'] | undefined, point=location(event);
    if (!id || !action || !point) return;
    setSelected(id);setDrag({id,action,...point,box:{...(id==='a'?a:b)}});
    event.currentTarget.setPointerCapture(event.pointerId);event.preventDefault();
  };
  const move=(event:PointerEvent<SVGSVGElement>)=>{
    if (!drag) return;
    const p=location(event);if (!p) return;
    const dx=p.x-drag.x,dy=p.y-drag.y, box=drag.box;
    const next=drag.action==='move'
      ? {...box,x:clamp(box.x+dx,0,100-box.w),y:clamp(box.y+dy,0,100-box.h)}
      : {...box,w:clamp(box.w+dx,8,100-box.x),h:clamp(box.h+dy,8,100-box.y)};
    (drag.id==='a'?setA:setB)(next);
  };
  return <Widget layout="bottom" ariaLabel={en?"Boxes and intersection over union":"Cajas e intersección sobre unión"} onReset={reset}
    hint={en?"Drag a box or its handle; you can also use the keyboard controls.":"Arrastra una caja o su tirador; también puedes usar los controles con teclado."}
    controls={<>
      <Segmented<BoxId> label={en?"Selected box":"Caja seleccionada"} value={selected} onChange={setSelected} options={[{value:'a',label:(en?"Box A":"Caja A")},{value:'b',label:(en?"Box B":"Caja B")}]}/>
      {100-selectedBox.w>0 ? <Slider label={en?"Horizontal position x":"Posición horizontal x"} value={selectedBox.x} min={0} max={100-selectedBox.w} step={.01} format={v=>num(v,2)} onChange={x=>setBox({...selectedBox,x})}/> : <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?"Horizontal position x: 0.00. The box spans the full width.":"Posición horizontal x: 0,00. La caja ocupa toda la anchura."}</p>}
      {100-selectedBox.h>0 ? <Slider label={en?"Vertical position y":"Posición vertical y"} value={selectedBox.y} min={0} max={100-selectedBox.h} step={.01} format={v=>num(v,2)} onChange={y=>setBox({...selectedBox,y})}/> : <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?"Vertical position y: 0.00. The box spans the full height.":"Posición vertical y: 0,00. La caja ocupa toda la altura."}</p>}
      {100-selectedBox.x>8 ? <Slider label={en?"Width":"Anchura"} value={selectedBox.w} min={8} max={100-selectedBox.x} step={.01} format={v=>num(v,2)} onChange={w=>setBox({...selectedBox,w})}/> : <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?"Width: 8.00. The boundary permits only one width.":"Anchura: 8,00. El borde deja una sola anchura posible."}</p>}
      {100-selectedBox.y>8 ? <Slider label={en?"Height":"Altura"} value={selectedBox.h} min={8} max={100-selectedBox.y} step={.01} format={v=>num(v,2)} onChange={height=>setBox({...selectedBox,h:height})}/> : <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?"Height: 8.00. The boundary permits only one height.":"Altura: 8,00. El borde deja una sola altura posible."}</p>}
    </>}
    readouts={<><Readout label="IoU" value={num(scores.iou,4)} emphasis/><Readout label="GIoU" value={num(scores.giou,4)}/><Readout label="DIoU" value={num(scores.diou,4)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Move and resize both boxes. The shaded region is the intersection; the dashed outline is the smallest enclosing box. Coordinates are continuous and the y axis increases downward.</> : <>Mueve ambas cajas y cambia su tamaño. La región sombreada es la intersección; el marco discontinuo es la caja envolvente mínima. Las coordenadas son continuas y el eje y crece hacia abajo.</>}</p>
    <svg viewBox="0 0 380 340" role="img" aria-label={en?"Two draggable boxes, intersection and enclosing box":"Dos cajas arrastrables, intersección y envolvente"}
      onPointerDown={start} onPointerMove={move} onPointerUp={()=>setDrag(null)} onPointerCancel={()=>setDrag(null)}
      style={{display:'block',width:'100%',height:'auto',maxWidth:520,margin:'0 auto',touchAction:'none'}}>
      <rect x={sx(0)} y={sy(0)} width="300" height="300" fill="var(--surface)" stroke="var(--line)"/>
      <rect x={sx(cx)} y={sy(cy)} width={r2(cw*scale)} height={r2(ch*scale)} fill="none" stroke="var(--ink-2)" strokeWidth="1.5" strokeDasharray="5 4" pointerEvents="none"/>
      {([['a',a,'var(--viz-1)'],['b',b,'var(--viz-2)']] as const).slice().sort((left,right)=>Number(left[0]===selected)-Number(right[0]===selected)).map(([id,box,color])=><rect key={id} data-box={id} data-action="move" x={sx(box.x)} y={sy(box.y)} width={r2(box.w*scale)} height={r2(box.h*scale)} fill={color} fillOpacity="0.16" stroke={color} strokeWidth={selected===id?3:2} style={{cursor:'move'}}/>)}
      {iw>0 && ih>0 && <rect x={sx(ix)} y={sy(iy)} width={r2(iw*scale)} height={r2(ih*scale)} fill="var(--ink)" fillOpacity="0.12" pointerEvents="none"/>}
      <circle data-box={selected} data-action="resize" cx={sx(selectedBox.x+selectedBox.w)} cy={sy(selectedBox.y+selectedBox.h)} r="8" fill="var(--surface)" stroke={selected==='a'?'var(--viz-1)':'var(--viz-2)'} strokeWidth="3" style={{cursor:'nwse-resize'}}/>
      <text x={sx(0)} y="330" textAnchor="middle" fontSize="11" fill="var(--ink-2)">0</text><text x={sx(100)} y="330" textAnchor="middle" fontSize="11" fill="var(--ink-2)">100</text>
      <text x="32" y={sy(0)+4} textAnchor="end" fontSize="11" fill="var(--ink-2)">0</text><text x="32" y={sy(100)+4} textAnchor="end" fontSize="11" fill="var(--ink-2)">100</text>
    </svg>
    <Legend items={[{label:(en?"Box A":"Caja A"),color:'var(--viz-1)'},{label:(en?"Box B":"Caja B"),color:'var(--viz-2)'},{label:(en?"Enclosing box":"Envolvente"),color:'var(--ink-2)',kind:'dash'}]}/>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>To move box {selected.toUpperCase()} without changing its size, we estimate ∂/∂x and ∂/∂y using central differences with h = {h}. These are derivatives of the scores, not of 1 − score; the loss gradient changes sign. Canvas boundaries are not applied to the perturbations.</> : <>Para trasladar la caja {selected.toUpperCase()} sin cambiar su tamaño, estimamos ∂/∂x y ∂/∂y por diferencias centrales con h = {h}. Son derivadas de las puntuaciones, no de 1 − puntuación; el gradiente de la pérdida cambia de signo. El cálculo no aplica los límites del lienzo a las perturbaciones.</>}</p>
    <div style={{overflowX:'auto'}}><table style={{width:'100%',fontSize:'var(--text-sm)',textAlign:'left',borderCollapse:'collapse'}}><thead><tr><th>{en?"Metric":"Métrica"}</th><th>{en?"∂/∂x approx.":"∂/∂x aprox."}</th><th>{en?"∂/∂y approx.":"∂/∂y aprox."}</th><th>{en?"Diagnostic":"Diagnóstico"}</th></tr></thead><tbody>{slopes.map(s=><tr key={s.metric}><td>{s.metric.toUpperCase()}</td><td>{num(s.dx,5)}</td><td>{num(s.dy,5)}</td><td>{s.gap>0.0001?(en?"Different one-sided slopes":"Pendientes laterales distintas"):(en?"No jump detected":"Sin salto detectado")}</td></tr>)}</tbody></table></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The diagnostic compares one-sided slopes with tolerance 0.0001; it depends on h and does not prove differentiability. Corners may occur at edge contact or changes of minimum and maximum. For separated boxes IoU may be flat; GIoU and DIoU do not guarantee a nonzero gradient for every configuration either. Identical boxes have corners even when the central difference can be zero.</> : <>El diagnóstico compara pendientes a ambos lados con tolerancia 0,0001; depende de h y no prueba diferenciabilidad. En contacto de bordes o cambios de mínimo y máximo pueden existir esquinas. Con cajas separadas IoU puede ser plana; GIoU y DIoU tampoco garantizan un gradiente no nulo para toda configuración. Con cajas idénticas aparecen esquinas aunque la diferencia central pueda dar cero.</>}</p>
  </Widget>;
}
