import { useState, type PointerEvent } from 'react';
import { Legend, Player, Readout, Segmented, Select, Slider, Widget, useStepper } from '@/widgets/kit';
import { allowed, assignment, cells, effectiveShift, reachability, sameRolledWindow, type Cell, type Grid, type Mode } from './ShiftedWindowModel';

type Configuration='8x8w4'|'8x12w4'|'12x12w3'|'12x12w4'|'12x12w6'|'4x8w4';
type Display='reach'|'mask';
type View='original'|'rolled';
const grids:Record<Configuration,{height:number;width:number;window:number}>={
  '8x8w4':{height:8,width:8,window:4},'8x12w4':{height:8,width:12,window:4},
  '12x12w3':{height:12,width:12,window:3},'12x12w4':{height:12,width:12,window:4},
  '12x12w6':{height:12,width:12,window:6},'4x8w4':{height:4,width:8,window:4},
};
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));

export default function ShiftedWindowAnimation({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [configuration,setConfiguration]=useState<Configuration>('8x8w4'),[rawShift,setRawShift]=useState(2);
  const [row,setRow]=useState(0),[column,setColumn]=useState(0),[display,setDisplay]=useState<Display>('reach'),[view,setView]=useState<View>('original');
  const stepper=useStepper(9,{interval:700}),settings=grids[configuration];
  const grid:Grid={...settings,shift:Math.min(rawShift,settings.window-1)};
  const origin:Cell={row:clamp(row,0,grid.height-1),column:clamp(column,0,grid.width-1)};
  const phase:Mode=stepper.step>0&&stepper.step%2===0?'shifted':'regular';
  const shift=effectiveShift(grid,phase),all=cells(grid),source=assignment(grid,origin,phase);
  const history=reachability(grid,origin,stepper.step),reached=history[stepper.step];
  const matches=all.map(c=>assignment(grid,c,phase));
  const allowCount=matches.filter(a=>allowed(source,a)).length,maskedCount=matches.filter(a=>sameRolledWindow(source,a)&&!allowed(source,a)).length;
  const reachedCount=reached.filter(Boolean).length;
  const left=30,top=25,side=24,svgWidth=left+grid.width*side+15,svgHeight=top+grid.height*side+15;
  const move=(event:PointerEvent<SVGSVGElement>)=>{
    const matrix=event.currentTarget.getScreenCTM();if(!matrix)return;
    const p=event.currentTarget.createSVGPoint();p.x=event.clientX;p.y=event.clientY;
    const local=p.matrixTransform(matrix.inverse()),x=Math.floor((local.x-left)/side),y=Math.floor((local.y-top)/side);
    if(x<0||x>=grid.width||y<0||y>=grid.height)return;
    setRow(view==='original'?y:(y+shift.row)%grid.height);
    setColumn(view==='original'?x:(x+shift.column)%grid.width);
  };
  const reset=()=>{setConfiguration('8x8w4');setRawShift(2);setRow(0);setColumn(0);setDisplay('reach');setView('original');stepper.reset();};
  const lines=(length:number,s:number)=>Array.from({length:length+1},(_,i)=>i).filter(i=>i===0||i===length||(view==='rolled'?i%grid.window===0:(i-s)%grid.window===0));
  return <Widget layout="bottom" ariaLabel={en?"Shifted windows and attention reachability":"Ventanas desplazadas y alcance de la atención"} onReset={reset}
    hint={en?"Play through layers, select a patch and switch between reachability and mask. The rolled grid shows the cyclic roll.":"Reproduce las capas, selecciona un parche y alterna entre alcance y máscara. En la rejilla desplazada puedes ver el roll cíclico."}
    controls={<>
      <Select<Configuration> label={en?"Grid and window side":"Rejilla y lado de ventana"} value={configuration} onChange={setConfiguration} options={[
        {value:'8x8w4',label:(en?"8 × 8, window 4 × 4":"8 × 8, ventana 4 × 4")},{value:'8x12w4',label:(en?"8 × 12, window 4 × 4":"8 × 12, ventana 4 × 4")},
        {value:'12x12w3',label:(en?"12 × 12, window 3 × 3":"12 × 12, ventana 3 × 3")},{value:'12x12w4',label:(en?"12 × 12, window 4 × 4":"12 × 12, ventana 4 × 4")},
        {value:'12x12w6',label:(en?"12 × 12, window 6 × 6":"12 × 12, ventana 6 × 6")},{value:'4x8w4',label:(en?"4 × 8, window 4 × 4":"4 × 8, ventana 4 × 4")},
      ]}/>
      <Slider label={en?"Requested shift per axis":"Desplazamiento solicitado por eje"} min={0} max={grid.window-1} step={1} value={grid.shift} onChange={setRawShift}/>
      <Segmented<Display> label={en?"What to show":"Qué mostrar"} value={display} onChange={setDisplay} options={[{value:'reach',label:(en?"Reachability":"Alcance")},{value:'mask',label:(en?"Mask":"Máscara")}]}/>
      <Segmented<View> label={en?"Grid view":"Vista de la rejilla"} value={view} onChange={setView} options={[{value:'original',label:'Original'},{value:'rolled',label:(en?"After roll":"Tras roll")}]}/>
      <Slider label={en?"Origin row in original grid":"Fila de origen en la rejilla original"} min={0} max={grid.height-1} step={1} value={origin.row} onChange={setRow}/>
      <Slider label={en?"Origin column in original grid":"Columna de origen en la rejilla original"} min={0} max={grid.width-1} step={1} value={origin.column} onChange={setColumn}/>
    </>}
    readouts={<>
      <Readout label={en?"Layer":"Capa"} value={stepper.step===0?(en?"0, no layer":"0, sin capa"):`${stepper.step}: ${phase==='regular'?'W-MSA':'SW-MSA'}`}/>
      <Readout label={en?"Reachable patches":"Parches alcanzables"} value={`${reachedCount} / ${all.length}`} emphasis/>
      <Readout label={en?"Allowed link":"Enlace permitido"} value={String(allowCount)}/>
      <Readout label={en?"Masked in its block":"Enmascarados en su bloque"} value={String(maskedCount)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Layer 1 uses regular windows; layer 2 shifts them, and subsequent layers alternate. Choose a patch and advance: reachability shows where its information <em>can</em> propagate.</> : <>La capa 1 usa ventanas regulares; la 2 las desplaza, y las siguientes alternan. Elige un parche y avanza: el alcance indica por dónde <em>puede</em> propagarse su información.</>}</p>
    <Player stepper={stepper} label={step=>`${en ? "Layer" : "Capa"} ${step} / 8`}/>
    <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} role="img" aria-label={`${display==='reach'?(en?"Reachability":"Alcance"):(en?"Mask":"Máscara")}${en ? " for original patch row " : " del parche original fila "}${origin.row}${en ? ", column " : ", columna "}${origin.column}${en ? " after " : " tras "}${stepper.step}${en ? " layers" : " capas"}`}
      onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);move(event);}}
      onPointerMove={event=>{if(event.buttons)move(event);}}
      style={{display:'block',width:'100%',height:'auto',maxWidth:440,margin:'12px auto',touchAction:'none',cursor:'crosshair'}}>
      {all.map((cell,i)=>{
        const a=matches[i],x=view==='original'?cell.column:a.rolledColumn,y=view==='original'?cell.row:a.rolledRow;
        const candidate=sameRolledWindow(source,a),permitted=allowed(source,a),isOrigin=cell.row===origin.row&&cell.column===origin.column;
        const fill=isOrigin?'var(--viz-2)':display==='reach'?(reached[i]?'var(--viz-1)':'var(--surface-2)'):(permitted?'var(--viz-1)':candidate?'var(--viz-4)':'var(--surface-2)');
        return <rect key={i} x={left+x*side} y={top+y*side} width={side} height={side} fill={fill} stroke="var(--line)" strokeWidth=".7"/>;
      })}
      {lines(grid.width,shift.column).map(i=><line key={`x${i}`} x1={left+i*side} x2={left+i*side} y1={top} y2={top+grid.height*side} stroke="var(--ink)" strokeWidth="1.6" pointerEvents="none"/>)}
      {lines(grid.height,shift.row).map(i=><line key={`y${i}`} x1={left} x2={left+grid.width*side} y1={top+i*side} y2={top+i*side} stroke="var(--ink)" strokeWidth="1.6" pointerEvents="none"/>)}
      {Array.from({length:grid.width},(_,i)=><text key={`col${i}`} x={left+(i+.5)*side} y={top-7} textAnchor="middle" fontSize="9" fill="var(--ink-2)">{i}</text>)}
      {Array.from({length:grid.height},(_,i)=><text key={`row${i}`} x={left-8} y={top+(i+.5)*side} textAnchor="end" dominantBaseline="middle" fontSize="9" fill="var(--ink-2)">{i}</text>)}
    </svg>
    <Legend items={display==='reach'?[{label:(en?"Origin":"Origen"),color:'var(--viz-2)'},{label:(en?"Reachable":"Alcanzable"),color:'var(--viz-1)'},{label:(en?"Not yet connected":"Aún sin conexión"),color:'var(--surface-2)'}]:[{label:(en?"Origin":"Origen"),color:'var(--viz-2)'},{label:(en?"Can attend to origin":"Puede atender al origen"),color:'var(--viz-1)'},{label:(en?"Same block, masked link":"Mismo bloque, enlace enmascarado"),color:'var(--viz-4)'},{label:(en?"Another window":"Otra ventana"),color:'var(--surface-2)'}]}/>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Origin in original coordinates ({origin.row}, {origin.column}); after this layer’s roll it moves to ({source.rolledRow}, {source.rolledColumn}). Effective shift (rows, columns): ({shift.row}, {shift.column}). {stepper.step === 0 ? "Layer 0 has no attention; the mask shown is the W-MSA mask for reference." : ""}</> : <>Origen en coordenadas originales ({origin.row}, {origin.column}); tras el roll de esta capa pasa a ({source.rolledRow}, {source.rolledColumn}). Desplazamiento efectivo (filas, columnas): ({shift.row}, {shift.column}). {stepper.step===0?'En la capa 0 no hay atención; la máscara mostrada es la de W-MSA como referencia.':''}</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Roll shifts each axis upward or leftward and is then reversed. The edge reappearing on the other side is separated by a mask: being in the same rolled block is not enough to permit attention. Here the map is already divisible by window size, with no padding; if a window covers an axis, its shift is zero on that axis.</> : <>El roll desplaza cada eje hacia arriba o hacia la izquierda y después se deshace. El borde que reaparece al otro lado queda separado por una máscara: estar en el mismo bloque desplazado no basta para permitir la atención. Aquí el mapa ya es divisible por el tamaño de ventana, sin padding; si una ventana cubre un eje, su desplazamiento se anula en ese eje.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Reachability is structural: it considers all allowed connections and the residual identity possible, and does not simulate attention weights or predict learned influence. The mask is ideal, equivalent to applying −∞ to forbidden links. TorchVision uses −100: resulting weights can be numerically very small, but a finite mask does not guarantee an exact mathematical zero.</> : <>El alcance es estructural: considera posibles todas las conexiones permitidas y la identidad residual, no simula pesos de atención ni predice la influencia aprendida. La máscara es ideal, equivalente a aplicar −∞ a enlaces prohibidos. TorchVision usa −100: los pesos resultantes pueden ser numéricamente muy pequeños, pero con máscara finita no se garantiza un cero matemático exacto.</>}</p>
  </Widget>;
}
