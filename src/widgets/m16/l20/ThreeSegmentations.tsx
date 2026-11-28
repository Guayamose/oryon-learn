import { useMemo, useState, type PointerEvent } from 'react';
import { Legend, Readout, Segmented, Slider, Widget } from '@/widgets/kit';
import { HEIGHT, WIDTH, pixelAt, runs, type Category, type View } from './ThreeSegmentationsModel';

const names:Record<Category,string>={sky:'Cielo',building:'Edificio',road:'Calzada',sidewalk:'Acera',tree:'Árbol',car:'Coche',person:'Persona'};
const categoryColor:Record<Category,string>={sky:'var(--viz-1)',building:'var(--viz-5)',road:'var(--ink-2)',sidewalk:'var(--viz-4)',tree:'var(--viz-3)',car:'var(--viz-2)',person:'var(--viz-6)'};
const instanceColor:Record<string,string>={'car:1':'var(--viz-2)','car:2':'var(--viz-6)','person:1':'var(--viz-7)','person:2':'var(--viz-8)'};
const paint=(key:string)=>instanceColor[key]??categoryColor[key as Category]??'var(--surface-2)';
const semanticLegend=(['sky','building','road','sidewalk','tree','car','person'] as Category[]).map(k=>({label:names[k],color:categoryColor[k]}));
const thingLegend=[{label:'Coche 1',color:instanceColor['car:1']},{label:'Coche 2',color:instanceColor['car:2']},{label:'Persona 1',color:instanceColor['person:1']},{label:'Persona 2',color:instanceColor['person:2']}];
const stuffLegend=semanticLegend.filter(item=>!['Coche','Persona'].includes(item.label));

