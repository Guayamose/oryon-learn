import { useMemo, useRef, useState } from 'react';
import { Button, Readout, Slider, Widget, num, r2 } from '@/widgets/kit';
import experiment from './lenet-race-short.json';
import digits from './digits.json';

type ConvWeights = number[][][][];
type DenseWeights = number[][];
type Weights = Record<string, number[] | number[][] | number[][][][]>;
const cnn = experiment.weights.cnn as unknown as Weights;
const mlp = experiment.weights.mlp as unknown as Weights;
const zeros = (n: number) => Array<number>(n).fill(0);
function initialDigit() {
  const index = digits.valid[0], alphabet = '0123456789ABCDEFG';
  const original = Array.from({length:64}, (_, i) => alphabet.indexOf(digits.images[index * 64 + i]) / 16);
  return Array.from({length:784}, (_, i) => {
    const coord = (v: number) => Math.max(0, Math.min(7, (v + 0.5) * 8 / 28 - 0.5));
    const y = coord(Math.floor(i / 28)), x = coord(i % 28);
    const y0 = Math.floor(y), x0 = Math.floor(x), y1 = Math.min(y0 + 1, 7), x1 = Math.min(x0 + 1, 7);
    return (1-y+y0)*((1-x+x0)*original[y0*8+x0]+(x-x0)*original[y0*8+x1])
      +(y-y0)*((1-x+x0)*original[y1*8+x0]+(x-x0)*original[y1*8+x1]);
  });
}

function convolution(x: number[][], side: number, weights: ConvWeights, bias: number[], padding: number) {
  const size = side + 2 * padding - 4;
  const result = weights.map(() => zeros(size * size));
  for (let o = 0; o < weights.length; o++) for (let y = 0; y < size; y++) for (let xx = 0; xx < size; xx++) {
    let v = bias[o];
    for (let c = 0; c < weights[o].length; c++) for (let ky = 0; ky < 5; ky++) for (let kx = 0; kx < 5; kx++) {
      const iy = y + ky - padding, ix = xx + kx - padding;
      if (iy >= 0 && iy < side && ix >= 0 && ix < side) v += x[c][iy * side + ix] * weights[o][c][ky][kx];
    }
    result[o][y * size + xx] = Math.max(0, v);
  }
  return result;
}
function pool(x: number[][], side: number) {
  const s = side / 2;
  return x.map(channel => Array.from({ length: s * s }, (_, i) => {
    const y = Math.floor(i / s) * 2, xx = (i % s) * 2;
    return Math.max(channel[y * side + xx], channel[y * side + xx + 1], channel[(y + 1) * side + xx], channel[(y + 1) * side + xx + 1]);
  }));
}
function dense(x: number[], w: DenseWeights, b: number[], relu: boolean) {
  return w.map((row, j) => { const v = row.reduce((s, a, i) => s + a * x[i], b[j]); return relu ? Math.max(0, v) : v; });
}
function probabilities(logits: number[]) {
  const m = Math.max(...logits), exp = logits.map(x => Math.exp(x - m)), z = exp.reduce((a, b) => a + b, 0);
  return exp.map(x => x / z);
}
function run(x: number[]) {
  const a = convolution([x], 28, cnn['conv1.weight'] as ConvWeights, cnn['conv1.bias'] as number[], 2);
  const p = pool(a, 28);
  const b = convolution(p, 14, cnn['conv2.weight'] as ConvWeights, cnn['conv2.bias'] as number[], 0);
  const q = pool(b, 10);
  let h = q.flat();
  for (let i = 1; i <= 3; i++) h = dense(h, cnn[`fc${i}.weight`] as DenseWeights, cnn[`fc${i}.bias`] as number[], i < 3);
  let t = x;
  for (let i = 0; i < 4; i++) t = dense(t, mlp[`layers.${i}.weight`] as DenseWeights, mlp[`layers.${i}.bias`] as number[], i < 3);
  return { first: a, second: b, cnn: probabilities(h), mlp: probabilities(t) };
}
function Raster({ data, side, label }: { data: number[]; side: number; label: string }) {
  const max = Math.max(1e-12, ...data);
  return <svg role="img" aria-label={label} viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges" style={{width:'100%',background:'var(--viz-surface)',border:'1px solid var(--line)'}}>{data.map((v,i) => <rect key={i} x={i % side} y={Math.floor(i / side)} width="1" height="1" fill="var(--viz-1)" opacity={r2(Math.max(0, v) / max)} />)}</svg>;
}

