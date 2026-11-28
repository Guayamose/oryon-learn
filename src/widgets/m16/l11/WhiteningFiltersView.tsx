import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Select, Slider, Widget, num, pct, r2 } from '@/widgets/kit';
import data from './whitening-cifar.json';

type Method = 'pca' | 'zca';
type Epsilon = '0.00001' | '0.0001' | '0.001' | '0.01' | '0.1';

/** El orden es canal, fila y columna. U contiene autovectores como columnas. */
function filterWeights(method: Method, coordinate: number, components: number, eps: number): number[] {
  const { eigenvalues: values, eigenvectors: u } = data;
  if (method === 'pca') return values.map((_, pixel) => u[pixel][coordinate] / Math.sqrt(values[coordinate] + eps));
  return values.map((_, pixel) => {
    let result = 0;
    for (let j = 0; j < components; j++) result += u[coordinate][j] * u[pixel][j] / Math.sqrt(values[j] + eps);
    return result;
  });
}

function applyFilter(weights: number[]): number[] {
  const output: number[] = [];
  for (let y = 0; y < 31; y++) for (let x = 0; x < 31; x++) {
    let value = 0;
    for (let channel = 0; channel < 3; channel++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const index = channel * 4 + dy * 2 + dx;
      value += weights[index] * (data.sample_rgb[y + dy][x + dx][channel] / 255 - data.mean[index]);
    }
    output.push(value);
  }
  return output;
}

