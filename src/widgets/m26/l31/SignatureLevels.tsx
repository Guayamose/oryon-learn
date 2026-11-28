import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Button, Readout, Segmented, Toggle, Widget, num, r2, useWidth, type Vec2 } from '@/widgets/kit';

const TRIANGLE: Vec2[] = [[-0.7, -0.55], [0.7, -0.55], [0.7, 0.7], [-0.7, -0.55]];
const ZIGZAG: Vec2[] = [[-0.8, -0.5], [-0.4, 0.6], [0.4, -0.3], [0.8, 0.6]];
const LIMIT = 120;
type Timing = 'segmentos' | 'longitud';
type Signature = { one: number[]; two: number[]; three: number[]; dimension: number };

/** Identidad de Chen para la firma exacta de una poligonal hasta nivel tres. */
export function signatureLevel3(points: number[][]): Signature {
  const d = points[0].length;
  let one = Array(d).fill(0) as number[];
  let two = Array(d * d).fill(0) as number[];
  let three = Array(d * d * d).fill(0) as number[];
  for (let n = 1; n < points.length; n++) {
    const v = points[n].map((x, i) => x - points[n - 1][i]);
    const nextOne = one.map((x, i) => x + v[i]);
    const nextTwo = two.slice(), nextThree = three.slice();
    for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) {
      const ij = i * d + j;
      nextTwo[ij] += one[i] * v[j] + v[i] * v[j] / 2;
      for (let k = 0; k < d; k++) {
        const ijk = ij * d + k;
        nextThree[ijk] += two[ij] * v[k] + one[i] * v[j] * v[k] / 2 + v[i] * v[j] * v[k] / 6;
      }
    }
    one = nextOne; two = nextTwo; three = nextThree;
  }
  return { one, two, three, dimension: d };
}

function addTime(points: Vec2[], timing: Timing): number[][] {
  if (points.length < 2) return points.map(([x, y]) => [x, y, 0]);
  const cumulative = [0];
  for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i-1] + Math.hypot(points[i][0] - points[i-1][0], points[i][1] - points[i-1][1]));
  const total = cumulative[cumulative.length - 1];
  return points.map(([x, y], i) => [x, y, timing === 'longitud' && total > 0 ? cumulative[i] / total : i / (points.length - 1)]);
}

function Labels({ values, dimension, level }: { values: number[]; dimension: number; level: number }) {
  const names = ['x', 'y', 't'];
  const label = (index: number) => {
    let s = '', n = index;
    for (let p = 0; p < level; p++) { s = names[n % dimension] + s; n = Math.floor(n / dimension); }
    return `S(${s})`;
  };
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))', gap: '0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
    {values.map((v, i) => <div key={i}><span>{label(i)} </span><strong style={{ color: 'var(--ink)' }}>{num(v, 3)}</strong></div>)}
  </div>;
}

