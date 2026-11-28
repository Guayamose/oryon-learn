import { useId, useState, type PointerEvent } from 'react';
import { Button, Readout, Segmented, Widget, num } from '@/widgets/kit';
import raw from './sam-gallery.json';

type Point = [number, number];
type Box = [number, number, number, number];
type Candidate = { estimated_iou: number; mask_png_base64: string };
type Prompt = { kind: 'points' | 'box'; positive?: number; negative?: number; box_index?: number; candidates: Candidate[] };
type Gallery = { width: number; height: number; image_png_base64: string; points: Point[]; boxes: Box[]; prompts: Prompt[] };
const data = raw as unknown as Gallery;
const boxLabels = ['Cara', 'Persona', 'Casco'];
const imageSrc = (value: string) => `data:image/png;base64,${value}`;
const distance = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0);

export default function SamPromptGallery({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const displayLabels = en ? ['Face', 'Person', 'Helmet'] : boxLabels;
  const [mode, setMode] = useState<'points' | 'box'>('points');
  const [pointMode, setPointMode] = useState<'positive' | 'negative'>('positive');
  const [positive, setPositive] = useState(0), [negative, setNegative] = useState(-1);
  const [box, setBox] = useState('0'), [candidate, setCandidate] = useState('0');
  const [start, setStart] = useState<Point | null>(null), [end, setEnd] = useState<Point | null>(null);
  const id = useId();
  const entry = data.prompts.find(item => mode === 'points'
    ? item.kind === 'points' && item.positive === positive && item.negative === negative
    : item.kind === 'box' && item.box_index === Number(box));
  if (!entry) return <p>{en?"This precomputed combination is unavailable.":"No está disponible esta combinación precalculada."}</p>;
  const current = entry.candidates[Number(candidate)];
  const local = (event: PointerEvent<SVGSVGElement>): Point => {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return [0, 0];
    const point = event.currentTarget.createSVGPoint();
    point.x = event.clientX; point.y = event.clientY;
    const result = point.matrixTransform(matrix.inverse());
    return [Math.min(data.width, Math.max(0, result.x)), Math.min(data.height, Math.max(0, result.y))];
  };
  const onDown = (event: PointerEvent<SVGSVGElement>) => {
    const at = local(event);
    if (mode === 'points') {
      const nearest = data.points.reduce((best, point, i) => distance(point, at) < distance(data.points[best], at) ? i : best, 0);
      if (pointMode === 'positive') { setPositive(nearest); if (nearest === negative) setNegative(-1); }
      else if (nearest !== positive) setNegative(nearest);
    } else {
      event.currentTarget.setPointerCapture(event.pointerId);
      setStart(at); setEnd(at);
    }
  };
  const onUp = (event: PointerEvent<SVGSVGElement>) => {
    if (mode !== 'box' || !start) return;
    const last = local(event);
    const drawn = [Math.min(start[0], last[0]), Math.min(start[1], last[1]), Math.max(start[0], last[0]), Math.max(start[1], last[1])];
    const nearest = data.boxes.reduce((best, item, i) => distance(item, drawn) < distance(data.boxes[best], drawn) ? i : best, 0);
    setBox(String(nearest)); setStart(null); setEnd(null);
  };
  const reset = () => { setMode('points'); setPointMode('positive'); setPositive(0); setNegative(-1); setBox('0'); setCandidate('0'); setStart(null); setEnd(null); };
  const boxValue = data.boxes[Number(box)];
  return <Widget layout="bottom" ariaLabel={en?"Precomputed SAM prompts":"Prompts precalculados de SAM"} onReset={reset}
    hint={en?"Select a prompt and compare the three candidates, without confusing the score with measured IoU.":"Selecciona una indicación y compara las tres candidatas, sin confundir la puntuación con una IoU medida."}
    controls={<><Segmented<'points' | 'box'> label={en?"Prompt":"Indicación"} value={mode} onChange={setMode}
      options={[{ value: 'points', label: (en?"Points":"Puntos") }, { value: 'box', label: (en?"Box":"Caja") }]} />
      {mode === 'points' ? <><Segmented<'positive' | 'negative'> label={en?"Point type":"Tipo de punto"} value={pointMode} onChange={setPointMode}
        options={[{ value: 'positive', label: (en?"Positive":"Positivo") }, { value: 'negative', label: (en?"Negative":"Negativo") }]} />
        <Segmented<string> label={en?"Positive point":"Punto positivo"} value={String(positive)} onChange={value => { const i = Number(value); setPositive(i); if (i === negative) setNegative(-1); }}
          options={displayLabels.map((label, i) => ({ value: String(i), label }))} />
        <Segmented<string> label={en?"Negative point":"Punto negativo"} value={String(negative)} onChange={value => { const i = Number(value); if (i !== positive) setNegative(i); }}
          options={[{ value: '-1', label: (en?"None":"Ninguno") }, ...displayLabels.map((label, i) => ({ value: String(i), label }))]} />
        <Button onClick={() => setNegative(-1)}>{en?"Remove negative":"Quitar negativo"}</Button></> :
        <Segmented<string> label={en?"Precomputed box":"Caja precalculada"} value={box} onChange={setBox} options={displayLabels.map((label, i) => ({ value: String(i), label }))} />}
      <Segmented<string> label={en?"Candidate mask":"Máscara candidata"} value={candidate} onChange={setCandidate}
        options={[0, 1, 2].map(i => ({ value: String(i), label: `${en ? "Candidate" : "Candidata"} ${i + 1}` }))} /></>}
    readouts={<><Readout label={en?"SAM-estimated IoU":"IoU estimada por SAM"} value={num(current.estimated_iou, 3)} />
      <Readout label={en?"Candidate":"Candidata"} value={`${Number(candidate) + 1} ${en ? "of" : "de"} 3`} /></>}>
    <p>{en ? <>These are real precomputed outputs: clicks snap to the nearest available point and drawn boxes to one of three available boxes. A point cannot be both positive and negative. Use buttons to choose them by keyboard.</> : <>Son salidas reales precalculadas: los clics se ajustan al punto disponible más cercano y las cajas dibujadas a una de tres cajas disponibles. Un mismo punto no puede ser positivo y negativo a la vez. Usa los botones para elegirlas con teclado.</>}</p>
    <svg viewBox={`0 0 ${data.width} ${data.height}`} role="img" aria-label={en?"Photograph with prompt and candidate mask":"Fotografía con indicación y máscara candidata"}
      onPointerDown={onDown} onPointerMove={event => { if (start) setEnd(local(event)); }} onPointerUp={onUp}
      onPointerCancel={() => { setStart(null); setEnd(null); }}
      style={{ display: 'block', width: '100%', maxWidth: 512, margin: 'auto', touchAction: 'none', cursor: 'crosshair' }}>
      <image href={imageSrc(data.image_png_base64)} width={data.width} height={data.height} />
      <defs><mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={data.width} height={data.height}>
        <image href={imageSrc(current.mask_png_base64)} width={data.width} height={data.height} />
      </mask></defs>
      <rect width={data.width} height={data.height} fill="var(--viz-1)" fillOpacity="0.48" mask={`url(#${id})`} />
      {mode === 'points' && data.points.map((point, i) => <g key={i}>
        <circle cx={point[0]} cy={point[1]} r={i === positive || i === negative ? 10 : 6}
          fill={i === positive ? 'var(--viz-2)' : i === negative ? 'var(--viz-4)' : 'var(--surface)'} stroke="var(--ink)" strokeWidth="2" />
        {i === positive && <text x={point[0]} y={point[1] + 5} textAnchor="middle" fontSize="16" fill="var(--ink)">+</text>}
        {i === negative && <text x={point[0]} y={point[1] + 5} textAnchor="middle" fontSize="16" fill="var(--ink)">−</text>}
      </g>)}
      {mode === 'box' && <rect x={boxValue[0]} y={boxValue[1]} width={boxValue[2] - boxValue[0]} height={boxValue[3] - boxValue[1]}
        fill="none" stroke="var(--viz-2)" strokeWidth="4" />}
      {mode === 'box' && start && end && <rect x={Math.min(start[0], end[0])} y={Math.min(start[1], end[1])}
        width={Math.abs(start[0] - end[0])} height={Math.abs(start[1] - end[1])} fill="none" stroke="var(--ink)" strokeWidth="2" strokeDasharray="6 4" />}
    </svg>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>NASA photograph of Eileen Collins, a scikit-image example image. SAM ViT-B generates three masks for each combination in the lab. The score uses no reference and does not measure actual mask correctness.</> : <>Fotografía NASA de Eileen Collins, imagen de ejemplo de scikit-image. SAM ViT-B genera las tres máscaras de cada combinación en el laboratorio. La puntuación no utiliza una referencia y no mide la corrección real de la máscara.</>}</p>
  </Widget>;
}
