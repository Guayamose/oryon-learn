import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, useWidth, r2 } from '@/widgets/kit';

const N=16;
function allowed(i:number,j:number,w:number,d:number,global:boolean,random:boolean) {
  if(j>i) return false;
  const local=(i-j)%d===0 && (i-j)/d<w;
  const globals=global && (i%4===0 || j%4===0);
  const extra=random && ((i*73+j*31+19)%17===0);
  return local || globals || extra;
}

/** Máscara causal determinista y propagación exacta del campo receptivo. */
export default function Sparse({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [w,setW]=useState(3), [d,setD]=useState(1), [layers,setLayers]=useState(2);
  const [global,setGlobal]=useState(false), [random,setRandom]=useState(false);
  const [ref,width]=useWidth<HTMLDivElement>();
  let reach=new Set([N-1]);
  for(let l=0;l<layers;l++) {
    const next=new Set<number>();
    for(const i of reach) for(let j=0;j<N;j++) if(allowed(i,j,w,d,global,random)) next.add(j);
    reach=next;
  }
  const size=Math.min(288,Math.max(160,width-35)), cell=size/N;
  return <Widget locale={locale} hint={tr("La fila es consulta y la columna es clave. Las conexiones aleatorias son deterministas y se mantienen en todas las capas.", "The row is the query and the column is the key. Random connections are deterministic and remain the same across layers.")} onReset={()=>{setW(3);setD(1);setLayers(2);setGlobal(false);setRandom(false);}}
    controls={<><Slider label={tr("Claves por ventana", "Keys per window")} min={1} max={6} step={1} value={w} onChange={setW} /><Slider label={tr("Dilatación", "Dilation")} min={1} max={4} step={1} value={d} onChange={setD} /><Slider label={tr("Capas", "Layers")} min={1} max={6} step={1} value={layers} onChange={setLayers} /><Toggle label={tr("Tokens globales cada cuatro posiciones", "Global tokens every four positions")} checked={global} onChange={setGlobal} /><Toggle label={tr("Conexiones adicionales deterministas", "Additional deterministic connections")} checked={random} onChange={setRandom} /></>}
    readouts={<><Readout label={tr("Posiciones alcanzables desde 15", "Positions reachable from 15")} value={String(reach.size)} emphasis /><Readout label={tr("Índices", "Indices")} value={[...reach].sort((a,b)=>a-b).join(', ')} /></>}>
    <div ref={ref} style={{width:'100%'}}><svg width={width} height={size+43} role="img" aria-label={tr("Máscara de atención causal dispersa", "Sparse causal attention mask")}>
      {Array.from({length:N},(_,i)=>Array.from({length:N},(_,j)=><rect key={`${i}-${j}`} x={r2(27+j*cell)} y={r2(4+i*cell)} width={r2(cell-1)} height={r2(cell-1)} fill={allowed(i,j,w,d,global,random)?'var(--viz-1)':'var(--surface-2)'} />))}
      <text x="4" y="17" fontSize="11" fill="var(--ink-2)">0</text><text x="4" y={r2(size)} fontSize="11" fill="var(--ink-2)">15</text>
      <text x="27" y={r2(size+20)} fontSize="11" fill="var(--ink-2)">0</text><text x={r2(27+size)} y={r2(size+20)} textAnchor="end" fontSize="11" fill="var(--ink-2)">15</text>
      <text x={r2(27+size/2)} y={r2(size+37)} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{tr("clave", "key")}</text>
    </svg></div>
  </Widget>;
}