/** Dibuja una poligonal y explora su firma, su orientación y un canal temporal. */
export default function SignatureLevels({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [points, setPoints] = useState<Vec2[]>(TRIANGLE);
  const [includeTime, setIncludeTime] = useState(false);
  const [timing, setTiming] = useState<Timing>('segmentos');
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const drawing = useRef(false);
  const h = 250, unit = Math.min((width - 42) / 2, (h - 42) / 2);
  const px = (x: number) => r2(width / 2 + unit * x);
  const py = (y: number) => r2(h / 2 - unit * y);
  const toPoint = (event: PointerEvent<SVGSVGElement>): Vec2 => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) * width / rect.width - width / 2) / unit;
    const y = (h / 2 - (event.clientY - rect.top) * h / rect.height) / unit;
    return [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))];
  };
  const drawStart = (event: PointerEvent<SVGSVGElement>) => {
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true; setPoints([toPoint(event)]);
  };
  const drawMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!drawing.current) return;
    const next = toPoint(event);
    setPoints((old) => {
      const last = old[old.length - 1];
      if (old.length >= LIMIT || Math.hypot(next[0] - last[0], next[1] - last[1]) < 0.015) return old;
      return [...old, next];
    });
  };
  const drawEnd = () => { drawing.current = false; };
  const signature = useMemo(() => signatureLevel3(includeTime ? addTime(points, timing) : points), [points, includeTime, timing]);
  const d = signature.dimension;
  const area = (signature.two[1] - signature.two[d]) / 2;
  const display = points.map(([x, y]) => `${px(x)},${py(y)}`).join(' ');
  return <Widget locale={locale} layout="bottom" hint={tr("Dibuja una trayectoria o elige un ejemplo, inviértela y añade el tiempo para comparar sus firmas.")}
    onReset={() => { setPoints(TRIANGLE); setIncludeTime(false); setTiming('segmentos'); }}
    controls={<>
      <Button onClick={() => setPoints(TRIANGLE)}>{""}{tr("Triángulo")}{""}</Button>
      <Button onClick={() => setPoints(ZIGZAG)}>{""}{tr("Zigzag")}{""}</Button>
      <Button onClick={() => setPoints((old) => [...old].reverse())}>{""}{tr("Invertir recorrido")}{""}</Button>
      <Toggle label={tr("Añadir tiempo como tercer canal")} checked={includeTime} onChange={setIncludeTime} />
      <Segmented label={tr("Ritmo entre puntos")} value={timing} onChange={setTiming} options={[
        { value: 'segmentos', label: tr("Tiempo uniforme") }, { value: 'longitud', label: tr("Velocidad uniforme") },
      ]} />
    </>}
    readouts={<>
      <Readout label={tr("Puntos dibujados")} value={String(points.length)} />
      <Readout label={tr("Dimensión del camino")} value={String(d)} />
      <Readout label={tr("Área orientada")} value={num(area, 4)} />
      <Readout label={tr("Coordenadas de niveles 1 a 3")} value={String(d + d*d + d*d*d)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Arrastra el ratón o el dedo en el recuadro para dibujar una nueva poligonal. Los botones ofrecen dos ejemplos y permiten invertir su orden; el punto inicial es el círculo y el final es el cuadrado.")}{""}</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height={h} viewBox={`0 0 ${width} ${h}`} role="img" aria-label={tr("Lienzo de dibujo de una trayectoria bidimensional")} style={{ display: 'block', touchAction: 'none', cursor: 'crosshair', border: '1px solid var(--line)', borderRadius: '0.5rem' }} onPointerDown={drawStart} onPointerMove={drawMove} onPointerUp={drawEnd} onPointerCancel={drawEnd}>
        <line x1={px(-1)} x2={px(1)} y1={py(0)} y2={py(0)} stroke="var(--viz-axis)" strokeWidth="1" />
        <line x1={px(0)} x2={px(0)} y1={py(-1)} y2={py(1)} stroke="var(--viz-axis)" strokeWidth="1" />
        {points.length >= 3 && <polygon points={display} fill="var(--viz-2)" fillOpacity="0.16" />}
        {points.length >= 2 && <polyline points={display} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {points.length >= 2 && <line x1={px(points[points.length-1][0])} y1={py(points[points.length-1][1])} x2={px(points[0][0])} y2={py(points[0][1])} stroke="var(--ink-2)" strokeWidth="1" strokeDasharray="4 4" />}
        <circle cx={px(points[0][0])} cy={py(points[0][1])} r="5" fill="var(--viz-1)" />
        {points.length > 1 && <rect x={r2(px(points[points.length-1][0]) - 3)} y={r2(py(points[points.length-1][1]) - 3)} width="6" height="6" fill="var(--viz-2)" />}
      </svg>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El sombreado cierra el trazo con la cuerda discontinua. El área orientada es (S(xy)−S(yx))/2: cambia de signo al invertir el recorrido. En cruces propios las regiones contribuyen con signos y pueden cancelarse; el relleno muestra la forma, no su área absoluta.")}{""}</p>
    <p style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 600 }}>{""}{tr("Nivel 1: incremento")}{""}</p>
    <Labels values={signature.one} dimension={d} level={1} />
    <p style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 600 }}>{""}{tr("Nivel 2: pares ordenados")}{""}</p>
    <Labels values={signature.two} dimension={d} level={2} />
    <p style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 600 }}>{""}{tr("Nivel 3: ternas ordenadas")}{""}</p>
    <Labels values={signature.three} dimension={d} level={3} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La firma espacial no cambia si recorres la misma poligonal con otra velocidad. Con el canal temporal, cambiar el ritmo modifica el camino aumentado (x,y,t), y sus componentes mixtas sí pueden cambiar. Al invertir con tiempo activado se invierte el trazo espacial, pero el reloj sigue avanzando de 0 a 1.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La firma se calcula por la identidad de Chen con las integrales iteradas exactas de cada segmento, hasta nivel 3. Se conservan como máximo")}{" "}{LIMIT} {""}{tr("puntos del trazo: es una representación finita y depende de la poligonal capturada, no de lo que pudo ocurrir entre puntos.")}{""}</p>
  </Widget>;
}
