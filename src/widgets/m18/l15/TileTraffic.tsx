import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, BarChart, num, r2 } from '@/widgets/kit';

/** Cuenta tráfico en un plan de bloques explícito, no en un kernel real. */
export default function TileTraffic() {
  const [T,setT] = useState(512);
  const [B,setB] = useState(32);
  const [sram,setSram] = useState(64);
  const [causal,setCausal] = useState(false);
  const [row,setRow] = useState(1);
  const d=64, n=Math.ceil(T/B);
  const selected=Math.min(row,n), cell=160/n;
  let pairs=0;
  for (let i=0;i<n;i++) for (let j=0;j<n;j++) if (!causal || j<=i) pairs++;
  const tileElements=2*B*d + 2*B*d + B*B + 2*B;
  const trafficTile=2*(2*T*d+2*pairs*B*d+T);
  const trafficDense=2*(4*T*d+4*T*T);
  return <Widget hint="Cambia tamaño de bloque y máscara. La fila azul muestra un bloque de consultas y las claves que visita." onReset={() => {setT(512);setB(32);setSram(64);setCausal(false);setRow(1);}}
    controls={<><Slider label="Longitud T" value={T} min={128} max={1024} step={128} onChange={setT} /><Slider label="Lado de bloque" value={B} min={16} max={128} step={16} onChange={setB} /><Slider label="Bloque de consultas" value={selected} min={1} max={n} step={1} onChange={setRow} /><Slider label="SRAM disponible (KiB)" value={sram} min={16} max={256} step={16} onChange={setSram} /><Toggle label="Máscara causal" checked={causal} onChange={setCausal} /></>}
    readouts={<><Readout label="Pares de bloques visitados" value={String(pairs)} /><Readout label="Espacio estimado en SRAM" value={`${num(tileElements*2/1024,1)} KiB`} /><Readout label="¿Cabe el bloque?" value={tileElements*2<=sram*1024?'Sí':'No'} emphasis /></>}>
    <div style={{display:'flex',justifyContent:'center'}}>
      <svg viewBox="0 0 200 190" width="230" style={{maxWidth:'100%'}} role="img" aria-label="Bloques de consulta por bloques de clave, con la fila elegida resaltada">
        <text x="20" y="12" fontSize="10" fill="var(--ink-2)">Columnas: bloques K</text>
        {Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>{
          const valid=!causal || j<=i;
          return <rect key={`${i}-${j}`} x={r2(20+j*cell)} y={r2(20+i*cell)} width={r2(Math.max(0,cell-0.4))} height={r2(Math.max(0,cell-0.4))} fill={valid?(i===selected-1?'var(--viz-1)':'var(--surface-3)'):'var(--surface-2)'} />;
        }))}
      </svg>
    </div>
    <BarChart data={[{label:'Materializada',value:trafficDense/2**20},{label:'Por bloques',value:trafficTile/2**20}]} y={{label:'MiB transferidos'}} height={240} />
  </Widget>;
}
