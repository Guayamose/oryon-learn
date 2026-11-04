import { useState } from 'react';
import { Readout, Slider, Toggle, Widget, pct } from '@/widgets/kit';
import gallery from '@/widgets/m16/l10/gallery-data.json';

type Mode = 'original' | 'geometria' | 'color' | 'borrado' | 'geometria_color' | 'geometria_borrado' | 'color_borrado' | 'combinacion';
const names = ['avión','automóvil','pájaro','gato','ciervo','perro','rana','caballo','barco','camión'];

export default function AugmentationGallery() {
  const [geometry,setGeometry]=useState(false), [color,setColor]=useState(false), [erase,setErase]=useState(false);
  const [level,setLevel]=useState(0), [chosen,setChosen]=useState(0);
  const mode:Mode=geometry?(color?(erase?'combinacion':'geometria_color'):(erase?'geometria_borrado':'geometria')):(color?(erase?'color_borrado':'color'):(erase?'borrado':'original'));
  const images=gallery.transformations[mode][level].images;
  const selected=images[chosen], confidence=selected.probabilities[selected.prediction];
  const details=[geometry?`desplazamiento de ${level} píxeles en cada eje con padding reflejado${level>=2?' y volteo horizontal':''}`:'',color?`brillo multiplicado por ${1+0.2*level}, recortado al intervalo válido`:'',erase?`cuadrado negro de lado ${4*level} píxeles`:''].filter(Boolean);
  const description=details.length?`En orden: ${details.join('; ')}.`:'Sin transformación; el nivel no cambia la imagen.';
  return <Widget layout="bottom" hint="Combina transformaciones y selecciona una imagen para comparar etiqueta y confianza." onReset={()=>{setGeometry(false);setColor(false);setErase(false);setLevel(0);setChosen(0);}}
    controls={<><Toggle label="Geometría" checked={geometry} onChange={setGeometry}/><Toggle label="Brillo" checked={color} onChange={setColor}/><Toggle label="Borrado" checked={erase} onChange={setErase}/><Slider label="Nivel discreto" min={0} max={3} step={1} value={level} onChange={setLevel}/></>}
    readouts={<><Readout label="Etiqueta original" value={names[selected.label]} emphasis/><Readout label="Predicción del modelo" value={names[selected.prediction]}/><Readout label="Confianza máxima" value={pct(confidence,1)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{description} Las mismas 16 imágenes permiten comparar niveles. El clasificador es una ResNet-18 entrenada solo 100 pasos en la prueba corta y seleccionada por validación: sus predicciones pueden ser débiles.</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:8}}>
      {images.map((item,i)=><button key={item.source_index} type="button" aria-pressed={i===chosen} onClick={()=>setChosen(i)} style={{padding:6,minWidth:0,textAlign:'left',border:`2px solid ${i===chosen?'var(--viz-1)':'var(--line)'}`,borderRadius:6,background:'var(--surface)',color:'var(--ink)',cursor:'pointer'}}>
        <img src={`data:image/png;base64,${item.png_base64}`} alt={`Imagen ${i+1}, etiqueta ${names[item.label]}`} style={{display:'block',width:'100%',height:'auto',aspectRatio:'1',objectFit:'contain',imageRendering:'pixelated'}}/>
        <span style={{display:'block',fontSize:'var(--text-xs)',marginTop:4}}>Etiqueta: {names[item.label]}<br/>Predice: {names[item.prediction]}<br/>Confianza: {pct(item.probabilities[item.prediction],1)}</span>
      </button>)}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Datos: CIFAR-10 de entrenamiento, revisión {gallery.revision}; semilla {gallery.seed}, paso {gallery.best_step}, seleccionado por mínima pérdida de validación. Cada confianza procede de ejecutar el modelo sobre los mismos píxeles cuantizados que muestra la imagen, no de interpolar predicciones entre niveles. Una predicción segura no garantiza que la etiqueta siga siendo válida.</p>
  </Widget>;
}
