import { useState } from 'react';
import { Legend, Readout, Slider, Toggle, Widget, num, pct, r2, useWidth } from '@/widgets/kit';

type Shares = { car: number; red: number; blue: number };

/** Cuotas exactas en logit y logit anidado con un nido de autobuses. */
export function busShares(delta: number, lambda: number, blue: boolean): { logit: Shares; nested: Shares } {
  const count = blue ? 2 : 1;
  const busWeight = Math.exp(delta);
  const plainCar = 1 / (1 + count * busWeight);
  const nestedCar = 1 / (1 + Math.pow(count, lambda) * busWeight);
  const share = (car: number): Shares => ({
    car, red: (1-car)/count, blue: blue ? (1-car)/count : 0,
  });
  return { logit: share(plainCar), nested: share(nestedCar) };
}

/** La IIA y la sustitución parcial dentro de un nido. */
export default function RedBlueBus() {
  const [lambda,setLambda]=useState(.3);
  const [delta,setDelta]=useState(0);
  const [blue,setBlue]=useState(true);
  const [ref,width]=useWidth<HTMLDivElement>(650,260);
  const data=busShares(delta,lambda,blue), previous=busShares(delta,lambda,false);
  const left=14, available=Math.max(180,width-28), barHeight=26;
  const rows=[{label:'Logit simple',s:data.logit},{label:'Logit anidado',s:data.nested}];
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.55rem 0'};
  return <Widget layout="bottom" hint="Añade el autobús azul y cambia la similitud dentro del nido."
    onReset={()=>{setLambda(.3);setDelta(0);setBlue(true);}}
    controls={<>
      <Toggle label="Añadir autobús azul idéntico" checked={blue} onChange={setBlue}/>
      <Slider label="Disimilitud del nido λ" min={.1} max={1} step={.05} value={lambda} onChange={setLambda} format={v=>num(v,2)}/>
      <Slider label="Utilidad del autobús menos utilidad del coche" min={-1.5} max={1.5} step={.1} value={delta} onChange={setDelta} format={v=>num(v,1)}/>
    </>}
    readouts={<>
      <Readout label="Coche antes de añadir azul" value={pct(previous.logit.car,1)}/>
      <Readout label="Coche con logit simple" value={pct(data.logit.car,1)}/>
      <Readout label="Coche con logit anidado" value={pct(data.nested.car,1)} emphasis/>
      <Readout label="Cociente coche / rojo en logit" value={num(data.logit.car/data.logit.red,3)}/>
    </>}>
    <p style={paragraph}>Coche y autobús rojo existen siempre. El azul, si se añade, tiene la misma utilidad observable que el rojo. Las barras son probabilidades calculadas, no cuotas de datos reales.</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width="100%" height="175" viewBox={'0 0 '+width+' 175'} role="img" aria-label="Cuotas de coche y autobuses en dos modelos de elección">
        {rows.map(({label,s},i)=>{
          const y=32+i*74;
          const widths=[s.car,s.red,s.blue].map(x=>x*available);
          const start=[left,left+widths[0],left+widths[0]+widths[1]];
          return <g key={label}>
            <text x={left} y={y-9} fill="var(--ink)" fontSize="12">{label}</text>
            {widths.map((w,j)=><g key={j}>
              <rect x={r2(start[j])} y={y} width={r2(w)} height={barHeight} fill={['var(--viz-3)','var(--viz-8)','var(--viz-1)'][j]} opacity=".8"/>
            </g>)}
            <text x={left} y={y+43} fill="var(--ink-2)" fontSize="11">
              Coche {pct(s.car,1)} · Rojo {pct(s.red,1)} · Azul {pct(s.blue,1)}
            </text>
          </g>;
        })}
      </svg>
    </div>
    <Legend items={[{label:'Coche',color:'var(--viz-3)',kind:'dot'},{label:'Autobús rojo',color:'var(--viz-8)',kind:'dot'},{label:'Autobús azul',color:'var(--viz-1)',kind:'dot'}]}/>
    <p style={paragraph}>Toma Vcoche=0 y Vrojo=Vazul=Δ. En logit simple, cada peso es exp(V); el cociente de las probabilidades de coche y rojo no cambia cuando aparece azul. En el modelo anidado los dos autobuses comparten un nido con disimilitud λ: el peso del nido es [Σⱼ exp(Vⱼ/λ)]^λ y dentro de él se reparten según exp(Vⱼ/λ). El coche forma su propio nido.</p>
    <p style={paragraph}>Con λ=1 el modelo anidado coincide con el logit simple. Al reducir λ, la nueva alternativa resta una parte relativamente mayor de cuota al autobús parecido, pero también puede restar cuota al coche; solo en el límite λ→0 la cuota externa permanece igual en este ejemplo de duplicados exactos. La parametrización estándar requiere 0&lt;λ≤1.</p>
  </Widget>;
}