export default function DrawDigitActivations({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [drawing, setDrawing] = useState<number[]>(initialDigit);
  const [dx, setDx] = useState(0), [dy, setDy] = useState(0), [thickness, setThickness] = useState(0);
  const [cursor, setCursor] = useState({x: 13, y: 13}), [focused, setFocused] = useState(false);
  const active = useRef(false);
  const input = useMemo(() => {
    const thick = drawing.map((_, i) => {
      const y = Math.floor(i / 28), x = i % 28; let v = 0;
      for (let yy = -thickness; yy <= thickness; yy++) for (let xx = -thickness; xx <= thickness; xx++) {
        const a = y + yy, b = x + xx;
        if (a >= 0 && a < 28 && b >= 0 && b < 28) v = Math.max(v, drawing[a * 28 + b]);
      }
      return v;
    });
    return thick.map((_, i) => { const y = Math.floor(i / 28) - dy, x = i % 28 - dx; return y >= 0 && y < 28 && x >= 0 && x < 28 ? thick[y * 28 + x] : 0; });
  }, [drawing, dx, dy, thickness]);
  const result = useMemo(() => run(input), [input]);
  const paintAt = (x: number, y: number, value: number) => {
    setDrawing(old => { const next = old.slice(); for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) { const a = y + yy, b = x + xx; if (a >= 0 && a < 28 && b >= 0 && b < 28) next[a * 28 + b] = value; } return next; });
  };
  const paint = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!active.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / rect.width * 28), y = Math.floor((e.clientY - rect.top) / rect.height * 28);
    paintAt(x, y, 1);
  };
  const keyDraw = (e: React.KeyboardEvent<SVGSVGElement>) => {
    const movement: Record<string, [number, number]> = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
    if (movement[e.key]) {
      e.preventDefault();
      const [mx, my] = movement[e.key];
      setCursor(old => ({x: Math.max(0, Math.min(27, old.x + mx)), y: Math.max(0, Math.min(27, old.y + my))}));
    } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'Backspace') {
      e.preventDefault();
      paintAt(cursor.x, cursor.y, e.key === 'Backspace' ? 0 : 1);
    }
  };
  const winner = (p: number[]) => String(p.indexOf(Math.max(...p)));
  return <Widget layout="bottom" hint={en?"Draw a digit and move the same input for both models.":"Dibuja un dígito y mueve la misma entrada para ambos modelos."} onReset={() => { setDrawing(initialDigit()); setDx(0); setDy(0); setThickness(0); setCursor({x: 13, y: 13}); }}
    controls={<><Slider label={en?"Horizontal shift":"Desplazamiento horizontal"} value={dx} min={-4} max={4} step={1} onChange={setDx}/><Slider label={en?"Vertical shift":"Desplazamiento vertical"} value={dy} min={-4} max={4} step={1} onChange={setDy}/><Slider label={en?"Thickening":"Engrosamiento"} value={thickness} min={0} max={2} step={1} onChange={setThickness}/></>}
    readouts={<><Readout label={en?"CNN predicts":"CNN predice"} value={winner(result.cnn)} emphasis/><Readout label={en?"MLP predicts":"MLP predice"} value={winner(result.mlp)}/></>}>
    <p>{en?"The initial state shows an interpolated image from lesson 1 validation, subsequently used to train these models. You can erase it and draw on the grid. The input panel includes shifting without wraparound and thickening; both models receive exactly that tensor. A freehand drawing may differ from the digits used in training.":"El estado inicial muestra una imagen interpolada de la validación de la lección 1, usada después para entrenar estos modelos. Puedes borrarla y trazar sobre la cuadrícula. El panel de entrada incluye el desplazamiento sin envoltura y el engrosamiento; ambos modelos reciben exactamente ese tensor. Un dibujo libre puede diferir de los dígitos usados para entrenar."}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:16,alignItems:'start'}}>
      <div style={{width:180,maxWidth:'100%'}}><div>{en?"Draw here":"Dibuja aquí"}</div><p style={{fontSize:"var(--text-xs)"}}>{en?"Focus the canvas; arrows move the cursor, Space or Enter paints, Backspace erases. The brush covers a 3×3 area.":"Enfoca el lienzo; las flechas mueven el cursor, espacio o Intro pintan y retroceso borra. El pincel ocupa 3×3."}</p><p aria-live="polite" style={{fontSize:"var(--text-xs)"}}>{en?`Cursor: column ${cursor.x + 1}, row ${cursor.y + 1}`:`Cursor: columna ${cursor.x + 1}, fila ${cursor.y + 1}`}</p><svg viewBox="0 0 28 28" role="application" tabIndex={0} aria-label={en?"Digit drawing canvas":"Lienzo de dibujo del dígito"} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onKeyDown={keyDraw} onPointerDown={e => { active.current = true; e.currentTarget.setPointerCapture(e.pointerId); paint(e); }} onPointerMove={paint} onPointerUp={() => {active.current = false;}} onPointerCancel={() => {active.current = false;}} style={{display:'block',width:'100%',touchAction:'none',background:'var(--viz-surface)',border:'1px solid var(--line)',outline:focused?'3px solid var(--ink)':'none',outlineOffset:2,cursor:'crosshair'}}>{drawing.map((v,i) => v ? <rect key={i} x={i % 28} y={Math.floor(i / 28)} width="1" height="1" fill="var(--viz-1)" opacity={r2(v)}/> : null)}{focused && <rect x={cursor.x} y={cursor.y} width="1" height="1" fill="none" stroke="var(--ink)" strokeWidth="0.3" pointerEvents="none"/>}</svg><Button onClick={() => setDrawing(zeros(784))}>{en?"Clear drawing":"Borrar dibujo"}</Button></div>
      <div style={{width:140,maxWidth:'100%'}}><div>{en?"Model input":"Entrada al modelo"}</div><Raster data={input} side={28} label={en?"Transformed input":"Entrada transformada"}/></div>
      <div style={{minWidth:0,flex:'1 1 260px'}}><div>{en?"Conv1 after ReLU, six channels":"Conv1 tras ReLU, seis canales"}</div><div style={{display:'grid',gridTemplateColumns:'repeat(6,minmax(0,1fr))',gap:4}}>{result.first.map((v,i)=><Raster key={i} data={v} side={28} label={`${en ? "Conv1 channel" : "Canal"} ${i}${en ? "" : " de conv1"}`}/>)}</div><div>{en?"Conv2 after ReLU, sixteen channels":"Conv2 tras ReLU, dieciséis canales"}</div><div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',gap:4}}>{result.second.map((v,i)=><Raster key={i} data={v} side={10} label={`${en ? "Conv2 channel" : "Canal"} ${i}${en ? "" : " de conv2"}`}/>)}</div></div>
    </div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:12,marginTop:12}}>{(['cnn','mlp'] as const).map(name => <div key={name}><strong>{name.toUpperCase()}</strong>{result[name].map((p,i)=><div key={i} style={{display:'flex',alignItems:'center',gap:5,fontSize:'var(--text-xs)'}}><span>{i}</span><span style={{width:`${r2(Math.max(0,p)*75)}%`,height:8,background:name==='cnn'?'var(--viz-1)':'var(--viz-2)'}}/><span style={{whiteSpace:'nowrap'}}>{num(p*100,1)} %</span></div>)}</div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en?"Weights from the short run with seed 16011 and 1437 examples. Each map is scaled separately to show its structure; brightness does not compare magnitudes across channels. Probabilities do not guarantee calibration.":"Pesos de la ejecución corta con semilla 16011 y 1437 ejemplos. Cada mapa se escala por separado para mostrar su estructura; su brillo no compara magnitudes entre canales. Las probabilidades no garantizan calibración."}</p>
  </Widget>;
}
