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
export default function PhaseMatters({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [phase,setPhase]=useState<Phase>('original');
 return <Widget layout="bottom" hint={english ? "Choose a phase and play the same phrase. Magnitude consistency does not measure intelligibility." : "Elige una fase y reproduce la misma frase. La consistencia de magnitud no mide inteligibilidad."} onReset={()=>setPhase('original')}
 controls={<Segmented label={english ? "Reconstruction" : "Reconstrucción"} value={phase} onChange={setPhase} options={[{value:'original',label:'Original'},{value:'random',label:(english ? 'Random' : 'Aleatoria')},{value:'1',label:(english ? '1 iteration' : '1 iteración')},{value:'10',label:'10'},{value:'100',label:'100'}]}/>}
 readouts={<><Readout label={english ? "Relative magnitude error" : "Error relativo de magnitud"} value={num(data.errors[phase],4)}/><Readout label={english ? "Sample rate" : "Muestreo"} value="16 kHz"/></>}>
 <p>{english ? "SAPI-synthesized phrase: ‘Please place the blue block on the table.’ All versions use the same STFT magnitude and common gain. Random phase uses a fixed seed; Griffin–Lim refines it without knowing original phase." : "Frase de voz sintetizada por SAPI: «Please place the blue block on the table.» Todas las versiones usan la misma magnitud STFT y ganancia común. La fase aleatoria se genera con semilla fija; Griffin-Lim la refina sin conocer la fase original."}</p>
 <audio key={phase} controls preload="none" src={audio[phase]} style={{maxWidth:'100%'}} aria-label={english ? "Play phase reconstruction" : "Reproducir reconstrucción de fase"}/>
 <p>{english ? "The displayed error is the relative norm between target magnitude and the reconstructed signal’s STFT. It may decrease without recovering the original waveform or sound." : "El error mostrado es la norma relativa entre la magnitud objetivo y la STFT de la señal reconstruida. Puede disminuir sin recuperar la forma de onda o el sonido original."}</p>
 </Widget>;
}
