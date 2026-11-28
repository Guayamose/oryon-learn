import { useEffect, useState } from 'react';
import { Histogram, Readout, Segmented, Select, Widget, num, pct } from '@/widgets/kit';
import data from './jacobian-spectrum.json';

type Activation='tanh'|'relu';
type Family='gaussian'|'orthogonal';

/** SVD real del jacobiano cuadrado, sin renormalizar la muestra. */
export default function JacobianSpectrumIsometry({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en=locale==='en';
  const [activation,setActivation]=useState<Activation>('tanh');
  const [family,setFamily]=useState<Family>('orthogonal');
  const [depth,setDepth]=useState('10');
  const [seed,setSeed]=useState('2111');
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const result=data.records.find(r=>r.activation===activation&&r.family===family&&r.depth===Number(depth)&&r.seed===Number(seed))!;
  const values=result.singular_values, visible=values.filter(v=>v<=3), beyond=values.length-visible.length;
  return <Widget layout="bottom" hint={en?'Change activation, weights, depth and seed; compare the full spectrum, not just its root mean square.':'Cambia activación, pesos, profundidad y semilla; compara el espectro completo, no solo su media cuadrática.'} onReset={()=>{setActivation('tanh');setFamily('orthogonal');setDepth('10');setSeed('2111');}}
    controls={<><Segmented<Activation> label={en?'Activation':'Activación'} value={activation} onChange={setActivation} options={[{value:'tanh',label:'tanh'},{value:'relu',label:'ReLU'}]}/><Segmented<Family> label={en?'Weights':'Pesos'} value={family} onChange={setFamily} options={[{value:'gaussian',label:en?'Gaussian':'Gaussianos'},{value:'orthogonal',label:en?'Orthogonal':'Ortogonales'}]}/><Select label={en?'Depth':'Profundidad'} value={depth} onChange={setDepth} options={data.depths.map(v=>({value:String(v),label:String(v)}))}/><Select label={en?'Seed':'Semilla'} value={seed} onChange={setSeed} options={data.seeds.map(v=>({value:String(v),label:String(v)}))}/></>}
    readouts={<><Readout label={en?'RMS of σ':'Media cuadrática de σ'} value={num(result.rms,4)} emphasis/><Readout label={en?'Maximum σ':'σ máximo'} value={num(Math.max(...values),4)}/><Readout label={en?'σ below 10⁻⁸':'σ menores de 10⁻⁸'} value={pct(result.near_zero_fraction,1)}/><Readout label={en?'Outside [0,3]':'Fuera de [0,3]'} value={String(beyond)}/></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?'Singular values calculated by SVD of a 64×64 Jacobian for one network and input. The histogram covers [0,3]; larger values are counted separately so they are not hidden.':'Valores singulares calculados por SVD de un jacobiano 64×64 para una red y una entrada concretas. El histograma cubre [0,3]; los valores mayores se cuentan aparte para no ocultarlos.'}</p>
    {ready?<Histogram values={visible} bins={24} domain={[0,3]} x={{label:en?'Singular value σ':'Valor singular σ',domain:[0,3]}} y={{label:en?'Count':'Cantidad'}} height={270} color="var(--viz-1)"/>:<div role="status" style={{height:270}}>{en?'Preparing chart…':'Preparando la gráfica…'}</div>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?'Reproducible model, chosen seed: square layers of width 64 without bias. For tanh, input standard deviation 0.01 and σw²=1 give a near-linear regime; for ReLU, standard input and σw²=2 are used. The measured sample is not rescaled to force an average. The “near zero” fraction uses threshold 10⁻⁸; it indicates lost or nearly lost directions in that sample.':'Modelo reproducible, semilla elegida: capas cuadradas de anchura 64 sin sesgo. Para tanh se usa entrada de desviación 0,01 y σw²=1, un régimen próximo al lineal; para ReLU, entrada estándar y σw²=2. La muestra medida no se reescala para forzar una media. La fracción «casi cero» usa el umbral numérico 10⁻⁸; indica direcciones perdidas o casi perdidas en esa muestra.'}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?'An RMS near 1 does not imply isometry: dispersion and values close to zero also matter. Concentration observed with near-linear tanh and orthogonal weights does not guarantee concentration at every critical point.':'Una media cuadrática cercana a 1 no implica isometría: también interesa la dispersión y si hay valores próximos a cero. La concentración observada con tanh casi lineal y pesos ortogonales no garantiza concentración en cualquier punto crítico.'}</p>
  </Widget>;
}
