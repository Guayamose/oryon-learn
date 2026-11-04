import { useState } from 'react';
import { Legend, Readout, Select, Slider, Widget, num, r2 } from '@/widgets/kit';
import data from './se-cifar100.json';

const plot = { left: 48, right: 550, top: 20, bottom: 160 };
const y = (value: number) => plot.bottom - value * (plot.bottom - plot.top);
const avg = (values: number[]) => values.reduce((sum, x) => sum + x, 0) / values.length;

/** Excitaciones guardadas de imágenes reales, sin interpolar ni entrenar en el navegador. */
export default function SEChannelGates() {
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
  const imageOptions = data.images.map((item, i) => ({ value: String(i), label: `${i + 1}. ${item.label} (índice ${item.source_index})` }));

  return <Widget layout="bottom" hint="Compara imágenes y bloques; elige un canal para ver su compuerta exacta." onReset={reset}
    controls={<><Select label="Bloque SE" value={blockIndex} onChange={value => {setBlockIndex(value);setChannel(0);}} options={data.blocks.map((item, i) => ({value:String(i), label:`${item.label.split(':')[0]} (${item.channels} canales)`}))}/>
      <Select label="Imagen A" value={imageA} onChange={setImageA} options={imageOptions}/>
      <Select label="Imagen B" value={imageB} onChange={setImageB} options={imageOptions}/>
      <Slider label="Canal, desde cero" value={channel} min={0} max={gatesA.length - 1} step={1} onChange={setChannel}/></>}
    readouts={<><Readout label="Compuerta de A" value={num(gatesA[channel], 4)} emphasis/><Readout label="Compuerta de B" value={num(gatesB[channel], 4)}/>
      <Readout label="Diferencia absoluta media entre imágenes" value={num(delta, 4)}/><Readout label="Canales del bloque" value={String(gatesA.length)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Las compuertas son salidas sigmoides reales de EfficientNet-B0 preentrenada, antes de multiplicar cada canal. Compara dos entradas en el mismo bloque: un valor próximo a cero atenúa más ese canal y uno próximo a uno lo conserva más.</p>
    <div style={{display:'flex',gap:18,flexWrap:'wrap',marginBottom:12}}>{[{image:a,label:'A'},{image:b,label:'B'}].map(({image, label}) => {
      return <div key={label} style={{width:104}}><img src={`data:image/png;base64,${image.png_base64}`} alt={`Imagen ${label}: ${image.label}`} style={{display:'block',width:96,height:96,objectFit:'contain',imageRendering:'pixelated',border:'1px solid var(--line)'}}/><span style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{label}: {image.label}</span></div>;
    })}</div>
    <svg viewBox="0 0 580 195" role="img" aria-label={`Promedio de compuertas agrupadas por canal en ${block.label}, imágenes A y B`} style={{display:'block',width:'100%',height:'auto',maxHeight:240}}>
      {[0,0.5,1].map(value=><g key={value}><line x1={plot.left} x2={plot.right} y1={y(value)} y2={y(value)} stroke="var(--line)"/><text x="39" y={y(value)+6} textAnchor="end" fontSize="19" fill="var(--ink-2)">{num(value,1)}</text></g>)}
      <rect x={r2(plot.left+selectedBin*(plot.right-plot.left)/binCount)} y={plot.top} width={r2((plot.right-plot.left)/binCount)} height={plot.bottom-plot.top} fill="var(--viz-3)" opacity="0.16"/>
      <path d={path('a')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><path d={path('b')} fill="none" stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="7 4"/>
      <circle cx={r2(x(selectedBin))} cy={r2(y(bins[selectedBin].a))} r="3.5" fill="var(--viz-1)"/><circle cx={r2(x(selectedBin))} cy={r2(y(bins[selectedBin].b))} r="3.5" fill="var(--viz-2)"/>
      <text x="48" y="186" fontSize="19" fill="var(--ink-2)">Canales 0 a {gatesA.length - 1}, en orden</text>
    </svg>
    <Legend items={[{label:'Imagen A',color:'var(--viz-1)'},{label:'Imagen B',color:'var(--viz-2)'}]}/>
    {binWidth > 1 && <><strong style={{fontSize:'var(--text-sm)'}}>Detalle sin agrupar: canales {selectedStart} a {selectedEnd}</strong>
      <svg viewBox="0 0 580 195" role="img" aria-label={`Detalle de las compuertas individuales de los canales ${selectedStart} a ${selectedEnd}`} style={{display:'block',width:'100%',height:'auto',maxHeight:240}}>
        {[0,0.5,1].map(value=><g key={value}><line x1={plot.left} x2={plot.right} y1={y(value)} y2={y(value)} stroke="var(--line)"/><text x="39" y={y(value)+6} textAnchor="end" fontSize="19" fill="var(--ink-2)">{num(value,1)}</text></g>)}
        <line x1={r2(detailX(channel-selectedStart))} x2={r2(detailX(channel-selectedStart))} y1={plot.top} y2={plot.bottom} stroke="var(--viz-3)" strokeWidth="4" opacity="0.45"/>
        <path d={detailPath(detailA)} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><path d={detailPath(detailB)} fill="none" stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="7 4"/>
        <circle cx={r2(detailX(channel-selectedStart))} cy={r2(y(gatesA[channel]))} r="4" fill="var(--viz-1)"/><circle cx={r2(detailX(channel-selectedStart))} cy={r2(y(gatesB[channel]))} r="4" fill="var(--viz-2)"/>
        <text x="48" y="186" fontSize="19" fill="var(--ink-2)">Canales {selectedStart} a {selectedEnd}, en orden</text>
      </svg></>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Para que quepa el bloque completo, cada punto representa {binWidth === 1 ? 'un canal' : `la media de hasta ${binWidth} canales consecutivos`}; la banda señala {selectedStart === selectedEnd ? `el canal ${selectedStart}` : `los canales ${selectedStart} a ${selectedEnd}`}. El control y las lecturas muestran el canal individual, no la media del grupo. La diferencia absoluta media es la media de |A − B| sobre todos los canales del bloque; si eliges la misma imagen dos veces, vale cero.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Bloque seleccionado: <code>{block.name}</code>. Datos: EfficientNet-B0 con <a href={data.weights_url} target="_blank" rel="noreferrer">pesos {data.weights}</a>, imágenes de <a href={`https://huggingface.co/datasets/uoft-cs/cifar100/tree/${data.source_revision}`} target="_blank" rel="noreferrer">CIFAR-100 test, revisión {data.source_revision.slice(0,8)}</a>. Se muestra la miniatura original; el modelo recibe el preprocesado oficial de los pesos. El modelo se entrenó en ImageNet y estas imágenes tienen otra distribución. Son unos pocos ejemplos exploratorios: no permiten concluir que una capa sea específica de una clase ni comparar sus canales con los de otro bloque como si tuvieran la misma identidad.</p>
  </Widget>;
}
