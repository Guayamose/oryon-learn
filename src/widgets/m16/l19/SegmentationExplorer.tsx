import { useEffect, useRef, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, fmtCount, pct } from '@/widgets/kit';

type Metric = { miou: number | null };
type Prediction = { prediction: string; metrics: Metric; boundary_iou: number | null };
type Sample = {
  source: string; image: string; truth: string; prediction: string; metrics: Metric;
  upsampling?: Record<'nearest' | 'bilinear', Prediction>;
  ablations?: { skip: number; prediction: string; metrics: Metric }[];
};
type Run = { model: string; conv_linear_flops: number; samples: Sample[] };
export type SegmentationData = { protocol: { short: boolean; resolution: number; steps_per_model: number }; runs: Run[] };

const percent = (x: number | null) => x === null ? 'No definida' : pct(x, 1);
const optionStyle = { fontSize: 'var(--text-sm)', color: 'var(--ink-2)' };

function MaskOverlay({ image, mask, label }: { image: string; mask: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
    Promise.all([load(image), load(mask)]).then(([photo, labels]) => {
      const canvas = ref.current;
      if (cancelled || !canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      canvas.width = labels.naturalWidth;
      canvas.height = labels.naturalHeight;
      const buffer = document.createElement('canvas');
      buffer.width = canvas.width; buffer.height = canvas.height;
      const bctx = buffer.getContext('2d', { willReadFrequently: true });
      if (!bctx) return;
      bctx.drawImage(labels, 0, 0);
      const pixels = bctx.getImageData(0, 0, buffer.width, buffer.height).data;
      ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
      const styles = getComputedStyle(canvas);
      const colors = ['--viz-1', '--viz-2', '--viz-3'].map(name => styles.getPropertyValue(name).trim());
      ctx.globalAlpha = .55;
      for (let cls = 0; cls < colors.length; cls++) {
        ctx.fillStyle = colors[cls];
        for (let i = 0; i < canvas.width * canvas.height; i++) {
          if (pixels[i * 4] === cls) ctx.fillRect(i % canvas.width, Math.floor(i / canvas.width), 1, 1);
        }
      }
      ctx.globalAlpha = 1;
    }).catch(() => { /* El texto alternativo conserva la descripción si falla una imagen. */ });
    return () => { cancelled = true; };
  }, [image, mask]);
  return <div><strong style={optionStyle}>{label}</strong><canvas ref={ref} role="img" aria-label={label} style={{ display: 'block', width: '100%', maxWidth: 256, aspectRatio: '1', imageRendering: 'pixelated', background: 'var(--surface-2)' }}/></div>;
}

function Pair({ sample, prediction }: { sample: Sample; prediction: string }) {
  return <>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem' }}>
      <MaskOverlay image={sample.image} mask={sample.truth} label="Anotación"/>
      <MaskOverlay image={sample.image} mask={prediction} label="Predicción"/>
    </div>
    <Legend items={[{label:'Animal',color:'var(--viz-1)'},{label:'Fondo',color:'var(--viz-2)'},{label:'Banda ambigua',color:'var(--viz-3)'}]}/>
  </>;
}

export function OutputStrideResolution({ data }: { data: SegmentationData }) {
  const [model, setModel] = useState<'fcn8'|'fcn16'|'fcn32'>('fcn8');
  const [mode, setMode] = useState<'bilinear'|'nearest'>('bilinear');
  const [index, setIndex] = useState(0);
  const run = data.runs.find(item => item.model === model)!;
  const sample = run.samples[Math.min(index, run.samples.length - 1)];
  const result = sample.upsampling![mode];
  return <Widget layout="bottom" hint="Compara las máscaras y el coste de las FCN; cambia después la interpolación de sus logits." onReset={() => { setModel('fcn8'); setMode('bilinear'); setIndex(0); }}
    controls={<>
      <Segmented label="Stride de salida" value={model} onChange={setModel} options={[{value:'fcn8',label:'8'},{value:'fcn16',label:'16'},{value:'fcn32',label:'32'}]}/>
      <Segmented label="Sobremuestreo de logits" value={mode} onChange={setMode} options={[{value:'bilinear',label:'Bilineal'},{value:'nearest',label:'Vecino más cercano'}]}/>
      {run.samples.length > 1 && <Slider label="Imagen de validación" min={1} max={run.samples.length} step={1} value={index+1} onChange={v => setIndex(v-1)}/>}
    </>}
    readouts={<><Readout label="IoU de borde, esta imagen" value={percent(result.boundary_iou)}/><Readout label="mIoU, esta imagen" value={percent(result.metrics.miou)}/><Readout label="FLOPs nominales, conv. y lineales" value={fmtCount(run.conv_linear_flops)}/></>}>
    <Pair sample={sample} prediction={result.prediction}/>
    <p style={optionStyle}>Muestra {sample.source}, resolución {data.protocol.resolution} × {data.protocol.resolution}. {data.protocol.short ? 'Corrida corta de comprobación' : 'Corrida completa'}: {data.protocol.steps_per_model} pasos por modelo. La IoU de borde usa transiciones de cuatro vecinos sin tolerancia; los FLOPs omiten interpolación y normalización.</p>
    <p style={optionStyle}>Las tres FCN se detienen en etapas distintas del codificador y tienen distinta profundidad. Cambiar el modo de interpolación sí conserva los mismos logits; comparar modelos no aísla únicamente el stride. La muestra es de validación y estas máscaras no prueban convergencia.</p>
  </Widget>;
}

export function UNetSkipAblation({ data }: { data: SegmentationData }) {
  const [skip, setSkip] = useState(0), [index, setIndex] = useState(0);
  const run = data.runs.find(item => item.model === 'unet')!;
  const sample = run.samples[Math.min(index, run.samples.length - 1)];
  const chosen = skip === 0 ? sample : sample.ablations!.find(item => item.skip === skip-1)!;
  const skipLabel = ['Todos activos', '1: etapa profunda', '2: escala intermedia', '3: escala fina', '4: salida del stem'][skip];
  return <Widget layout="bottom" hint="Anula un salto en inferencia y compara la máscara y su mIoU." onReset={() => { setSkip(0); setIndex(0); }}
    controls={<><Slider label="Salto anulado: 0 conserva todos" min={0} max={4} step={1} value={skip} onChange={setSkip}/>{run.samples.length > 1 && <Slider label="Imagen de validación" min={1} max={run.samples.length} step={1} value={index+1} onChange={v => setIndex(v-1)}/>}</>}
    readouts={<><Readout label="Configuración" value={skipLabel}/><Readout label="mIoU con todos los saltos" value={percent(sample.metrics.miou)}/><Readout label="mIoU de la configuración" value={percent(chosen.metrics.miou)}/></>}>
    <Pair sample={sample} prediction={chosen.prediction}/>
    <p style={optionStyle}>Muestra {sample.source}. {data.protocol.short ? 'Corrida corta de comprobación' : 'Corrida completa'}: {data.protocol.steps_per_model} pasos. Los saltos se numeran desde la resolución más baja hasta la más alta.</p>
    <p style={optionStyle}>La intervención reemplaza un mapa por ceros durante la inferencia de la misma U-Net. El decodificador se entrenó con todos los saltos: esto cambia su entrada y no equivale a reentrenar una arquitectura sin esa conexión. Una sola imagen no establece el papel general de una escala.</p>
  </Widget>;
}
