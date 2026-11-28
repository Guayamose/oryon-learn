import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2, type Vec3 } from '@/widgets/kit';

const LEVELS = [8, 5, 5] as const;
const initial: Vec3 = [1.2, -0.6, 0.35];
const lattice: Vec3[] = [];
for (let x = -4; x <= 3; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) lattice.push([x / 4, y / 2, z / 2]);

/** Acotación de la implementación del apéndice A.1 de Mentzer et al., ε=10⁻³. */
function bound(value: number, levels: number) {
  const half = (levels - 1) * (1 - 0.001) / 2;
  const offset = levels % 2 === 0 ? 0.5 : 0;
  const shift = Math.tan(offset / half);
  return half * Math.tanh(value + shift) - offset;
}

function roundEven(value: number) {
  const lo = Math.floor(value);
  const frac = value - lo;
  return frac === 0.5 ? (lo % 2 === 0 ? lo : lo + 1) : Math.floor(value + 0.5);
}

export default function FsqGrid({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [value, setValue] = useState<Vec3>(initial);
  const [angle, setAngle] = useState(35);
  const bounded = LEVELS.map((levels, i) => bound(value[i], levels));
  // Como jnp.round, los empates se redondean al entero par.
  const code = bounded.map((v, i) => Math.max(-Math.floor(LEVELS[i] / 2), Math.min(Math.ceil(LEVELS[i] / 2) - 1, roundEven(v))));
  const continuous = bounded.map((v, i) => v / Math.floor(LEVELS[i] / 2)) as Vec3;
  const quantized = code.map((v, i) => v / Math.floor(LEVELS[i] / 2)) as Vec3;
  const index = code[0] + 4 + 8 * (code[1] + 2) + 40 * (code[2] + 2);
  const update = (i: number, v: number) => setValue((prev) => prev.map((x, j) => i === j ? v : x) as Vec3);
  // Proyección ortográfica de la rejilla 3D: conserva la profundidad para ordenar los puntos.
  const radians = angle * Math.PI / 180;
  const project = ([x, y, z]: Vec3) => {
    const horizontal = x * Math.cos(radians) - y * Math.sin(radians);
    const depth = x * Math.sin(radians) + y * Math.cos(radians);
    return { x: r2(200 + 100 * horizontal), y: r2(170 - 100 * z + 35 * depth), depth };
  };
  const plotted = lattice.map((point) => project(point)).sort((a, b) => a.depth - b.depth);
  const from = project(continuous), to = project(quantized), origin = project([0, 0, 0]);
  const axes = [project([1.2, 0, 0]), project([0, 1.2, 0]), project([0, 0, 1.2])];
  return <Widget locale={locale} layout="bottom" hint={tr("Mueve los tres valores y gira la rejilla. El punto acotado se redondea al código resaltado.")} onReset={() => { setValue(initial); setAngle(35); }}
    controls={<>
      {[tr("Primera coordenada"), tr("Segunda coordenada"), tr("Tercera coordenada")].map((label, i) => <Slider key={label} label={label} value={value[i]} min={-3.5} max={3.5} step={0.05} onChange={(v) => update(i, v)} />)}
      <Slider label={tr("Giro de la rejilla")} value={angle} min={-180} max={180} step={1} onChange={setAngle} format={(v) => `${v}°`} />
    </>}
    readouts={<>
      <Readout label={tr("Niveles por eje")} value="8 × 5 × 5" />
      <Readout label={tr("Códigos posibles")} value="200" emphasis />
      <Readout label={tr("Código entero")} value={`(${code.join(', ')})`} />
      <Readout label={tr("Índice entre 0 y 199")} value={String(index)} />
      <Readout label={tr("Código normalizado")} value={`(${quantized.map((v) => num(v, 2)).join(', ')})`} />
    </>}>
    <Legend items={[
      { label: tr("Rejilla de códigos"), color: 'var(--viz-1)', kind: 'dot' },
      { label: tr("Punto continuo acotado"), color: 'var(--viz-3)', kind: 'dot' },
      { label: tr("Código elegido"), color: 'var(--viz-2)', kind: 'dot' },
    ]} />
    <svg viewBox="0 0 400 340" role="img" aria-label={tr("Proyección girable de la rejilla 3D de 200 códigos")} style={{ display: 'block', width: '100%', maxWidth: 460, margin: '0 auto' }}>
      {axes.map((p, i) => <g key={i}>
        <line x1={origin.x} y1={origin.y} x2={p.x} y2={p.y} stroke="var(--ink-3)" strokeWidth="1" />
        <text x={p.x + 5} y={p.y - 5} fill="var(--ink-2)" fontSize="12">{['x', 'y', 'z'][i]}</text>
      </g>)}
      {plotted.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="3" fill="var(--viz-1)" opacity="0.8" />)}
      <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="var(--ink)" strokeWidth="2" />
      <circle cx={from.x} cy={from.y} r="7" fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth="1.5" />
      <circle cx={to.x} cy={to.y} r="7" fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth="1.5" />
    </svg>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      {"\n      "}{tr("La figura muestra la salida continua tras acotar cada componente con tanh, no la entrada sin acotar. Después se redondea cada componente y se normaliza por ⌊L/2⌋. Para L = 8 los enteros posibles son −4, …, 3; para L = 5 son −2, …, 2. El desplazamiento asimétrico de la primera coordenada asegura ocho niveles, no nueve.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      {"\n      "}{tr("El índice usa bases mixtas: (c₁ + 4) + 8(c₂ + 2) + 40(c₃ + 2). Los 200 códigos son posibles, pero no tienen por qué utilizarse con la misma frecuencia cuando se entrena un codificador. El redondeo resuelve empates hacia el entero par, como en la implementación del artículo; el estimador straight-through se aplica durante el entrenamiento, no cambia este resultado directo.")}{"\n    "}</p>
  </Widget>;
}
