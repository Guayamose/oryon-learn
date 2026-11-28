import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, num } from '@/widgets/kit';

type Model = 'TransE' | 'DistMult' | 'RotatE';
type Pattern = 'simetria' | 'inversa' | 'composicion';
const note: Record<Model, Record<Pattern, string>> = {
  TransE: { simetria: 'Para satisfacer exactamente ambos sentidos con el mismo vector, la traslación debe ser cero.', inversa: 'La traslación inversa es −r.', composicion: 'Dos traslaciones exactas se componen sumando vectores.' },
  DistMult: { simetria: 'El producto diagonal asigna siempre igual puntuación a ambos órdenes.', inversa: 'Una relación y su inversa pueden compartir puntuación; este modelo no distingue órdenes.', composicion: 'Las matrices diagonales se multiplican coordenada a coordenada; esto no impone reglas al entrenar.' },
  RotatE: { simetria: 'Con entidades no nulas y ajustes exactos, una relación simétrica exige fase 0 o π.', inversa: 'La rotación inversa cambia el signo de la fase.', composicion: 'Las fases de dos rotaciones exactas se suman módulo 2π.' },
};
export default function GeometriaRelaciones({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const translations:Record<string,string>={"Para satisfacer exactamente ambos sentidos con el mismo vector, la traslación debe ser cero.":"To exactly satisfy both directions with the same vector, translation must be zero.","La traslación inversa es −r.":"The inverse translation is −r.","Dos traslaciones exactas se componen sumando vectores.":"Two exact translations compose by adding vectors.","El producto diagonal asigna siempre igual puntuación a ambos órdenes.":"The diagonal product always assigns equal scores to both orders.","Una relación y su inversa pueden compartir puntuación; este modelo no distingue órdenes.":"A relation and its inverse can share a score; this model does not distinguish order.","Las matrices diagonales se multiplican coordenada a coordenada; esto no impone reglas al entrenar.":"Diagonal matrices multiply coordinatewise; this imposes no rules during training.","Con entidades no nulas y ajustes exactos, una relación simétrica exige fase 0 o π.":"With nonzero entities and exact fits, a symmetric relation requires phase 0 or π.","La rotación inversa cambia el signo de la fase.":"The inverse rotation changes the phase sign.","Las fases de dos rotaciones exactas se suman módulo 2π.":"The phases of two exact rotations add modulo 2π."};
  const [model, setModel] = useState<Model>('TransE');
  const [pattern, setPattern] = useState<Pattern>('simetria');
  const [degrees, setDegrees] = useState(90);
  const [length, setLength] = useState(.6);
  const [hxValue, setHx] = useState(.6), [hyValue, setHy] = useState(.2);
  const [txValue, setTx] = useState(.2), [tyValue, setTy] = useState(.6);
  const h=[hxValue,hyValue], t=[txValue,tyValue];
  const angle = degrees * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  const transform = (z: number[]) => model === 'TransE' ? [z[0]+length*c, z[1]+length*s] : model === 'RotatE' ? [z[0]*c-z[1]*s,z[0]*s+z[1]*c] : [z[0]*c,z[1]];
  const transformed = transform(h), reverse = transform(t);
  const score = model === 'DistMult' ? transformed[0]*t[0] + transformed[1]*t[1] : -Math.hypot(transformed[0]-t[0],transformed[1]-t[1]);
  const reverseScore = model === 'DistMult' ? reverse[0]*h[0] + reverse[1]*h[1] : -Math.hypot(reverse[0]-h[0],reverse[1]-h[1]);
  const extent=Math.max(1,...h.map(Math.abs),...t.map(Math.abs),...transformed.map(Math.abs));
  const xy=([x,y]:number[])=>[200+x*110/extent,145-y*110/extent];
  const [hx,hy]=xy(h), [tx,ty]=xy(t), [px,py]=xy(transformed);
  return <Widget locale={locale} hint={en?"Place entities and change model family, phase and pattern.":"Coloca las entidades y cambia la familia, la fase y el patrón."} onReset={() => { setModel('TransE'); setPattern('simetria'); setDegrees(90); setLength(.6); setHx(.6); setHy(.2); setTx(.2); setTy(.6); }}
    controls={<><Segmented label={en?"Model":"Modelo"} value={model} onChange={setModel} options={[{value:'TransE',label:'TransE'}, {value:'DistMult',label:'DistMult'}, {value:'RotatE',label:'RotatE'}]} /><Segmented label={en?"Pattern":"Patrón"} value={pattern} onChange={setPattern} options={[{value:'simetria',label:en?'Symmetry':'Simetría'}, {value:'inversa',label:en?'Inverse':'Inversa'}, {value:'composicion',label:en?'Composition':'Composición'}]} /><Slider label={en?"Angle in degrees":"Ángulo en grados"} value={degrees} min={-180} max={180} step={15} onChange={setDegrees} />{model === 'TransE' && <Slider label={en?"Translation length":"Longitud de la traslación"} value={length} min={0} max={1} step={.1} onChange={setLength} />}<Slider label={en?"Head h: x coordinate":"Cabeza h: coordenada x"} value={hxValue} min={-1} max={1} step={.1} onChange={setHx} /><Slider label={en?"Head h: y coordinate":"Cabeza h: coordenada y"} value={hyValue} min={-1} max={1} step={.1} onChange={setHy} /><Slider label={en?"Tail t: x coordinate":"Cola t: coordenada x"} value={txValue} min={-1} max={1} step={.1} onChange={setTx} /><Slider label={en?"Tail t: y coordinate":"Cola t: coordenada y"} value={tyValue} min={-1} max={1} step={.1} onChange={setTy} /></>}
    readouts={<><Readout label={en?"Score h → t":"Puntuación h → t"} value={num(score, 3)} /><Readout label={en?"Score t → h":"Puntuación t → h"} value={num(reverseScore, 3)} /></>}
  >
    <div style={{padding:'0.5rem 1rem'}}><Legend items={[{label:en?'Head h':'Cabeza h',color:'var(--viz-1)',kind:'dot'}, {label:en?'Tail t':'Cola t',color:'var(--viz-3)',kind:'dot'}, {label:en?'Transformed T(h)':'Transformada T(h)',color:'var(--viz-2)',kind:'dot'}]} /></div>
    <svg viewBox="0 0 400 290" role="img" aria-label={en?"Entities and head transformation":"Entidades y transformación de la cabeza"} style={{width:'100%',height:'auto'}}>
      <line x1="20" y1="145" x2="380" y2="145" stroke="var(--ink-2)" strokeWidth="1" /><line x1="200" y1="10" x2="200" y2="280" stroke="var(--ink-2)" strokeWidth="1" />
      <line x1={hx} y1={hy} x2={px} y2={py} stroke="var(--viz-2)" strokeWidth="3" />
      {[[hx,hy,'h','var(--viz-1)',10,18],[tx,ty,'t','var(--viz-3)',-17,-9],[px,py,'T(h)','var(--viz-2)',10,-9]].map(([x,y,label,color,dx,dy]) => <g key={String(label)}><circle cx={x} cy={y} r="7" fill={String(color)} /><text x={Number(x)+Number(dx)} y={Number(y)+Number(dy)} fill="var(--ink)" fontSize="16">{label}</text></g>)}
    </svg>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',padding:'0 1rem'}}>{en?translations[note[model][pattern]]:note[model][pattern]} {en?'TransE and RotatE use negative Euclidean distance; DistMult uses the diagonal product.':'En TransE y RotatE se usa la distancia euclídea negativa; en DistMult, el producto diagonal.'}</p>
  </Widget>;
}
