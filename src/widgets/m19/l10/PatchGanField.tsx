import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Slider, Widget, num, r2 } from '@/widgets/kit';

const N = 128;
type Box = { x0: number; x1: number; y0: number; y1: number };
type Stack = { sizes: number[]; strides: number[]; receptive: number; jump: number };

function stack(depth: number): Stack {
  const strides = [...Array(depth).fill(2), 1, 1];
  let receptive = 1, jump = 1;
  const sizes = [N];
  for (const stride of strides) {
    receptive += 3 * jump;
    jump *= stride;
    sizes.push(Math.floor((sizes[sizes.length - 1] + 2 - 4) / stride) + 1);
  }
  return { sizes, strides, receptive, jump };
}

function bounds(index: number, architecture: Stack): [number, number] {
  let lo = index, hi = index + 1;
  for (let layer = architecture.strides.length - 1; layer >= 0; layer--) {
    const stride = architecture.strides[layer];
    // Recortar en cada capa evita contar conexiones a píxeles de padding intermedio.
    lo = Math.max(0, lo * stride - 1);
    hi = Math.min(architecture.sizes[layer], (hi - 1) * stride + 3);
  }
  return [lo, hi];
}

function box(row: number, col: number, architecture: Stack): Box {
  const [x0, x1] = bounds(col, architecture);
  const [y0, y1] = bounds(row, architecture);
  return { x0, x1, y0, y1 };
}

function example(severity: number) {
  const image = new Float32Array(N * N);
  const integral = new Float64Array((N + 1) * (N + 1));
  for (let y = 0; y < N; y++) {
    let rowSum = 0;
    for (let x = 0; x < N; x++) {
      const shape = (x - 54) ** 2 + (y - 64) ** 2 < 42 ** 2;
      const base = shape ? 0.72 : 0.12;
      const defect = x >= 70 && x < 110 && y >= 34 && y < 82;
      const altered = defect ? base * (1 - severity) + severity * (1 - base) : base;
      image[y * N + x] = altered;
      rowSum += Math.abs(altered - base);
      integral[(y + 1) * (N + 1) + x + 1] = integral[y * (N + 1) + x + 1] + rowSum;
    }
  }
  return { image, integral };
}

function patchError(integral: Float64Array, b: Box): number {
  const k = N + 1;
  const sum = integral[b.y1 * k + b.x1] - integral[b.y0 * k + b.x1] - integral[b.y1 * k + b.x0] + integral[b.y0 * k + b.x0];
  return sum / ((b.x1 - b.x0) * (b.y1 - b.y0));
}

