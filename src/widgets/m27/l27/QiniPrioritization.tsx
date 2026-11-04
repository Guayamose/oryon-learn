import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, Readout, Segmented, Slider, Widget, num, pct, r2, usePlot } from '@/widgets/kit';
import { qiniEvaluate, qiniSample, type QiniRule } from './QiniModel';

function QiniPoint({ x, y }: { x: number; y: number }) {
  const { sx, sy } = usePlot();
  return <circle cx={r2(sx(x))} cy={r2(sy(y))} r="4" fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth="2" />;
}

/** Las escalas quedan fuera del área de datos también cuando cero está arriba. */
function VerticalScale({ domain }: { domain: [number, number] }) {
  const [lo, hi] = domain;
  return <div aria-hidden="true" style={{position:'absolute',left:0,top:6,bottom:28,width:38,display:'flex',flexDirection:'column',justifyContent:'space-between',alignItems:'flex-end',color:'var(--viz-text)',fontSize:10,pointerEvents:'none'}}>
    <span>{num(hi,2)}</span><span>{num((lo+hi)/2,2)}</span><span>{num(lo,2)}</span>
  </div>;
}

function HorizontalScale() {
  return <div aria-hidden="true" style={{display:'flex',justifyContent:'space-between',margin:'-1.5rem 18px 1.2rem 45px',position:'relative',color:'var(--viz-text)',fontSize:10,pointerEvents:'none'}}>
    {[0,.25,.5,.75,1].map(q=><span key={q}>{num(q,2)}</span>)}
  </div>;
}

/** Ganancia acumulada y TOC comparten la muestra y el orden de prioridad. */
export default function QiniPrioritization() {
  const [rule,setRule] = useState<QiniRule>('directa');
  const [noise,setNoise] = useState(.4);
  const [budget,setBudget] = useState(30);
  const [seed,setSeed] = useState(272701);
  const rows = useMemo(() => qiniSample(seed), [seed]);
  const result = useMemo(() => qiniEvaluate(rows,rule,noise,budget/100), [rows,rule,noise,budget]);
  const q = budget/100;
  const gainPoints = result.gain.map(p=>p[1]);
  const tocPoints = result.toc.map(p=>p[1]);
  const range = (values: number[]): [number,number] => {
    const min = Math.min(0,...values), max = Math.max(0,...values);
    const pad = Math.max(.1,(max-min)*.12);
    return [Math.floor((min-pad)*10)/10,Math.ceil((max+pad)*10)/10];
  };
  const style = { color:'var(--ink-2)', fontSize:'var(--text-sm)', lineHeight:1.5 };
  const gainRange = range([...gainPoints,result.ate]);
  const tocRange = range(tocPoints);
  return <Widget layout="bottom" onReset={()=>{setRule('directa');setNoise(.4);setBudget(30);setSeed(272701);}}
    hint="Cambia la prioridad y el presupuesto para comparar el beneficio acumulado con el reparto al azar."
    controls={<>
      <Segmented label="Prioridad simulada" value={rule} onChange={setRule} options={[
        { value:'directa', label:'Señal directa' }, { value:'inversa', label:'Señal inversa' }, { value:'azar', label:'Azar' }
      ]} />
      <Slider label="Ruido de la señal" min={0} max={2} step={.1} value={noise} onChange={setNoise} />
      <Slider label="Presupuesto de tratamiento (%)" min={5} max={100} step={5} value={budget} onChange={setBudget} />
      <Button onClick={()=>setSeed(s=>s+1)}>Nueva muestra</Button>
    </>}
    readouts={<>
      <Readout label="Ganancia estimada en el presupuesto" value={num(result.selectedGain,3)} emphasis />
      <Readout label="TOC en el presupuesto" value={num(result.selectedToc,3)} />
      <Readout label="QINI" value={num(result.qini,3)} />
      <Readout label="AUTOC" value={num(result.autoc,3)} />
    </>}>
    <p style={style}>Ordena 400 unidades por una señal fijada antes de observar sus resultados. La curva muestra la ganancia por persona de toda la población si tratas a la fracción q con mayor prioridad; la línea discontinua representa tratar al azar la misma fracción.</p>
    <Legend items={[{label:'Ganancia acumulada estimada',color:'var(--viz-1)',kind:'line'},{label:'Referencia aleatoria',color:'var(--viz-2)',kind:'line'},{label:'Presupuesto elegido',color:'var(--viz-3)',kind:'dot'}]} />
    <div style={{position:'relative'}}>
    <Plot x={[0,1]} y={gainRange} height={220} equal={false} grid="major" axes={false} xStep={.25} margin={{left:45,right:18,bottom:34,top:12}} ariaLabel="Ganancia acumulada frente a la fracción tratada">
      <Curve points={result.gain} color="var(--viz-1)" width={2.4} />
      <Curve points={[[0,0],[1,result.ate]]} color="var(--viz-2)" dashed width={2} />
      <QiniPoint x={q} y={result.selectedGain} />
    </Plot>
    <VerticalScale domain={gainRange} />
    </div>
    <HorizontalScale />
    <p style={{...style,textAlign:'right',margin:'0 1rem .5rem'}}>Fracción tratada q</p>
    <p style={style}>TOC(q) compara el efecto medio en el grupo prioritario con el efecto medio de toda la muestra. Su área es AUTOC. La diferencia entre ganancia y referencia es q × TOC(q); el área de esa diferencia es QINI. Ambos son miembros distintos de la familia RATE.</p>
    <Legend items={[{label:'TOC estimada',color:'var(--viz-1)',kind:'line'},{label:'Sin mejora sobre el promedio',color:'var(--viz-2)',kind:'line'}]} />
    <div style={{position:'relative'}}>
    <Plot x={[0,1]} y={tocRange} height={200} equal={false} grid="major" axes={false} xStep={.25} margin={{left:45,right:18,bottom:34,top:12}} ariaLabel="TOC frente a la fracción tratada">
      <Curve points={result.toc} color="var(--viz-1)" width={2.4} />
      <Curve points={[[0,0],[1,0]]} color="var(--viz-2)" dashed width={2} />
      <QiniPoint x={q} y={result.selectedToc} />
    </Plot>
    <VerticalScale domain={tocRange} />
    </div>
    <HorizontalScale />
    <p style={{...style,textAlign:'right',margin:'0 1rem .5rem'}}>Fracción tratada q</p>
    <p style={style}>Modelo: X uniforme en [−1, 1], T asignado con probabilidad ½, Y=X²+T(0,4+1,2X)+ε, con ε normal de desviación 0,5. Las puntuaciones AIPW usan las medias y la propensión verdaderas; son ruidosas aunque se conozca el modelo. La señal directa es X+ruido, la inversa −X+ruido y la aleatoria no usa X. No representan modelos ajustados.</p>
    <p style={style}>Para tratar al {pct(q)}, la ganancia verdadera de esta muestra simulada es {num(result.selectedTrueGain,3)} por persona de la población; la estimación usa los resultados observados y las funciones verdaderas del modelo, y puede diferir. La ganancia es incremental frente a no tratar, no el valor absoluto de la política. Semilla {seed}.</p>
    <p style={style}>G(q) interpola linealmente las ganancias entre rangos consecutivos, equivalente a tratar una fracción de la siguiente unidad. Las integrales QINI y AUTOC se calculan sobre esa interpolación; la curva TOC conecta sus valores por rango y en q=0 muestra el límite por la derecha. Empates de prioridad se resuelven por índice. Una sola muestra no da incertidumbre ni demuestra superioridad universal.</p>
  </Widget>;
}
