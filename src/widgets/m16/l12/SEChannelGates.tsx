import { useState } from 'react';
import { Legend, Readout, Select, Slider, Widget, num, r2 } from '@/widgets/kit';
import data from './se-cifar100.json';

const plot = { left: 48, right: 550, top: 20, bottom: 160 };
const y = (value: number) => plot.bottom - value * (plot.bottom - plot.top);
const avg = (values: number[]) => values.reduce((sum, x) => sum + x, 0) / values.length;

/** Excitaciones guardadas de imágenes reales, sin interpolar ni entrenar en el navegador. */
export default function SEChannelGates({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const imageNamesEn: Record<string, string> = { manzana:'apple', mariposa:'butterfly', taza:'cup', leopardo:'leopard', palmera:'palm tree', rosa:'rose', mesa:'table', mujer:'woman' };
  const displayImage = (name: string) => locale === 'en' ? (imageNamesEn[name] ?? name) : name;
  const displayBlock = (name: string) => locale === 'en' ? name.replace('Temprano:', 'Early:').replace('Profundo:', 'Deep:') : name;
  const globalsEn: Record<string, string> = {};
  const [blockIndex, setBlockIndex] = useState('0');
  const [imageA, setImageA] = useState('0'), [imageB, setImageB] = useState('1');
  const [channel, setChannel] = useState(0);
  const block = data.blocks[Number(blockIndex)];
  const a = data.images[Number(imageA)], b = data.images[Number(imageB)];
  const gatesA = a.gates[Number(blockIndex)], gatesB = b.gates[Number(blockIndex)];
  const delta = avg(gatesA.map((value, i) => Math.abs(value - gatesB[i])));
  const binWidth = Math.ceil(gatesA.length / 48);
  const binCount = Math.ceil(gatesA.length / binWidth);
  const bins = Array.from({length: binCount}, (_, i) => ({
    a: avg(gatesA.slice(i * binWidth, (i + 1) * binWidth)),
    b: avg(gatesB.slice(i * binWidth, (i + 1) * binWidth)),
  }));
  const x = (i: number) => plot.left + (i + 0.5) / binCount * (plot.right - plot.left);
  const path = (key: 'a' | 'b') => bins.map((bin, i) => `${i === 0 ? 'M' : 'L'}${r2(x(i))} ${r2(y(bin[key]))}`).join(' ');
  const selectedBin = Math.floor(channel / binWidth);
  const selectedStart = selectedBin * binWidth, selectedEnd = Math.min(gatesA.length, selectedStart + binWidth) - 1;
  const detailA = gatesA.slice(selectedStart, selectedEnd + 1), detailB = gatesB.slice(selectedStart, selectedEnd + 1);
  const detailX = (i: number) => plot.left + (i + 0.5) / detailA.length * (plot.right - plot.left);
  const detailPath = (values: number[]) => values.map((value, i) => `${i === 0 ? 'M' : 'L'}${r2(detailX(i))} ${r2(y(value))}`).join(' ');
  const reset = () => {setBlockIndex('0');setImageA('0');setImageB('1');setChannel(0);};
  const imageOptions = data.images.map((item, i) => ({ value: String(i), label: (locale === 'en' ? `${i + 1}. ${displayImage(item.label)} (index ${item.source_index})` : `${i + 1}. ${displayImage(item.label)} (índice ${item.source_index})`) }));

  return <Widget locale={locale} layout="bottom" hint={tr("Compara imágenes y bloques; elige un canal para ver su compuerta exacta.", "Compare images and blocks; choose a channel to see its exact gate.")} onReset={reset}
    controls={<><Select label={tr("Bloque SE", "SE block")} value={blockIndex} onChange={value => {setBlockIndex(value);setChannel(0);}} options={data.blocks.map((item, i) => ({value:String(i), label:(locale === 'en' ? `${displayBlock(item.label).split(':')[0]} (${item.channels} channels)` : `${displayBlock(item.label).split(':')[0]} (${item.channels} canales)`)}))}/>
      <Select label={tr("Imagen A", "Image A")} value={imageA} onChange={setImageA} options={imageOptions}/>
      <Select label={tr("Imagen B", "Image B")} value={imageB} onChange={setImageB} options={imageOptions}/>
      <Slider label={tr("Canal, desde cero", "Channel, zero-based")} value={channel} min={0} max={gatesA.length - 1} step={1} onChange={setChannel}/></>}
    readouts={<><Readout label={tr("Compuerta de A", "Gate for A")} value={num(gatesA[channel], 4)} emphasis/><Readout label={tr("Compuerta de B", "Gate for B")} value={num(gatesB[channel], 4)}/>
      <Readout label={tr("Diferencia absoluta media entre imágenes", "Mean absolute difference between images")} value={num(delta, 4)}/><Readout label={tr("Canales del bloque", "Block channels")} value={String(gatesA.length)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Las compuertas son salidas sigmoides reales de EfficientNet-B0 preentrenada, antes de multiplicar cada canal. Compara dos entradas en el mismo bloque: un valor próximo a cero atenúa más ese canal y uno próximo a uno lo conserva más.", "The gates are real sigmoid outputs from pretrained EfficientNet-B0, before multiplying each channel. Compare two inputs in the same block: a value close to zero attenuates that channel more, while one close to one preserves it more.")}</p>
    <div style={{display:'flex',gap:18,flexWrap:'wrap',marginBottom:12}}>{[{image:a,label:'A'},{image:b,label:'B'}].map(({image, label}) => {
      return <div key={label} style={{width:104}}><img src={`data:image/png;base64,${image.png_base64}`} alt={(locale === 'en' ? `Image ${label}: ${displayImage(image.label)}` : `Imagen ${label}: ${displayImage(image.label)}`)} style={{display:'block',width:96,height:96,objectFit:'contain',imageRendering:'pixelated',border:'1px solid var(--line)'}}/><span style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{label}: {displayImage(image.label)}</span></div>;
    })}</div>
    <svg viewBox="0 0 580 195" role="img" aria-label={(locale === 'en' ? `Mean gates grouped by channel in ${displayBlock(block.label)}, images A and B` : `Promedio de compuertas agrupadas por canal en ${displayBlock(block.label)}, imágenes A y B`)} style={{display:'block',width:'100%',height:'auto',maxHeight:240}}>
      {[0,0.5,1].map(value=><g key={value}><line x1={plot.left} x2={plot.right} y1={y(value)} y2={y(value)} stroke="var(--line)"/><text x="39" y={y(value)+6} textAnchor="end" fontSize="19" fill="var(--ink-2)">{num(value,1)}</text></g>)}
      <rect x={r2(plot.left+selectedBin*(plot.right-plot.left)/binCount)} y={plot.top} width={r2((plot.right-plot.left)/binCount)} height={plot.bottom-plot.top} fill="var(--viz-3)" opacity="0.16"/>
      <path d={path('a')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><path d={path('b')} fill="none" stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="7 4"/>
      <circle cx={r2(x(selectedBin))} cy={r2(y(bins[selectedBin].a))} r="3.5" fill="var(--viz-1)"/><circle cx={r2(x(selectedBin))} cy={r2(y(bins[selectedBin].b))} r="3.5" fill="var(--viz-2)"/>
      <text x="48" y="186" fontSize="19" fill="var(--ink-2)">{tr("Canales 0 a ", "Channels 0 to ")}{gatesA.length - 1}{tr(", en orden", ", in order")}</text>
    </svg>
    <Legend items={[{label:tr("Imagen A", "Image A"),color:'var(--viz-1)'},{label:tr("Imagen B", "Image B"),color:'var(--viz-2)'}]}/>
    {binWidth > 1 && <><strong style={{fontSize:'var(--text-sm)'}}>{tr("Detalle sin agrupar: canales ", "Ungrouped detail: channels ")}{selectedStart}{tr(' a ', ' to ')}{selectedEnd}</strong>
      <svg viewBox="0 0 580 195" role="img" aria-label={(locale === 'en' ? `Detail of individual gates for channels ${selectedStart} to ${selectedEnd}` : `Detalle de las compuertas individuales de los canales ${selectedStart} a ${selectedEnd}`)} style={{display:'block',width:'100%',height:'auto',maxHeight:240}}>
        {[0,0.5,1].map(value=><g key={value}><line x1={plot.left} x2={plot.right} y1={y(value)} y2={y(value)} stroke="var(--line)"/><text x="39" y={y(value)+6} textAnchor="end" fontSize="19" fill="var(--ink-2)">{num(value,1)}</text></g>)}
        <line x1={r2(detailX(channel-selectedStart))} x2={r2(detailX(channel-selectedStart))} y1={plot.top} y2={plot.bottom} stroke="var(--viz-3)" strokeWidth="4" opacity="0.45"/>
        <path d={detailPath(detailA)} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><path d={detailPath(detailB)} fill="none" stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="7 4"/>
        <circle cx={r2(detailX(channel-selectedStart))} cy={r2(y(gatesA[channel]))} r="4" fill="var(--viz-1)"/><circle cx={r2(detailX(channel-selectedStart))} cy={r2(y(gatesB[channel]))} r="4" fill="var(--viz-2)"/>
        <text x="48" y="186" fontSize="19" fill="var(--ink-2)">{tr("Canales ", "Channels ")}{selectedStart}{tr(' a ', ' to ')}{selectedEnd}{tr(", en orden", ", in order")}</text>
      </svg></>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Para que quepa el bloque completo, cada punto representa ", "To fit the entire block, each point represents ")}{binWidth === 1 ? tr("un canal", "one channel") : (locale === 'en' ? `the mean of up to ${binWidth} consecutive channels` : `la media de hasta ${binWidth} canales consecutivos`)}{tr("; la banda señala ", "; the band marks ")}{selectedStart === selectedEnd ? (locale === 'en' ? `channel ${selectedStart}` : `el canal ${selectedStart}`) : (locale === 'en' ? `channels ${selectedStart} to ${selectedEnd}` : `los canales ${selectedStart} a ${selectedEnd}`)}{tr(". El control y las lecturas muestran el canal individual, no la media del grupo. La diferencia absoluta media es la media de |A − B| sobre todos los canales del bloque; si eliges la misma imagen dos veces, vale cero.", ". The control and readouts show the individual channel, not the group mean. The mean absolute difference is the mean of |A − B| across all channels in the block; selecting the same image twice gives zero.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Bloque seleccionado: ", "Selected block: ")}<code>{block.name}</code>{tr(". Datos: EfficientNet-B0 con ", ". Data: EfficientNet-B0 with ")}<a href={data.weights_url} target="_blank" rel="noreferrer">{tr("pesos ", "weights ")}{data.weights}</a>{tr(", imágenes de ", ", images from ")}<a href={`https://huggingface.co/datasets/uoft-cs/cifar100/tree/${data.source_revision}`} target="_blank" rel="noreferrer">{tr("CIFAR-100 test, revisión ", "CIFAR-100 test, revision ")}{data.source_revision.slice(0,8)}</a>{tr(". Se muestra la miniatura original; el modelo recibe el preprocesado oficial de los pesos. El modelo se entrenó en ImageNet y estas imágenes tienen otra distribución. Son unos pocos ejemplos exploratorios: no permiten concluir que una capa sea específica de una clase ni comparar sus canales con los de otro bloque como si tuvieran la misma identidad.", ". The original thumbnail is shown; the model receives the official preprocessing for the weights. The model was trained on ImageNet and these images have a different distribution. These are a few exploratory examples: they do not establish that a layer is specific to a class or allow its channels to be compared with those of another block as if they had the same identity.")}</p>
  </Widget>;
}
