import { useState } from 'react';
import { Widget, Segmented, Readout } from '@/widgets/kit';
import original from './assets/original.png?url';
import reconstruction from './assets/reconstruction.png?url';
import noise025 from './assets/noise025.png?url';
import noise05 from './assets/noise05.png?url';
import noise1 from './assets/noise1.png?url';
import channel0 from './assets/channel0.png?url';
import channel1 from './assets/channel1.png?url';
import channel2 from './assets/channel2.png?url';
import channel3 from './assets/channel3.png?url';

const states = {
  '0': {image:reconstruction, mae:'8.16'},
  '0.25': {image:noise025, mae:'17.32'},
  '0.5': {image:noise05, mae:'32.51'},
  '1': {image:noise1, mae:'58.19'},
};
type Level = keyof typeof states;
export default function LatentViewer() {
  const [level,setLevel] = useState<Level>('0');
  return <Widget onReset={()=>setLevel('0')}
    hint="Las cuatro decodificaciones usan la misma muestra normal multiplicada por el nivel elegido; el error es RGB medio por canal, entre 0 y 255, para esta fotografía."
    controls={<Segmented label="Desviación del ruido en latente escalado" value={level} onChange={setLevel}
      options={[{value:'0',label:'0'},{value:'0.25',label:'0.25'},{value:'0.5',label:'0.5'},{value:'1',label:'1'}]} />}
    readouts={<Readout label="Error absoluto medio RGB" value={states[level].mae} emphasis />}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:12}}>
      <div style={{minWidth:0}}><strong>Fotografía original</strong><img src={original} alt="Fotografía original de una astronauta" style={{display:'block',width:'100%',height:'auto'}} /></div>
      <div style={{minWidth:0}}><strong>{level === '0' ? 'Reconstrucción sin ruido' : `Decodificada con σ = ${level}`}</strong><img src={states[level].image} alt={`Reconstrucción con ruido ${level}`} style={{display:'block',width:'100%',height:'auto'}} /></div>
    </div>
    <p style={{margin:'16px 0 8px'}}>Canales del latente original (32 × 32), cada uno reescalado de mínimo a máximo:</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:8}}>
      {[channel0,channel1,channel2,channel3].map((image,i)=><div key={i} style={{minWidth:0}}>
        <span>Canal {i+1}</span><img src={image} alt={`Canal latente ${i+1}`} style={{display:'block',width:'100%',imageRendering:'pixelated'}} />
      </div>)}
    </div>
  </Widget>;
}
