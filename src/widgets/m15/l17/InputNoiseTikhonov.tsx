import { useState } from 'react';
import { Legend, Readout, Segmented, Widget, num, r2, useWidth } from '@/widgets/kit';
import experiment from './noise_regression.json';

type NoiseRecord = { sigma:number; noise_curve:number[]; penalty_curve:number[]; grid_difference_rms:number };
const records = experiment.records as NoiseRecord[];
const OPTIONS = [
  {value:'0',label:'0'}, {value:'0.05',label:'0,05'}, {value:'0.2',label:'0,2'}, {value:'0.5',label:'0,5'},
];

/** Ajustes medidos por ruido integrado y penalización del jacobiano. */
export default function InputNoiseTikhonov({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [sigma, setSigma] = useState('0.05');
  const [ref, width] = useWidth<HTMLDivElement>(320);
  const selected = Number(sigma) === 0 ? null : records.find(r => r.sigma === Number(sigma));
  if (Number(sigma) !== 0 && !selected) throw new Error('No existe un ajuste medido para este valor de σ.');
  const curves = selected ? [experiment.base_curve, selected.noise_curve, selected.penalty_curve] : [experiment.base_curve];
  const all = [...experiment.train_y,...curves.flat()];
  const ymin = Math.min(-1.1,...all)-0.1, ymax = Math.max(1.1,...all)+0.1;
  const height=290, left=44, right=15, top=14, bottom=39;
  const sx = (x:number) => left+(x+1.25)/2.5*(width-left-right);
  const sy = (y:number) => top+(ymax-y)/(ymax-ymin)*(height-top-bottom);
  const path = (values:number[]) => values.map((v,i) => `${i?'L':'M'}${r2(sx(experiment.grid[i]))},${r2(sy(v))}`).join(' ');
  const rms = selected ? Math.sqrt(meanSquared(selected.noise_curve,selected.penalty_curve)) : 0;

  return <Widget layout="bottom"
    hint={en ? 'Increase σ and compare the integrated-noise and penalized fits on the same grid.' : 'Aumenta σ y compara el ajuste con ruido integrado y el ajuste penalizado en la misma rejilla.'}
    onReset={() => setSigma('0.05')}
    controls={<Segmented label={en ? 'Noise standard deviation σ' : 'Desviación típica del ruido σ'} value={sigma} onChange={setSigma} options={OPTIONS.map(o => ({...o, label:en ? o.value : o.label}))} />}
    readouts={<>
      <Readout label={en ? 'Standard deviation σ' : 'Desviación típica σ'} value={num(Number(sigma),2)} />
      <Readout label={en ? 'RMS difference between fits on the grid' : 'Diferencia RMS entre ajustes en la rejilla'} value={num(rms,4)} emphasis />
      <Readout label={en ? 'Training points' : 'Puntos de entrenamiento'} value={String(experiment.train_x.length)} />
      <Readout label={en ? 'Adam steps' : 'Pasos de Adam'} value={String(experiment.steps)} />
    </>}
  >
    <div style={{padding:'0.4rem 0.55rem',color:'var(--ink-2)'}}>
      <p style={{margin:'0 0 0.6rem'}}>{en ? 'Compare a one-input, eight-unit tanh MLP: fit without noise, training with integrated Gaussian noise, and training without noise plus penalty σ²·mean(f′²)/2. Each method uses the same data, initial weights, and budget.' : 'Compara un MLP tanh de una entrada y ocho unidades: ajuste sin ruido, entrenamiento con ruido gaussiano integrado y entrenamiento sin ruido más la penalización σ²·media(f′²)/2. Se usan los mismos datos, pesos iniciales y presupuesto para cada método.'}</p>
      <Legend items={[
        {label:en ? 'Fit without noise' : 'Ajuste sin ruido',color:'var(--viz-1)',kind:'dash'},
        ...(selected ? [{label:en ? 'Integrated noise' : 'Ruido integrado',color:'var(--viz-2)',kind:'line' as const}, {label:en ? 'Jacobian penalty' : 'Penalización del jacobiano',color:'var(--viz-3)',kind:'line' as const}] : []),
        {label:en ? 'Training data' : 'Datos de entrenamiento',color:'var(--viz-4)',kind:'dot'},
      ]} />
      <div ref={ref} style={{width:'100%',minWidth:0}}>
        <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={en ? 'Regression fits and training points' : 'Ajustes de regresión y puntos de entrenamiento'} style={{display:'block',width:'100%',height:'auto'}}>
          {[-1,0,1].map(v=><g key={'y'+v}><line x1={left} x2={width-right} y1={r2(sy(v))} y2={r2(sy(v))} stroke="var(--line)"/><text x={left-6} y={r2(sy(v)+4)} textAnchor="end" fontSize={11} fill="var(--ink-2)">{num(v,0)}</text></g>)}
          {[-1,0,1].map(v=><g key={'x'+v}><line x1={r2(sx(v))} x2={r2(sx(v))} y1={top} y2={height-bottom} stroke="var(--line)"/><text x={r2(sx(v))} y={height-bottom+16} textAnchor="middle" fontSize={11} fill="var(--ink-2)">{num(v,0)}</text></g>)}
          <path d={path(experiment.base_curve)} fill="none" stroke="var(--viz-1)" strokeWidth={2} strokeDasharray="5 4"/>
          {selected && <path d={path(selected.noise_curve)} fill="none" stroke="var(--viz-2)" strokeWidth={2.5}/>}
          {selected && <path d={path(selected.penalty_curve)} fill="none" stroke="var(--viz-3)" strokeWidth={2.5}/>}
          {experiment.train_x.map((x,i)=><circle key={i} cx={r2(sx(x))} cy={r2(sy(experiment.train_y[i]))} r={3} fill="var(--viz-4)" stroke="var(--viz-surface)" strokeWidth={1}/>)}
          <line x1={left} x2={width-right} y1={height-bottom} y2={height-bottom} stroke="var(--ink-3)"/>
          <text x={r2((left+width-right)/2)} y={height-3} textAnchor="middle" fontSize={11} fill="var(--ink-2)">{en ? 'Input x' : 'Entrada x'}</text>
        </svg>
      </div>
      <p style={{fontSize:'var(--text-xs)',margin:'0.3rem 0 0.6rem'}}>{en ? 'Vertical axis: prediction f(x). The 19 points are y = sin(2x), without label noise. RMS difference uses 101 grid values from −1.25 to 1.25; it is not generalization error.' : 'Eje vertical: predicción f(x). Los 19 puntos son y = sen(2x), sin ruido de etiqueta. La diferencia RMS usa los 101 valores de la rejilla de −1,25 a 1,25; no es un error de generalización.'}</p>
      <p style={{fontSize:'var(--text-sm)',margin:'0.4rem 0'}}>{en ? 'Results come from the reproducible cell: 800 Adam steps and seed 1703. Expectation over noise is approximated using five Gauss-Hermite nodes; points were not hand-selected. At σ = 0 both objectives coincide and the baseline fit is shown.' : 'Los resultados proceden de la celda reproducible: 800 pasos de Adam y semilla 1703. La esperanza respecto al ruido se aproxima con cinco nodos de Gauss-Hermite; no se han dibujado puntos elegidos a mano. Con σ = 0 ambos objetivos coinciden y se representa el ajuste base.'}</p>
      <p style={{fontSize:'var(--text-sm)',margin:'0.4rem 0 0'}}>{en ? 'For squared loss, the second-order expansion also includes (f − y)f″. The isolated Jacobian penalty is an additional approximation that improves when that term is small; similarity and separation here are results of this experiment, not a guarantee for every network or training run.' : 'En pérdida cuadrática, la expansión de segundo orden también incluye el término (f − y)f″. La penalización del jacobiano aislada es una aproximación adicional que mejora cuando ese término es pequeño; similitud y separación aquí son resultados de este experimento, no una garantía para cualquier red o entrenamiento.'}</p>
    </div>
  </Widget>;
}

function meanSquared(a:number[], b:number[]) {
  return a.reduce((sum,v,i)=>sum+(v-b[i])**2,0)/a.length;
}
