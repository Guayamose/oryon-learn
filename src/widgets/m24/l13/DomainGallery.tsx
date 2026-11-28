import { useState } from 'react';
import { Widget, Toggle, Readout, Select } from '@/widgets/kit';
import p000 from './assets/scene-000.png?url';
import p001 from './assets/scene-001.png?url';
import p010 from './assets/scene-010.png?url';
import p011 from './assets/scene-011.png?url';
import p100 from './assets/scene-100.png?url';
import p101 from './assets/scene-101.png?url';
import p110 from './assets/scene-110.png?url';
import p111 from './assets/scene-111.png?url';
import texture from './assets/scene-texture.png?url';

const scenes=[p000,p001,p010,p011,p100,p101,p110,p111];
type Axis='combinado'|'texture'|'color'|'light'|'camera'|'mass'|'friction'|'latency';
const measured: Record<Exclude<Axis,'combinado'>,{image:string; nominal:string; randomized:string; target:string}>={
  texture:{image:texture,nominal:'0/50',randomized:'24/50',target:'mesa ajedrezada'},
  color:{image:p100,nominal:'12/50',randomized:'15/50',target:'colores nuevos'},
  light:{image:p010,nominal:'17/50',randomized:'34/50',target:'luz 0.45'},
  camera:{image:p001,nominal:'1/50',randomized:'16/50',target:'desplazada 2 cm'},
  mass:{image:p000,nominal:'21/50',randomized:'33/50',target:'masa 0.20 kg'},
  friction:{image:p000,nominal:'10/50',randomized:'2/50',target:'fricción 0.45'},
  latency:{image:p000,nominal:'35/50',randomized:'31/50',target:'2 pasos de retardo'},
};

/** Renders de MuJoCo y mediciones visuales en dos condiciones realmente evaluadas. */
export default function DomainGallery({ locale = 'es' }: { locale?: 'es' | 'en' }) {
 const english = locale === 'en';
  const [color,setColor]=useState(false),[light,setLight]=useState(false),[camera,setCamera]=useState(false);
  const [axis,setAxis]=useState<Axis>('combinado');
  const i=4*Number(color)+2*Number(light)+Number(camera);
  const nominal=i===0, shifted=i===7;
  const single=axis==='combinado'?null:measured[axis];
  const targetEn: Record<Exclude<Axis, 'combinado'>, string> = {"texture":"checkerboard table","color":"new colours","light":"light 0.45","camera":"shifted 2 cm","mass":"mass 0.20 kg","friction":"friction 0.45","latency":"2 steps delay"};
  return <Widget hint={english ? "Combine appearance or choose a measured axis. Mass, friction and delay do not alter a static image." : "Combina apariencia o elige un eje medido. Masa, fricción y retardo no alteran una imagen estática."}
    onReset={() => {setColor(false);setLight(false);setCamera(false);setAxis('combinado');}}
    controls={<><Select label={english ? "Variation" : "Variación"} value={axis} onChange={setAxis} options={[
      {value:'combinado',label:(english ? "Combined appearance" : "Apariencia combinada")},{value:'texture',label:(english ? "Texture" : "Textura")},
      {value:'color',label:'Color'},{value:'light',label:(english ? "Lighting" : "Iluminación")},{value:'camera',label:(english ? "Camera" : "Cámara")},
      {value:'mass',label:(english ? "Mass" : "Masa")},{value:'friction',label:(english ? "Friction" : "Fricción")},{value:'latency',label:(english ? "Latency" : "Latencia")},
    ]} />{axis==='combinado'&&<><Toggle label={english ? "Block and table colour" : "Color del bloque y mesa"} checked={color} onChange={setColor} />
      <Toggle label={english ? "Lower lighting" : "Menos iluminación"} checked={light} onChange={setLight} />
      <Toggle label={english ? "Shifted camera" : "Cámara desplazada"} checked={camera} onChange={setCamera} /></>}</>}
    readouts={<>{single&&<Readout label={english ? "Target" : "Objetivo"} value={english && axis !== 'combinado' ? targetEn[axis] : single.target} />}
      <Readout label={english ? "Nominal-trained" : "Entrenada nominal"} value={single?single.nominal:nominal?'25/50':shifted?'16/50':(english ? "Not measured" : "No medido")} />
      <Readout label={english ? "Randomized-trained" : "Entrenada aleatoria"} value={single?single.randomized:nominal?'11/50':shifted?'16/50':(english ? "Not measured" : "No medido")} />
      <Readout label={english ? "Episodes" : "Episodios"} value="50" /></>}>
    <div style={{display:'flex',justifyContent:'center',padding:'1rem',minWidth:0}}>
      <img src={single?single.image:scenes[i]} alt={english ? "Overhead view of the blue pusher and block, rendered in MuJoCo" : "Vista superior del empujador azul y el bloque, renderizada en MuJoCo"} style={{width:'min(100%, 320px)',aspectRatio:'1',objectFit:'contain',borderRadius:'var(--r-sm)'}} />
    </div>
  </Widget>;
}
