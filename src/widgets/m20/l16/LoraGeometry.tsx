import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Line } from '@react-three/drei';
import { Legend, Slider, Widget, num, useThemeTokens } from '@/widgets/kit';
import { Scene3D } from '@/widgets/kit/Scene3D';

type Vec = [number, number, number];
const initialA: Vec = [1, 0, 0];
const initialB: Vec = [0, 0, 0];
const dot = (x: Vec, y: Vec) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
const length = (x: Vec) => Math.sqrt(dot(x, x));
const format = (x: Vec) => `(${x.map(v => num(v, 1)).join('; ')})`;
const vertices: Vec[] = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => [x, y, z] as Vec)));
const edges = vertices.flatMap((v, i) => vertices.flatMap((w, j) => j > i && v.filter((x, k) => x !== w[k]).length === 1 ? [[i, j] as [number, number]] : []));

function Cubes({ a, b, scale }: { a: Vec; b: Vec; scale: number }) {
  const theme = useThemeTokens();
  const transformed = vertices.map(x => {
    const k = scale * dot(a, x);
    return [x[0] + k * b[0], x[1] + k * b[1], x[2] + k * b[2]] as Vec;
  });
  return <>
    {edges.map(([i, j]) => <Line key={`base-${i}-${j}`} points={[vertices[i], vertices[j]]} color={theme.viz[1]} lineWidth={1.5} transparent opacity={0.65} />)}
    {edges.map(([i, j]) => <Line key={`adapted-${i}-${j}`} points={[transformed[i], transformed[j]]} color={theme.viz[0]} lineWidth={2.5} />)}
    {vertices.map((v, i) => <Line key={`difference-${i}`} points={[v, transformed[i]]} color={theme.viz[2]} lineWidth={1.2} transparent opacity={0.75} />)}
  </>;
}

export default function LoraGeometry({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [a, setA] = useState<Vec>(initialA), [b, setB] = useState<Vec>(initialB), [scale, setScale] = useState(1);
  const set = (old: Vec, index: number, value: number, setter: (v: Vec) => void) => setter(old.map((v, i) => i === index ? value : v) as Vec);
  const singular = Math.abs(scale) * length(a) * length(b);
  return <Widget locale={locale} layout="bottom" hint={tr("Mueve los componentes de a y b. Gira la escena para distinguir la deformación.")} onReset={() => { setA(initialA); setB(initialB); setScale(1); }}
    controls={<>{([0, 1, 2] as const).map(i => <Slider key={`a${i}`} label={`a${i + 1}`} min={-1} max={1} step={0.1} value={a[i]} onChange={v => set(a, i, v, setA)} />)}
      {([0, 1, 2] as const).map(i => <Slider key={`b${i}`} label={`b${i + 1}`} min={-1} max={1} step={0.1} value={b[i]} onChange={v => set(b, i, v, setB)} />)}
      <Slider label={tr("Escala α/r")} min={0} max={1} step={0.1} value={scale} onChange={setScale} /></>}
    readouts={<><div><span>{""}{tr("Dirección de entrada a")}{""}</span><br/><strong>{format(a)}</strong></div><div><span>{""}{tr("Dirección de salida b")}{""}</span><br/><strong>{format(b)}</strong></div><div><span>{""}{tr("Único valor singular posible")}{""}</span><br/><strong>{num(singular, 3)}</strong></div></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Aquí W es la identidad, r = 1 y ΔW = (α/r)baᵀ. El segmento que une cada vértice con su imagen es paralelo a b; su longitud con signo depende de aᵀx.")}{""}</p>
    <Scene3D height={360} extent={4} camera={[10, -12, 8]} ariaLabel={tr("Cubo original y cubo transformado por una actualización de rango uno")}><Cubes a={a} b={b} scale={scale} /></Scene3D>
    <Legend items={[{ label: 'W x', color: 'var(--viz-2)' }, { label: '(W + ΔW)x', color: 'var(--viz-1)' }, { label: 'ΔW x', color: 'var(--viz-3)' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Si a o b es cero, o la escala es cero, el rango es 0; en otro caso es 1. Cualquier vector ortogonal a a permanece inalterado. El ejemplo inicial usa b = 0, como la inicialización que conserva el modelo base.")}{""}</p>
  </Widget>;
}
