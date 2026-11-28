import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, BarChart, num, r2 } from '@/widgets/kit';

/** Cuenta tráfico en un plan de bloques explícito, no en un kernel real. */
export default function TileTraffic({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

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
  return <Widget locale={locale} hint={tr("Cambia tamaño de bloque y máscara. La fila azul muestra un bloque de consultas y las claves que visita.", "Change block size and mask. The blue row shows a query block and the keys it visits.")} onReset={() => {setT(512);setB(32);setSram(64);setCausal(false);setRow(1);}}
    controls={<><Slider label={tr("Longitud T", "Length T")} value={T} min={128} max={1024} step={128} onChange={setT} /><Slider label={tr("Lado de bloque", "Block side")} value={B} min={16} max={128} step={16} onChange={setB} /><Slider label={tr("Bloque de consultas", "Query block")} value={selected} min={1} max={n} step={1} onChange={setRow} /><Slider label={tr("SRAM disponible (KiB)", "Available SRAM (KiB)")} value={sram} min={16} max={256} step={16} onChange={setSram} /><Toggle label={tr("Máscara causal", "Causal mask")} checked={causal} onChange={setCausal} /></>}
    readouts={<><Readout label={tr("Pares de bloques visitados", "Block pairs visited")} value={String(pairs)} /><Readout label={tr("Espacio estimado en SRAM", "Estimated SRAM usage")} value={`${num(tileElements*2/1024,1)} KiB`} /><Readout label={tr("¿Cabe el bloque?", "Does the block fit?")} value={tileElements*2<=sram*1024?tr('Sí', 'Yes'):'No'} emphasis /></>}>
    <div style={{display:'flex',justifyContent:'center'}}>
      <svg viewBox="0 0 200 190" width="230" style={{maxWidth:'100%'}} role="img" aria-label={tr("Bloques de consulta por bloques de clave, con la fila elegida resaltada", "Query blocks by key blocks, with the selected row highlighted")}>
        <text x="20" y="12" fontSize="10" fill="var(--ink-2)">{tr("Columnas: bloques K", "Columns: K blocks")}</text>
        {Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>{
          const valid=!causal || j<=i;
          return <rect key={`${i}-${j}`} x={r2(20+j*cell)} y={r2(20+i*cell)} width={r2(Math.max(0,cell-0.4))} height={r2(Math.max(0,cell-0.4))} fill={valid?(i===selected-1?'var(--viz-1)':'var(--surface-3)'):'var(--surface-2)'} />;
        }))}
      </svg>
    </div>
    <BarChart data={[{label:tr("Materializada", "Materialized"),value:trafficDense/2**20},{label:tr("Por bloques", "Tiled"),value:trafficTile/2**20}]} y={{label:tr("MiB transferidos", "MiB transferred")}} height={240} />
  </Widget>;
}
