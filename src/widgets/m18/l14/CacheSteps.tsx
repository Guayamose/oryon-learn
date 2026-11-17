import { useState } from 'react';
import { Widget, Slider, Readout, useWidth, r2 } from '@/widgets/kit';

/** Cuenta los productos QK causales recalculados frente a un prefijo con caché. */
export default function CacheSteps() {
  const [t,setT] = useState(4);
  const [ref,w] = useWidth<HTMLDivElement>();
  const cell = Math.min(29,(w-70)/8), left=45, top=38;
  const cached=t*(t+1)/2, repeated=t*(t+1)*(t+2)/6;
  return <Widget hint="Avanza una posición. La fila nueva consulta todas las claves válidas; las anteriores no se recalculan con caché." onReset={() => setT(4)}
    controls={<Slider label="Posiciones procesadas" value={t} min={1} max={8} step={1} onChange={setT} />}
    readouts={<><Readout label="Productos QK con caché" value={String(cached)} /><Readout label="Productos QK al recalcular prefijos" value={String(repeated)} /></>}>
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width={w} height={310} role="img" aria-label="Triángulo de posiciones causales calculadas por consulta y clave">
        <text x={left} y={20} fill="var(--ink-2)" fontSize={12}>Columnas: claves</text>
        <text x={3} y={top+8} fill="var(--ink-2)" fontSize={11}>Q</text>
        {Array.from({length:8},(_,i)=>Array.from({length:8},(_,j)=> {
          const valid=i<t && j<=i, current=i===t-1 && j<=i;
          return <rect key={`${i}-${j}`} x={r2(left+j*cell)} y={r2(top+i*cell)} width={r2(cell-2)} height={r2(cell-2)} rx={3} fill={current?'var(--viz-1)':valid?'var(--viz-2)':'var(--surface-2)'} fillOpacity={valid && !current ? 0.4 : 1} stroke="var(--line)" />;
        }))}
        <text x={left} y={top+8*cell+22} fill="var(--ink-2)" fontSize={11}>Azul: nueva; naranja: anteriores</text>
      </svg>
    </div>
  </Widget>;
}