/** Visualiza los campos receptivos y un mapa explícito de discrepancia por parche. */
export default function PatchGanField({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [depth, setDepth] = useState(3);
  const [severity, setSeverity] = useState(1);
  const [row, setRow] = useState(7);
  const [col, setCol] = useState(7);
  const canvas = useRef<HTMLCanvasElement>(null);
  const architecture = useMemo(() => stack(depth), [depth]);
  const size = architecture.sizes[architecture.sizes.length - 1];
  const data = useMemo(() => example(severity), [severity]);
  const selected = box(row, col, architecture);
  const selectedError = patchError(data.integral, selected);
  const selectedScore = 1 / (1 + Math.exp(-(2 - 20 * selectedError)));
  const scoreMap = useMemo(() => Array.from({ length: size * size }, (_, i) => {
    const e = patchError(data.integral, box(Math.floor(i / size), i % size, architecture));
    return 1 / (1 + Math.exp(-(2 - 20 * e)));
  }), [architecture, data, size]);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const pixels = context.createImageData(N, N);
    for (let i = 0; i < data.image.length; i++) {
      const value = Math.round(data.image[i] * 255);
      pixels.data.set([value, value, value, 255], i * 4);
    }
    context.putImageData(pixels, 0, 0);
  }, [data]);
  const changeDepth = (n: number) => {
    const s = stack(n).sizes.at(-1)!;
    setDepth(n); setRow(Math.floor(s / 2)); setCol(Math.floor(s / 2));
  };
  const choose = (event: MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setCol(Math.max(0, Math.min(size - 1, Math.floor((event.clientX - rect.left) / rect.width * size))));
    setRow(Math.max(0, Math.min(size - 1, Math.floor((event.clientY - rect.top) / rect.height * size))));
  };
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the number of layers, select an output cell, and compare its patch with the altered part of the image." : "Cambia el número de capas, selecciona una celda del mapa y compara el parche que alcanza con la alteración de la imagen."} onReset={() => { setDepth(3); setSeverity(1); setRow(7); setCol(7); }}
    controls={<>
      <Slider label={en ? "Layers with stride 2" : "Capas con stride 2"} value={depth} min={1} max={4} step={1} onChange={changeDepth} />
      <Slider label={en ? "Perturbation strength" : "Intensidad de la alteración"} value={severity} min={0} max={1} step={0.05} onChange={setSeverity} />
      <Slider label={en ? "Output row" : "Fila de salida"} value={row} min={0} max={size - 1} step={1} onChange={setRow} />
      <Slider label={en ? "Output column" : "Columna de salida"} value={col} min={0} max={size - 1} step={1} onChange={setCol} />
    </>}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Nominal receptive field" : "Campo nominal"}</span><br /><strong>{architecture.receptive} × {architecture.receptive}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Actual image area" : "Área real en imagen"}</span><br /><strong>{selected.x1 - selected.x0} × {selected.y1 - selected.y0}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Output map" : "Mapa de salida"}</span><br /><strong>{size} × {size}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Mean patch difference" : "Diferencia media del parche"}</span><br /><strong>{num(selectedError, 4)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Illustrative model score" : "Puntuación del modelo ilustrativo"}</span><br /><strong>{num(selectedScore, 4)}</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.6rem' }}>{en ? "Each output cell can depend on a patch of the input. The control modifies a region of the synthetic image." : "Un parche de entrada puede afectar a cada celda de salida. La imagen es sintética y su zona alterada cambia con el control."}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '1rem', maxWidth: 700 }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: '0 0 0.3rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "Input image and selected patch" : "Imagen de entrada y parche seleccionado"}</p>
          <div style={{ position: 'relative', width: '100%', maxWidth: 320, aspectRatio: '1' }}>
            <canvas ref={canvas} width={N} height={N} role="img" aria-label={en ? "Synthetic image with a local perturbation" : "Imagen sintética con alteración local"} style={{ display: 'block', width: '100%', height: '100%', imageRendering: 'pixelated' }} />
            <svg viewBox={`0 0 ${N} ${N}`} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
              <rect x={selected.x0} y={selected.y0} width={selected.x1 - selected.x0} height={selected.y1 - selected.y0} fill="var(--viz-1)" fillOpacity="0.18" stroke="var(--viz-1)" strokeWidth="1.5" />
            </svg>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: '0 0 0.3rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "Illustrative map: more orange means lower score" : "Mapa ilustrativo: más naranja = puntuación baja"}</p>
          <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={en ? "Score map. Click to select a cell." : "Mapa de puntuaciones: haz clic para seleccionar la celda"} onClick={choose} style={{ display: 'block', width: '100%', maxWidth: 320, background: 'var(--surface-2)', cursor: 'crosshair' }}>
            {scoreMap.map((score, i) => <rect key={i} x={i % size} y={Math.floor(i / size)} width="1.01" height="1.01" fill="var(--viz-2)" fillOpacity={r2(0.1 + 0.85 * (1 - score))} />)}
            <rect x={col} y={row} width="1" height="1" fill="none" stroke="var(--ink)" strokeWidth={Math.max(0.12, size / 160)} />
          </svg>
        </div>
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
        {en ? `All convolutions use kernel size 4 and padding 1. There are ${depth} stride-2 layers followed by two stride-1 layers, with sizes ${architecture.sizes.join(' → ')}. The nominal receptive field is ${architecture.receptive} and output positions are spaced by ${architecture.jump}. Blue shows existing pixels only, clipping padding at each layer. Its indices are x = [${selected.x0}, ${selected.x1}) and y = [${selected.y0}, ${selected.y1}), measured from the top left. Training-time batch norm or instance norm can introduce global spatial dependencies beyond this convolutional graph.` : `Todas las convoluciones usan núcleo 4 y padding 1. Primero hay ${depth} capas con stride 2 y después dos con stride 1; el tamaño de cada capa es ${architecture.sizes.join(' → ')}. El campo nominal es ${architecture.receptive} y el salto entre salidas es ${architecture.jump}. La región azul contiene solo píxeles existentes: en los bordes se recorta el padding en cada capa. Sus índices son x = [${selected.x0}, ${selected.x1}) e y = [${selected.y0}, ${selected.y1}), con origen arriba a la izquierda. Es el campo del grafo convolucional sin operaciones que acoplen posiciones: batch norm en entrenamiento o instance norm pueden introducir dependencia espacial global.`}
      </p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' }}>
        {en ? "The illustrative score uses mean absolute error e from the original synthetic image and displays σ(2 − 20e). It falls when the patch contains perturbations, dropping below 0.5 once e exceeds 0.1. This explicitly defined score illustrates locality. A trained PatchGAN can learn a different rule." : "El mapa no procede de un discriminador entrenado. Para cada campo se calcula el error absoluto medio e respecto a la imagen original sintética y se muestra σ(2 − 20e): la puntuación cae si el parche contiene alteraciones; con umbral 0,5 pasa a ser baja cuando e supera 0,1. Este modelo explícito sirve para explorar localidad; conocer la imagen original y reducir todo el parche a un promedio no reproduce lo que aprende necesariamente un PatchGAN."}
      </p>
    </div>
  </Widget>;
}
