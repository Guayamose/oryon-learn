import { useState } from 'react';
import { Widget, Plot, Arrow, Curve, Slider, Segmented, Readout, Legend, num } from '@/widgets/kit';
import type {Locale} from '@/lib/i18n';

/** Composición de rotaciones y límites algebraicos de traslación y producto diagonal. */
export default function RelationRotation({locale='es'}:{locale?:Locale}){
  const english=locale==='en';
  const [phi,setPhi]=useState(90),[psi,setPsi]=useState(-45);
  const [visible,setVisible]=useState('all');
  const p=phi*Math.PI/180,q=psi*Math.PI/180;
  const a:[number,number]=[1,0], b:[number,number]=[Math.cos(p),Math.sin(p)], c:[number,number]=[Math.cos(p+q),Math.sin(p+q)];
  const circle=Array.from({length:97},(_,i):[number,number]=>[Math.cos(2*Math.PI*i/96),Math.sin(2*Math.PI*i/96)]);
  const translationError=2*Math.hypot(b[0]-a[0],b[1]-a[1]);
  const rotateError=2*Math.abs(Math.sin(p));
  return <Widget hint={english?'Move both phases. Compare composition and the error when requiring exact symmetry.':'Mueve ambas fases. Compara la composición y el error al exigir simetría exacta.'} onReset={()=>{setPhi(90);setPsi(-45);setVisible('all');}}
    controls={<><Slider label={english?'Phase of r₁ (degrees)':'Fase de r₁ (grados)'} value={phi} min={-180} max={180} step={15} onChange={setPhi}/><Slider label={english?'Phase of r₂ (degrees)':'Fase de r₂ (grados)'} value={psi} min={-180} max={180} step={15} onChange={setPsi}/><Segmented label={english?'Displayed vector':'Vector mostrado'} value={visible} onChange={setVisible} options={[{value:'all',label:english?'All':'Todos'},{value:'a',label:'h'},{value:'b',label:english?'After r₁':'Tras r₁'},{value:'c',label:english?'After r₁ and r₂':'Tras r₁ y r₂'}]}/></>}
    readouts={<><Readout label={english?'Composed phase':'Fase compuesta'} value={`${phi+psi}°`}/><Readout label={english?'RotatE symmetric error':'Error simétrico RotatE'} value={num(rotateError,3)}/><Readout label={english?'TransE symmetric error':'Error simétrico TransE'} value={num(translationError,3)}/><Readout label={english?'DistMult: both orders':'DistMult: ambos órdenes'} value={num(Math.cos(p),3)}/></>}>
    <Legend items={[...(visible==='all'||visible==='a'?[{label:english?'Entity h':'Entidad h',color:'var(--viz-1)',kind:'line' as const}]:[]),...(visible==='all'||visible==='b'?[{label:english?'h after r₁':'h después de r₁',color:'var(--viz-2)',kind:'line' as const}]:[]),...(visible==='all'||visible==='c'?[{label:english?'h after r₁ and r₂':'h después de r₁ y r₂',color:'var(--viz-3)',kind:'line' as const}]:[])]}/>
    <div style={{maxWidth:320,marginInline:'auto'}}>
      <Plot x={[-1.4,1.4]} y={[-1.4,1.4]} height={280} grid="major" ticks={false} xStep={1} yStep={1} ariaLabel={english?'Rotations in the complex plane; unit circle':'Rotaciones en el plano complejo; circunferencia de radio uno'}>
        <Curve points={circle} color="var(--ink-3)" dashed width={1}/>
        {(visible==='all'||visible==='a')&&<Arrow to={a} color="var(--viz-1)" width={2.5} />}{(visible==='all'||visible==='b')&&<Arrow to={b} color="var(--viz-2)" width={2.5} />}{(visible==='all'||visible==='c')&&<Arrow to={c} color="var(--viz-3)" width={2.5} />}
      </Plot>
    </div>
  </Widget>;
}