export default function WhiteningFiltersView({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [method, setMethod] = useState<Method>('pca');
  const [components, setComponents] = useState(12);
  const [epsilon, setEpsilon] = useState<Epsilon>('0.001');
  const [index, setIndex] = useState(0);
  const eps = Number(epsilon), coordinate = method === 'pca' ? Math.min(index, components - 1) : index;
  const weights = useMemo(() => filterWeights(method, coordinate, components, eps), [method, coordinate, components, eps]);
  const output = useMemo(() => applyFilter(weights), [weights]);
  const maxOutput = Math.max(...output.map(Math.abs), 1e-12);
  const maxWeight = Math.max(...weights.map(Math.abs), 1e-12);
  const fractions = data.eigenvalues.slice(0, components).map(value => value / (value + eps));
  const inputCondition = data.eigenvalues[0] / data.eigenvalues[components - 1];
  const outputCondition = fractions[0] / fractions[components - 1];
  const coordinateName = method === 'pca' ? (locale === 'en' ? `component ${coordinate + 1}` : `componente ${coordinate + 1}`) : (locale === 'en' ? `${['red','green','blue'][Math.floor(coordinate / 4)]}, row ${Math.floor(coordinate % 4 / 2) + 1}, column ${coordinate % 2 + 1}` : `${['rojo','verde','azul'][Math.floor(coordinate / 4)]}, fila ${Math.floor(coordinate % 4 / 2) + 1}, columna ${coordinate % 2 + 1}`);
  const reset = () => {setMethod('pca');setComponents(12);setEpsilon('0.001');setIndex(0);};

  return <Widget locale={locale} layout="bottom" hint={tr("Compara las bases y comprueba qué hacen la regularización y el truncamiento.", "Compare bases and see what regularization and truncation do.")} onReset={reset}
    controls={<>
      <Segmented<Method> label={tr("Transformación", "Transformation")} value={method} onChange={setMethod} options={[{value:'pca',label:'PCA'},{value:'zca',label:'ZCA'}]}/>
      <Slider label={tr("Autovectores conservados", "Retained eigenvectors")} min={1} max={12} step={1} value={components} onChange={setComponents}/>
      <Select<Epsilon> label={tr("Regularización ε", "Regularization ε")} value={epsilon} onChange={setEpsilon} options={[
        {value:'0.00001',label:'0,00001'},{value:'0.0001',label:'0,0001'},{value:'0.001',label:'0,001'},
        {value:'0.01',label:'0,01'},{value:'0.1',label:'0,1'}]}/>
      {method === 'pca' && components === 1 ? <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Solo hay una componente PCA disponible.", "Only one PCA component is available.")}</p> : <Slider label={method === 'pca' ? tr("Índice de componente, desde cero", "Component index, zero-based") : tr("Índice de coordenada RGB, desde cero", "RGB coordinate index, zero-based")} min={0} max={method === 'pca' ? components - 1 : 11} step={1} value={coordinate} onChange={setIndex} format={v => String(v)}/>}
    </>}
    readouts={<>
      <Readout label={tr("Coordenada mostrada", "Displayed coordinate")} value={coordinateName} emphasis/>
      <Readout label={tr("Condición antes, subespacio conservado", "Condition before, retained subspace")} value={num(inputCondition,1)}/>
      <Readout label={tr("Condición después, subespacio conservado", "Condition after, retained subspace")} value={num(outputCondition,2)}/>
      <Readout label={tr("Dimensiones descartadas", "Discarded dimensions")} value={String(12-components)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Una covarianza centrada de ", "A centered covariance of ")}{num(data.num_patches,0)} {tr(" parches RGB de 2×2, extraídos de ", " 2×2 RGB patches, extracted from ")}{data.indices.length} {tr(" imágenes reales de entrenamiento de CIFAR-10. PCA expresa la salida en la base de autovectores; ZCA vuelve a las coordenadas RGB originales. El control selecciona una coordenada de la transformación, no una clase.", " real CIFAR-10 training images. PCA expresses the output in the eigenvector basis; ZCA returns to the original RGB coordinates. The control selects a transformation coordinate, not a class.")}</p>
    <div style={{fontSize:'var(--text-sm)',fontWeight:600}}>{tr("Espectro de la covarianza de entrada", "Input covariance spectrum")}</div>
    <svg viewBox="0 0 480 150" role="img" aria-label={(locale === 'en' ? `Ordered patch eigenvalues; ${components} retained components` : `Autovalores ordenados de los parches; ${components} componentes conservadas`)} style={{display:'block',width:'100%',height:'auto',maxHeight:230}}>
      {data.eigenvalues.map((value,j) => {
        const x=20+j*38, height=105*Math.sqrt(value/data.eigenvalues[0]);
        return <g key={j}><title>{(locale === 'en' ? `Component ${j+1}: ${value}` : `Componente ${j+1}: ${value}`)}</title><rect x={x} y={r2(120-height)} width="26" height={r2(height)} fill={j<components?'var(--viz-1)':'var(--line)'} opacity={j<components?0.85:1}/><text x={x+13} y="140" textAnchor="middle" fontSize="14" fill="var(--ink-2)">{j+1}</text></g>;
      })}
      <line x1="16" x2="470" y1="120" y2="120" stroke="var(--line)"/>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("La altura representa la raíz cuadrada del autovalor, para hacer visibles las direcciones pequeñas. Las barras grises se descartan. La condición se calcula solo en el subespacio retenido; si se descartan direcciones, la transformación completa pierde rango.", "Height represents the square root of the eigenvalue to make small directions visible. Gray bars are discarded. Condition is calculated only in the retained subspace; discarding directions makes the full transformation lose rank.")}</p>
    <div style={{fontSize:'var(--text-sm)',fontWeight:600}}>{tr("Filtro seleccionado en cada canal RGB", "Selected filter in each RGB channel")}</div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:10,maxWidth:420}}>
      {[tr("Rojo", "Red"),tr("Verde", "Green"),tr("Azul", "Blue")].map((name,channel)=><div key={name} style={{minWidth:0}}><div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{name}</div><svg viewBox="0 0 80 80" role="img" aria-label={(locale === 'en' ? `Coefficients for channel ${name} for ${coordinateName}` : `Coeficientes del canal ${name} para ${coordinateName}`)} style={{display:'block',width:'100%',height:'auto'}}>
        {[0,1,2,3].map(i=>{const w=weights[channel*4+i];return <g key={i}><rect x={(i%2)*40} y={Math.floor(i/2)*40} width="39" height="39" fill={w>=0?'var(--viz-2)':'var(--viz-1)'} opacity={r2(0.15+0.85*Math.abs(w)/maxWeight)}/><title>{(locale === 'en' ? `Weight ${num(w,5)}` : `Peso ${num(w,5)}`)}</title></g>;})}
      </svg></div>)}
    </div>
    <Legend items={[{label:tr("Peso negativo", "Negative weight"),color:'var(--viz-1)'},{label:tr("Peso positivo", "Positive weight"),color:'var(--viz-2)'}]}/>
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:12,maxWidth:600,marginTop:12}}>
      <div style={{minWidth:0}}><div style={{fontSize:'var(--text-sm)',fontWeight:600}}>{tr("Imagen de entrada", "Input image")}</div><img src={`data:image/png;base64,${data.sample_png_base64}`} alt={(locale === 'en' ? `CIFAR-10 training image, row ${data.sample_index}` : `Imagen CIFAR-10 de entrenamiento, fila ${data.sample_index}`)} style={{display:'block',width:'100%',height:'auto',imageRendering:'pixelated',border:'1px solid var(--line)'}}/></div>
      <div style={{minWidth:0}}><div style={{fontSize:'var(--text-sm)',fontWeight:600}}>{tr("Salida de la coordenada", "Coordinate output")}</div><svg viewBox="0 0 31 31" role="img" aria-label={(locale === 'en' ? `Spatial output map for ${coordinateName}` : `Mapa espacial de salida para ${coordinateName}`)} style={{display:'block',width:'100%',height:'auto',border:'1px solid var(--line)'}}>
        {output.map((v,i)=><rect key={i} x={i%31} y={Math.floor(i/31)} width="1.02" height="1.02" fill={v>=0?'var(--viz-2)':'var(--viz-1)'} opacity={r2(0.15+0.85*Math.abs(v)/maxOutput)}/>)}
      </svg></div>
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Se resta la media de cada coordenada del parche antes de aplicar el filtro. El mapa de 31×31 usa una escala de color propia: su máximo absoluto es ", "Each patch coordinate mean is subtracted before applying the filter. The 31×31 map uses its own color scale: its absolute maximum is ")}{num(maxOutput,3)}{tr(". Los coeficientes del filtro se colorean con otra escala propia. El signo de un autovector es arbitrario; aquí se conservan los signos guardados en los datos.", ". Filter coefficients use another separate color scale. The sign of an eigenvector is arbitrary; here the signs stored in the data are retained.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Con autovalor λ, la varianza de cada dirección conservada es λ/(λ+ε), no necesariamente uno; su media entre las ", "For eigenvalue λ, the variance of each retained direction is λ/(λ+ε), not necessarily one; its mean across the ")}{components} {tr(" direcciones es ", " directions is ")}{pct(fractions.reduce((a,b)=>a+b,0)/components,1)}{tr(". Para PCA se devuelven solo las coordenadas retenidas. Para ZCA se proyecta de nuevo a 12 coordenadas; con truncamiento quedan correlacionadas y la covarianza tiene rango como máximo ", ". PCA returns only retained coordinates. ZCA projects back to 12 coordinates; with truncation they remain correlated and the covariance rank is at most ")}{components}.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Fuente: ", "Source: ")}<a href="https://huggingface.co/datasets/uoft-cs/cifar10" target="_blank" rel="noreferrer">CIFAR-10</a>{tr(", partición de entrenamiento, revisión ", ", training split, revision ")}{data.revision}{tr(". Es un cálculo con 16 imágenes, no el espectro del conjunto completo ni una medición de precisión de un clasificador. La implementación de airbench usa sus propias estadísticas y filtros PCA, no esta estimación pequeña.", ". This is a calculation with 16 images, not the full dataset spectrum or a classifier accuracy measurement. The airbench implementation uses its own statistics and PCA filters, not this small estimate.")}</p>
  </Widget>;
}