export default function ThreeSegmentations({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [view,setView]=useState<View>('semantic'),[x,setX]=useState(16),[y,setY]=useState(32),[drag,setDrag]=useState(false);
  const semanticRuns=useMemo(()=>runs('semantic'),[]), activeRuns=useMemo(()=>runs(view),[view]);
  const selected=pixelAt(x,y), isThing=selected.instance!==null;
  const enNames:Record<Category,string>={sky:'Sky',building:'Building',road:'Road',sidewalk:'Sidewalk',tree:'Tree',car:'Car',person:'Person'};
  const className=(en ? enNames : names)[selected.category];
  const instance=isThing?`${className} ${selected.instance}`:(en?"No instance mask":"Sin máscara de instancia");
  const panoptic=isThing?`${className} ${selected.instance} · thing`:`${className} · stuff`;
  const reset=()=>{setView('semantic');setX(16);setY(32);setDrag(false);};
  const move=(event:PointerEvent<SVGSVGElement>)=>{
    const matrix=event.currentTarget.getScreenCTM();
    if(!matrix) return;
    const point=event.currentTarget.createSVGPoint();point.x=event.clientX;point.y=event.clientY;
    const local=point.matrixTransform(matrix.inverse());
    setX(Math.max(0,Math.min(WIDTH-1,Math.floor(local.x))));
    setY(Math.max(0,Math.min(HEIGHT-1,Math.floor(local.y))));
  };
  const enSemantic=(['sky','building','road','sidewalk','tree','car','person'] as Category[]).map(k=>({label:enNames[k],color:categoryColor[k]}));
  const enThings=[{label:'Car 1',color:instanceColor['car:1']},{label:'Car 2',color:instanceColor['car:2']},{label:'Person 1',color:instanceColor['person:1']},{label:'Person 2',color:instanceColor['person:2']}];
  const legend=en ? (view==='semantic'?enSemantic:view==='instance'?enThings:[...enSemantic.filter(item=>!['Car','Person'].includes(item.label)),...enThings]) : (view==='semantic'?semanticLegend:view==='instance'?thingLegend:[...stuffLegend,...thingLegend]);
  return <Widget layout="bottom" hint={en?"Hover or drag over the scene; you can also choose the pixel with the sliders.":"Pasa el puntero o arrastra sobre la escena; también puedes elegir el píxel con los deslizadores."} onReset={reset}
    controls={<>
      <Segmented<View> label={en?"Segmentation view":"Vista de segmentación"} value={view} onChange={setView} options={[{value:'semantic',label:(en?"Semantic":"Semántica")},{value:'instance',label:(en?"Instances":"Instancias")},{value:'panoptic',label:(en?"Panoptic":"Panóptica")}]}/>
      <Slider label={en?"Pixel column x":"Columna del píxel x"} min={0} max={WIDTH-1} step={1} value={x} onChange={setX}/>
      <Slider label={en?"Pixel row y":"Fila del píxel y"} min={0} max={HEIGHT-1} step={1} value={y} onChange={setY}/>
    </>}
    readouts={<>
      <Readout label={en?"Pixel (x, y)":"Píxel (x, y)"} value={`(${x}, ${y})`} emphasis/>
      <Readout label={en?"Semantic":"Semántica"} value={className}/>
      <Readout label={en?"Instances":"Instancias"} value={instance}/>
      <Readout label={en?"Panoptic":"Panóptica"} value={panoptic}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>This urban scene is an artificial {WIDTH} × {HEIGHT} pixel geometric grid, not a photograph or network prediction. Every view starts from the same explicit partition.</> : <>Esta escena urbana es una malla geométrica artificial de {WIDTH} × {HEIGHT} píxeles, no una fotografía ni una predicción de red. Todas las vistas parten de la misma partición explícita.</>}</p>
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={en ? `Synthetic scene, ${view} view, pixel ${x}, ${y} selected` : `Escena sintética con vista ${view} y píxel ${x}, ${y} seleccionado`}
      onPointerDown={event=>{setDrag(true);event.currentTarget.setPointerCapture(event.pointerId);move(event);}}
      onPointerMove={event=>{if(event.pointerType==='mouse'||drag) move(event);}} onPointerUp={()=>setDrag(false)} onPointerCancel={()=>setDrag(false)}
      style={{display:'block',width:'100%',height:'auto',maxWidth:720,margin:'8px auto',touchAction:'none',cursor:'crosshair',imageRendering:'pixelated'}}>
      <rect x="0" y="0" width={WIDTH} height={HEIGHT} fill="var(--surface-2)"/>
      {semanticRuns.map((run,i)=><rect key={`base-${i}`} x={run.x} y={run.y} width={run.width} height="1" fill={paint(run.key)} opacity=".16"/>)}
      {activeRuns.filter(run=>run.key!=='unassigned').map((run,i)=><rect key={`view-${i}`} x={run.x} y={run.y} width={run.width} height="1" fill={paint(run.key)} opacity=".76"/>)}
      <line x1={x+.5} x2={x+.5} y1="0" y2={HEIGHT} stroke="var(--surface)" strokeWidth=".22" strokeDasharray="1 1" pointerEvents="none"/>
      <line x1="0" x2={WIDTH} y1={y+.5} y2={y+.5} stroke="var(--surface)" strokeWidth=".22" strokeDasharray="1 1" pointerEvents="none"/>
      <rect x={x} y={y} width="1" height="1" fill="none" stroke="var(--ink)" strokeWidth=".35" pointerEvents="none"/>
    </svg>
    <Legend items={legend}/>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>At ({x}, {y}): class <strong>{className}</strong>; {isThing ? `instance ${selected.instance}` : "no instance identity"}. Position is measured from the top-left corner.</> : <>En ({x}, {y}): clase <strong>{className}</strong>; {isThing?`instancia ${selected.instance}`:'sin identidad de instancia'}. La posición se mide desde la esquina superior izquierda.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>In semantic segmentation all pixels of a category share a label, even when two cars are distinct. In instance segmentation only masks of individual things are colored; faded regions have no instance mask. In panoptic segmentation each pixel has a class and things also have an identity; no pair of segments shares pixels.</> : <>En semántica todos los píxeles de una categoría comparten etiqueta, aunque dos coches sean distintos. En instancias solo se colorean las máscaras de cosas individuales; las regiones atenuadas no tienen máscara de instancia. En panóptica, cada píxel tiene una clase y las cosas también una identidad; ninguna pareja de segmentos comparte píxeles.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Here car and person are things; sky, building, road, sidewalk and tree are stuff. The distinction depends on the dataset taxonomy. Scene rectangles and disks are rasterized in a fixed order: where they overlap, the last determines the visible label. Void and crowd regions are not modeled.</> : <>Aquí coche y persona son things; cielo, edificio, calzada, acera y árbol son stuff. La distinción depende de la taxonomía del conjunto. Los rectángulos y discos de la escena se rasterizan en orden fijo: donde se solapan, el último determina la etiqueta visible. No se modelan regiones void ni crowd.</>}</p>
  </Widget>;
}
