import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import data from './audio-data.json';
import original from './phase-original.wav?url';
import random from './phase-random.wav?url';
import one from './phase-1.wav?url';
import ten from './phase-10.wav?url';
import hundred from './phase-100.wav?url';
type Phase='original'|'random'|'1'|'10'|'100';
const audio={original,random,'1':one,'10':ten,'100':hundred};
export default function PhaseMatters(){
 const [phase,setPhase]=useState<Phase>('original');
 return <Widget layout="bottom" hint="Elige una fase y reproduce la misma frase. La consistencia de magnitud no mide inteligibilidad." onReset={()=>setPhase('original')}
 controls={<Segmented label="Reconstrucción" value={phase} onChange={setPhase} options={[{value:'original',label:'Original'},{value:'random',label:'Aleatoria'},{value:'1',label:'1 iteración'},{value:'10',label:'10'},{value:'100',label:'100'}]}/>}
 readouts={<><Readout label="Error relativo de magnitud" value={num(data.errors[phase],4)}/><Readout label="Muestreo" value="16 kHz"/></>}>
 <p>Frase de voz sintetizada por SAPI: «Please place the blue block on the table.» Todas las versiones usan la misma magnitud STFT y ganancia común. La fase aleatoria se genera con semilla fija; Griffin-Lim la refina sin conocer la fase original.</p>
 <audio key={phase} controls preload="none" src={audio[phase]} style={{maxWidth:'100%'}} aria-label="Reproducir reconstrucción de fase"/>
 <p>El error mostrado es la norma relativa entre la magnitud objetivo y la STFT de la señal reconstruida. Puede disminuir sin recuperar la forma de onda o el sonido original.</p>
 </Widget>;
}
