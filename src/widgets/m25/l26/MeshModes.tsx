import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';
import data from './modes.json';
import pieceData from './piece_modes.json';
import panelData from './panel_modes.json';

/** Modos discretos calculados en el laboratorio sobre tres refinamientos. */
export default function MeshModes({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [level, setLevel] = useState('1');
  const [shape, setShape] = useState<'sphere'|'piece'|'panel'>('sphere');
  const [bend, setBend] = useState<'flat'|'rolled'>('flat');
  const [kind, setKind] = useState<'cotan'|'uniforme'>('cotan');
  const [mode, setMode] = useState(1);
  const [view, setView] = useState(-0.8);
  const mesh = (shape === 'sphere' ? data : shape === 'piece' ? pieceData : panelData[bend])[Number(level)];
  const vector = mesh.modes[kind].vectors[mode];
  const transform = ([x,y,z]: number[]) => {
    const h = -Math.sin(view)*x + Math.cos(view)*y;
    const depth = Math.cos(view)*x + Math.sin(view)*y;
    return [r2(200 + 125*h), r2(160 - 125*(0.8*z - 0.6*depth)), 0.6*z+0.8*depth];
  };
  const triangles = mesh.F.map((face, index) => {
    const projected = face.map(i => transform(mesh.V[i]));
    const v = face.reduce((sum,i) => sum+vector[i],0)/3;
    return {index, points:projected.map(p => `${p[0]},${p[1]}`).join(' '), depth:projected.reduce((s,p)=>s+p[2],0)/3, v};
  }).sort((a,b)=>a.depth-b.depth);
  return <Widget locale={locale} hint={en?"Compare mode and eigenvalue on meshes of different resolution. Eigenvector signs are arbitrary.":"Compara el modo y su autovalor en mallas de distinta resolución. Los signos de los autovectores son arbitrarios."} onReset={() => {setShape('sphere'); setBend('flat'); setLevel('1'); setKind('cotan'); setMode(1); setView(-0.8);}}
    controls={<><Segmented label={en?"Shape":"Forma"} value={shape} onChange={setShape} options={[{value:'sphere',label:en?'Sphere':'Esfera'},{value:'piece',label:en?'Ellipsoid':'Elipsoide'},{value:'panel',label:en?'Sheet':'Lámina'}]} />
      {shape==='panel'&&<Segmented label={en?"Configuration":"Configuración"} value={bend} onChange={setBend} options={[{value:'flat',label:en?'Flat':'Plana'},{value:'rolled',label:en?'Rolled':'Enrollada'}]}/>}
      <Segmented label={en?"Resolution":"Resolución"} value={level} onChange={setLevel} options={shape==='panel'?[{value:'0',label:en?'25 vertices':'25 vértices'},{value:'1',label:'81'},{value:'2',label:'289'}]:[{value:'0',label:en?'12 vertices':'12 vértices'},{value:'1',label:'42'},{value:'2',label:'162'}]} />
      <Segmented label={en?"Operator":"Operador"} value={kind} onChange={setKind} options={[{value:'cotan',label:en?'Cotangent':'Cotangente'},{value:'uniforme',label:en?'Graph':'Grafo'}]} />
      <Slider label={en?"Mode index":"Índice del modo"} value={mode} min={0} max={8} step={1} onChange={setMode} />
      <Slider label={en?"Camera rotation":"Giro de cámara"} value={view} min={-3.1} max={3.1} step={0.05} onChange={setView} /></>}
    readouts={<><Readout label={en?"Vertices":"Vértices"} value={String(mesh.V.length)} /><Readout label={en?"Eigenvalue":"Autovalor"} value={num(mesh.modes[kind].values[mode],4)} /></>}>
    <Legend items={[{label:en?'negative value':'valor negativo',color:'var(--div-neg)',kind:'area'},{label:en?'positive value':'valor positivo',color:'var(--div-pos)',kind:'area'}]} />
    <svg viewBox="0 0 400 320" style={{display:'block',width:'100%'}} role="img" aria-label={en?"Eigenmode on a triangulated surface":"Modo propio sobre una superficie triangulada"}>
      {triangles.map(face => <polygon key={face.index} points={face.points}
        fill={`color-mix(in srgb, ${face.v < 0 ? 'var(--div-neg)' : 'var(--div-pos)'} ${r2(15+80*Math.abs(face.v))}%, var(--viz-surface))`}
        stroke="var(--line)" strokeWidth="0.5" />)}
    </svg>
  </Widget>;
}
