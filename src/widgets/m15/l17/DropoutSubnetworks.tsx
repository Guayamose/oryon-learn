import { useState } from 'react';
import { Button, Readout, Segmented, Slider, Widget, num, rng, useNarrow } from '@/widgets/kit';

type Mode = 'train' | 'eval';
const x = [1, -0.5];
const weights = [[1, -1], [-0.5, 1], [0.5, 0.5]];
const bias = [-0.2, 1.5, 0.2];
const outputWeights = [1, -1.5, 0.8];
const h = weights.map((row, j) => Math.max(0, row.reduce((s, w, i) => s+w*x[i], bias[j])));

function result(mask: number[], p: number) {
  const activations = h.map((v, i) => v*mask[i]/(1-p));
  const z = activations.reduce((sum, value, i) => sum+value*outputWeights[i], 0.1);
  return { activations, z, y:Math.max(0,z) };
}

function expectation(p: number) {
  let meanZ = 0, meanY = 0;
  for (let n=0;n<8;n++) {
    const mask = h.map((_,i) => (n >> i) & 1);
    const kept = mask.reduce((s,v) => s+v,0);
    const probability = (1-p)**kept*p**(3-kept);
    const { z, y } = result(mask,p);
    meanZ += probability*z;
    meanY += probability*y;
  }
  return { meanZ, meanY };
}

/** Red determinista y enumeración exacta de sus ocho máscaras. */
export default function DropoutSubnetworks({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p,setP] = useState(0.5);
  const [mode,setMode] = useState<Mode>('train');
  const [sample,setSample] = useState(0);
  const narrow = useNarrow();
  const fontSize = narrow ? 22 : 14;
  const random = rng(1706+sample);
  const mask = h.map(() => mode==='eval' ? 1 : Number(random.uniform() >= p));
  const shown = mode==='train' ? result(mask,p) : result(mask,0);
  const baseline = result([1,1,1],0);
  const average = expectation(p);
  return <Widget layout="bottom" hint={en ? 'Change p and sample another mask. Compare eval with the exact mean of eight subnetworks.' : 'Cambia p y muestrea otra máscara. Compara eval con la media exacta de las ocho subredes.'} onReset={() => {setP(0.5);setMode('train');setSample(0);}}
    controls={<>
      <Slider label={en ? 'Drop probability p' : 'Probabilidad de apagar p'} value={p} min={0} max={0.9} step={0.05} onChange={setP} format={v=>num(v,2)} />
      <Segmented<Mode> label={en ? 'Mode' : 'Modo'} value={mode} onChange={setMode} options={[{value:'train',label:en ? 'Training' : 'Entrenamiento'},{value:'eval',label:en ? 'Evaluation' : 'Evaluación'}]} />
      <Button onClick={()=>setSample(n=>n+1)} disabled={mode==='eval'}>{en ? 'Sample mask' : 'Muestrear máscara'}</Button>
    </>}
    readouts={<>
      <Readout label={en ? 'Displayed output' : 'Salida mostrada'} value={num(shown.y,3)} emphasis />
      <Readout label={en ? 'Evaluation output' : 'Salida en evaluación'} value={num(baseline.y,3)} />
      <Readout label={en ? 'Exact mean output' : 'Media exacta de salidas'} value={num(average.meanY,3)} />
      <Readout label={en ? 'Exact mean of z' : 'Media exacta de z'} value={num(average.meanZ,3)} />
      <Readout label={en ? 'Displayed mask' : 'Máscara mostrada'} value={mask.join(', ')} />
      <Readout label={en ? 'Displayed activations' : 'Activaciones mostradas'} value={shown.activations.map(v=>num(v,2)).join(', ')} />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? 'A fixed network with two inputs and three ReLU hidden neurons. Dimmed connections indicate zeroed activations; the mask is generated reproducibly with one pseudorandom number per component. The exact mean assumes independent components.' : 'Una red fija con dos entradas y tres neuronas ocultas ReLU. Las conexiones apagadas indican activaciones anuladas; la máscara se genera de forma reproducible con un número pseudoaleatorio por componente. La media exacta supone componentes independientes.'}</p>
    <svg viewBox="0 0 600 225" role="img" aria-label={en ? 'Network with two inputs, three dropout hidden neurons and ReLU output' : 'Red con dos entradas, tres neuronas ocultas con dropout y salida ReLU'} style={{width:'100%',height:'auto',maxHeight:250}}>
      {x.map((_,i)=>h.map((_,j)=><line key={`${i}-${j}`} x1="110" y1={72+i*80} x2="285" y2={42+j*70} stroke={mask[j]?'var(--viz-1)':'var(--ink-3)'} strokeOpacity={mask[j]?0.65:0.2} strokeWidth="2" />))}
      {h.map((_,j)=><line key={j} x1="285" y1={42+j*70} x2="470" y2="112" stroke={mask[j]?'var(--viz-1)':'var(--ink-3)'} strokeOpacity={mask[j]?0.65:0.2} strokeWidth="2" />)}
      {x.map((v,i)=><g key={i}><circle cx="110" cy={72+i*80} r="15" fill="var(--viz-1)" /><text x="85" y={78+i*80} textAnchor="end" fill="var(--ink)" fontSize={fontSize}>x{i+1}={v}</text></g>)}
      {h.map((_,j)=><g key={j}><circle cx="285" cy={42+j*70} r="15" fill={mask[j]?'var(--viz-2)':'var(--surface-2)'} stroke="var(--ink-2)" /><text x="285" y={20+j*70} textAnchor="middle" fill="var(--ink)" fontSize={fontSize}>{num(shown.activations[j],2)}</text></g>)}
      <circle cx="470" cy="112" r="16" fill="var(--viz-3)" /><text x="495" y="118" fill="var(--ink)" fontSize={fontSize}>{num(shown.y,2)}</text>
    </svg>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'x=(1; −0.5), rows of W₁: (1; −1), (−0.5; 1), (0.5; 0.5); b₁=(−0.2; 1.5; 0.2), w₂=(1; −1.5; 0.8), b₂=0.1. Output is ReLU(z). In training each surviving activation is divided by 1−p; in eval it is unscaled. The mean enumerates the 2³ masks and their probabilities.' : 'x=(1; −0,5), filas de W₁: (1; −1), (−0,5; 1), (0,5; 0,5); b₁=(−0,2; 1,5; 0,2), w₂=(1; −1,5; 0,8), b₂=0,1. La salida es ReLU(z). En entrenamiento cada activación superviviente se divide por 1−p; en eval no se escala. La media se calcula enumerando las 2³ máscaras y sus probabilidades.'}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'Expected z matches evaluation z because the last combination is linear, but a subsequent ReLU can make mean output differ from the full network. This network is an example, not a guarantee for every architecture.' : 'La esperanza de z coincide con z en evaluación porque la última combinación es lineal, pero una ReLU posterior puede hacer que la media de salidas difiera de la red completa. Esta red es un ejemplo, no una garantía sobre cualquier arquitectura.'}</p>
  </Widget>;
}
