import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Button, Readout, Slider, Widget, num, pct } from '@/widgets/kit';
import catImage from './cat.png?url';
import frogImage from './frog.png?url';

type Box = { x: number; y: number; w: number; h: number };
type Drag = { mode: 'move' | 'resize'; x: number; y: number; box: Box };
const size = 32, total = size * size;
const initial: Box = { x: 8, y: 8, w: 16, h: 16 };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
function normalize(box: Box): Box {
  const w = clamp(box.w, 1, size), h = clamp(box.h, 1, size);
  return { x: clamp(box.x, 1 - w, size - 1), y: clamp(box.y, 1 - h, size - 1), w, h };
}
function clipped(box: Box) {
  const left = Math.max(0, box.x), top = Math.max(0, box.y);
  const right = Math.min(size, box.x + box.w), bottom = Math.min(size, box.y + box.h);
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** Compara CutMix y mixup con idénticos ejemplos y peso calculado sobre el área visible. */
export default function CutMixLabelMixer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [box, setBox] = useState<Box>(initial);
  const drag = useRef<Drag | null>(null), clipId = `cutmix-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const visible = clipped(box), area = visible.width * visible.height, frog = area / total, cat = 1 - frog;
  const update = (change: Partial<Box>) => setBox(current => normalize({ ...current, ...change }));
  const position = (event: ReactPointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) * size / bounds.width, y: (event.clientY - bounds.top) * size / bounds.height };
  };
  const pointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    const kind = (event.target as SVGElement).getAttribute('data-drag');
    if (kind !== 'move' && kind !== 'resize') return;
    const p = position(event);
    drag.current = { mode: kind, x: p.x, y: p.y, box };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const pointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const start = drag.current;
    if (!start) return;
    const p = position(event), dx = Math.round(p.x - start.x), dy = Math.round(p.y - start.y);
    setBox(normalize(start.mode === 'move' ? { ...start.box, x: start.box.x + dx, y: start.box.y + dy } : { ...start.box, w: start.box.w + dx, h: start.box.h + dy }));
  };
  const imageStyle = { display: 'block', width: '100%', height: 'auto', imageRendering: 'pixelated' as const, background: 'var(--viz-surface)', border: '1px solid var(--line)' };
  const handleX = clamp(visible.left + visible.width, 1, 31), handleY = clamp(visible.top + visible.height, 1, 31);

  return <Widget locale={locale} layout="bottom" hint={tr("Arrastra el recorte o su esquina; también puedes usar los cuatro deslizadores.", "Drag the crop or its corner; you can also use the four sliders.")} onReset={() => setBox(initial)}
    controls={<><Slider label={tr("Columna izquierda x", "Left column x")} min={1 - box.w} max={31} step={1} value={box.x} onChange={x => update({ x })} format={v => num(v, 0)}/><Slider label={tr("Fila superior y", "Top row y")} min={1 - box.h} max={31} step={1} value={box.y} onChange={y => update({ y })} format={v => num(v, 0)}/><Slider label={tr("Ancho nominal", "Nominal width")} min={1} max={32} step={1} value={box.w} onChange={w => update({ w })} format={v => String(v)}/><Slider label={tr("Alto nominal", "Nominal height")} min={1} max={32} step={1} value={box.h} onChange={h => update({ h })} format={v => String(v)}/><Button onClick={() => setBox({ x: -8, y: 8, w: 16, h: 16 })}>{tr("Recorte fuera del borde", "Crop beyond the edge")}</Button></>}
    readouts={<><Readout label={tr("Área visible pegada", "Visible pasted area")} value={(locale === 'en' ? `${area} / ${total} pixels` : `${area} / ${total} píxeles`)} emphasis/><Readout label={tr("Peso gato", "Cat weight")} value={`${pct(cat, 2)} (${total - area}/${total})`}/><Readout label={tr("Peso rana", "Frog weight")} value={`${pct(frog, 2)} (${area}/${total})`}/></>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{tr("Dos imágenes reales de entrenamiento de CIFAR-10: gato como base y rana como donante. El recorte usa las mismas coordenadas en ambas imágenes. Arrastra el recuadro para moverlo y su círculo inferior para cambiar su tamaño; los deslizadores ofrecen el mismo control con teclado.", "Two real CIFAR-10 training images: cat as the base and frog as the donor. The crop uses the same coordinates in both images. Drag the box to move it and its bottom circle to resize it; the sliders provide the same keyboard control.")}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
      <div style={{ minWidth: 0 }}><strong style={{ fontSize: 'var(--text-sm)' }}>CutMix</strong><svg viewBox="0 0 32 32" role="img" aria-label={(locale === 'en' ? `CutMix of cat and frog, ${visible.width} by ${visible.height} visible frog pixels` : `CutMix de gato y rana, ${visible.width} por ${visible.height} píxeles visibles de rana`)} style={{ ...imageStyle, touchAction: 'none', cursor: 'crosshair' }} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        <defs><clipPath id={clipId}><rect x={visible.left} y={visible.top} width={visible.width} height={visible.height}/></clipPath></defs>
        <image href={catImage} x="0" y="0" width="32" height="32" preserveAspectRatio="none"/>
        <image href={frogImage} x="0" y="0" width="32" height="32" preserveAspectRatio="none" clipPath={`url(#${clipId})`}/>
        <rect x={visible.left} y={visible.top} width={visible.width} height={visible.height} fill="transparent" stroke="var(--viz-2)" strokeWidth="2" vectorEffect="non-scaling-stroke" data-drag="move" style={{ cursor: 'move' }}/>
        <circle cx={handleX} cy={handleY} r="1.2" fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth="0.3" data-drag="resize" style={{ cursor: 'nwse-resize' }}/>
      </svg><div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("Solo la región visible procede de la rana.", "Only the visible region comes from the frog.")}</div></div>
      <div style={{ minWidth: 0 }}><strong style={{ fontSize: 'var(--text-sm)' }}>{tr("Mixup con el mismo peso", "Mixup with the same weight")}</strong><svg viewBox="0 0 32 32" role="img" aria-label={(locale === 'en' ? `Mixup of cat and frog with ${pct(frog, 2)} frog` : `Mixup de gato y rana con ${pct(frog, 2)} de rana`)} style={imageStyle}>
        <image href={catImage} x="0" y="0" width="32" height="32" preserveAspectRatio="none"/>
        <image href={frogImage} x="0" y="0" width="32" height="32" preserveAspectRatio="none" opacity={frog}/>
      </svg><div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("Se interpolan las dos imágenes completas.", "Both complete images are interpolated.")}</div></div>
    </div>
    <div style={{ marginTop: 12, display: 'flex', height: 16, border: '1px solid var(--line)' }} aria-label={(locale === 'en' ? `Mixed label: cat ${pct(cat, 2)} and frog ${pct(frog, 2)}` : `Etiqueta mezclada: gato ${pct(cat, 2)} y rana ${pct(frog, 2)}`)}><span style={{ width: `${100 * cat}%`, background: 'var(--viz-1)' }}/><span style={{ width: `${100 * frog}%`, background: 'var(--viz-2)' }}/></div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("Azul: gato, ", "Blue: cat, ")}{pct(cat, 2)}{tr(". Naranja: rana, ", ". Orange: frog, ")}{pct(frog, 2)}{tr(". En ambos métodos la etiqueta suave usa estos pesos; el área es una regla de mezcla, no una medida de cuánto del objeto aparece en el recorte.", ". In both methods the soft label uses these weights; the area is a mixing rule, not a measure of how much of the object appears in the crop.")}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("Rectángulo nominal: ", "Nominal rectangle: ")}{box.w}×{box.h} = {box.w * box.h} {tr(" píxeles. Dentro de la imagen: ", " pixels. Inside the image: ")}{visible.width}×{visible.height} = {area}{tr(". Si sale del borde, se usa el área realmente pegada, no la nominal. La imagen de mezcla muestra la interpolación de canales con redondeo de pantalla.", ". If it crosses the edge, the actually pasted area is used, not the nominal one. The mixed image shows channel interpolation with display rounding.")}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("Origen: ", "Source: ")}<a href="https://huggingface.co/datasets/uoft-cs/cifar10" target="_blank" rel="noreferrer">{tr("CIFAR-10, partición de entrenamiento", "CIFAR-10, training split")}</a>{tr(", revisión 0b27149, filas 13 (gato) y 1 (rana), índices desde cero.", ", revision 0b27149, rows 13 (cat) and 1 (frog), zero-based indices.")}</p>
  </Widget>;
}
