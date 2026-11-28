import { useState } from 'react';
import { Readout, Slider, Toggle, Widget, pct } from '@/widgets/kit';
import gallery from '@/widgets/m16/l10/gallery-data.json';

type Mode = 'original' | 'geometria' | 'color' | 'borrado' | 'geometria_color' | 'geometria_borrado' | 'color_borrado' | 'combinacion';
const names = ['avión','automóvil','pájaro','gato','ciervo','perro','rana','caballo','barco','camión'];
const namesEn = ['airplane','automobile','bird','cat','deer','dog','frog','horse','ship','truck'];

export default function AugmentationGallery({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const localizedNames = locale === 'en' ? namesEn : names;
  const globalsEn: Record<string, string> = {};
  const [geometry,setGeometry]=useState(false), [color,setColor]=useState(false), [erase,setErase]=useState(false);
  const [level,setLevel]=useState(0), [chosen,setChosen]=useState(0);
  const mode:Mode=geometry?(color?(erase?'combinacion':'geometria_color'):(erase?'geometria_borrado':'geometria')):(color?(erase?'color_borrado':'color'):(erase?'borrado':'original'));
  const images=gallery.transformations[mode][level].images;
  const selected=images[chosen], confidence=selected.probabilities[selected.prediction];
  const details=[geometry?(locale === 'en' ? `shift of ${level} pixels along each axis with reflection padding${level>=2?' and horizontal flip':''}` : `desplazamiento de ${level} píxeles en cada eje con padding reflejado${level>=2?' y volteo horizontal':''}`):'',color?(locale === 'en' ? `brightness multiplied by ${1+0.2*level}, clipped to the valid range` : `brillo multiplicado por ${1+0.2*level}, recortado al intervalo válido`):'',erase?(locale === 'en' ? `black square with side length ${4*level} pixels` : `cuadrado negro de lado ${4*level} píxeles`):''].filter(Boolean);
  const description=details.length?(locale === 'en' ? `In order: ${details.join('; ')}.` : `En orden: ${details.join('; ')}.`):tr("Sin transformación; el nivel no cambia la imagen.", "No transformation; the level does not change the image.");
  return <Widget locale={locale} layout="bottom" hint={tr("Combina transformaciones y selecciona una imagen para comparar etiqueta y confianza.", "Combine transformations and select an image to compare its label and confidence.")} onReset={()=>{setGeometry(false);setColor(false);setErase(false);setLevel(0);setChosen(0);}}
    controls={<><Toggle label={tr("Geometría", "Geometry")} checked={geometry} onChange={setGeometry}/><Toggle label={tr("Brillo", "Brightness")} checked={color} onChange={setColor}/><Toggle label={tr("Borrado", "Erasing")} checked={erase} onChange={setErase}/><Slider label={tr("Nivel discreto", "Discrete level")} min={0} max={3} step={1} value={level} onChange={setLevel}/></>}
    readouts={<><Readout label={tr("Etiqueta original", "Original label")} value={localizedNames[selected.label]} emphasis/><Readout label={tr("Predicción del modelo", "Model prediction")} value={localizedNames[selected.prediction]}/><Readout label={tr("Confianza máxima", "Maximum confidence")} value={pct(confidence,1)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{description} {tr(" Las mismas 16 imágenes permiten comparar niveles. El clasificador es una ResNet-18 entrenada solo 100 pasos en la prueba corta y seleccionada por validación: sus predicciones pueden ser débiles.", " The same 16 images allow comparison across levels. The classifier is a ResNet-18 trained for only 100 steps in the short run and selected by validation: its predictions can be weak.")}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:8}}>
      {images.map((item,i)=><button key={item.source_index} type="button" aria-pressed={i===chosen} onClick={()=>setChosen(i)} style={{padding:6,minWidth:0,textAlign:'left',border:`2px solid ${i===chosen?'var(--viz-1)':'var(--line)'}`,borderRadius:6,background:'var(--surface)',color:'var(--ink)',cursor:'pointer'}}>
        <img src={`data:image/png;base64,${item.png_base64}`} alt={(locale === 'en' ? `Image ${i+1}, label ${localizedNames[item.label]}` : `Imagen ${i+1}, etiqueta ${localizedNames[item.label]}`)} style={{display:'block',width:'100%',height:'auto',aspectRatio:'1',objectFit:'contain',imageRendering:'pixelated'}}/>
        <span style={{display:'block',fontSize:'var(--text-xs)',marginTop:4}}>{tr("Etiqueta: ", "Label: ")}{localizedNames[item.label]}<br/>{tr("Predice: ", "Predicts: ")}{localizedNames[item.prediction]}<br/>{tr("Confianza: ", "Confidence: ")}{pct(item.probabilities[item.prediction],1)}</span>
      </button>)}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Datos: CIFAR-10 de entrenamiento, revisión ", "Data: CIFAR-10 training set, revision ")}{gallery.revision}{tr("; semilla ", "; seed ")}{gallery.seed}{tr(", paso ", ", step ")}{gallery.best_step}{tr(", seleccionado por mínima pérdida de validación. Cada confianza procede de ejecutar el modelo sobre los mismos píxeles cuantizados que muestra la imagen, no de interpolar predicciones entre niveles. Una predicción segura no garantiza que la etiqueta siga siendo válida.", ", selected by minimum validation loss. Each confidence comes from running the model on the same quantized pixels shown in the image, not from interpolating predictions across levels. A confident prediction does not guarantee that the label remains valid.")}</p>
  </Widget>;
}
