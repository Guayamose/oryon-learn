import { useMemo, useState } from 'react';
import { Readout, Slider, Widget, num, pct, r2, useNarrow } from '@/widgets/kit';

const V = 128, D = 64;

export default function AdaptiveSoftmaxClusters() {
  const [first, setFirst] = useState(24), [second, setSecond] = useState(80), [exponent, setExponent] = useState(1);
  const [d1, setD1] = useState(16), [d2, setD2] = useState(4);
  const width = useNarrow() ? 360 : 520;
  const right = width - 20;
  const x = (index: number) => r2(30 + (right - 30) * index / (V - 1));
  const m = useMemo(() => {
    const weights = Array.from({ length: V }, (_, i) => 1 / (i + 1) ** exponent);
    const total = weights.reduce((a, b) => a + b, 0);
    const probs = weights.map(w => w / total);
    const p0 = probs.slice(0, first).reduce((a, b) => a + b, 0);
    const p1 = probs.slice(first, second).reduce((a, b) => a + b, 0);
    const p2 = probs.slice(second).reduce((a, b) => a + b, 0);
    const head = (first + 2) * D;
    const tail1 = D * d1 + (second - first) * d1;
    const tail2 = D * d2 + (V - second) * d2;
    let sum = 0;
    const cumulative = probs.map(p => { sum += p; return sum; });
    return { p0, p1, p2, head, tail1, tail2, expected: head + p1 * tail1 + p2 * tail2, cumulative };
  }, [first, second, exponent, d1, d2]);
  const full = V * D;
  return <Widget layout="bottom" ariaLabel="Coste esperado de softmax adaptativa" onReset={() => { setFirst(24); setSecond(80); setExponent(1); setD1(16); setD2(4); }}
    hint="Mueve los cortes y observa cuánto tráfico llega a cada cola y cuánto cuesta cada ruta."
    controls={<>
      <Slider label="Palabras frecuentes en la cabeza" min={8} max={64} step={8} value={first} onChange={setFirst} />
      <Slider label="Último rango de la primera cola" min={72} max={120} step={8} value={second} onChange={setSecond} />
      <Slider label="Exponente del modelo de frecuencias" min={.5} max={1.5} step={.1} value={exponent} onChange={setExponent} />
      <Slider label="Dimensión de la primera cola" min={4} max={32} step={4} value={d1} onChange={setD1} />
      <Slider label="Dimensión de la segunda cola" min={4} max={32} step={4} value={d2} onChange={setD2} />
    </>}
    readouts={<><Readout label="Probabilidad cabeza" value={pct(m.p0)} /><Readout label="Cola 1 / cola 2" value={`${pct(m.p1)} / ${pct(m.p2)}`} /><Readout label="MAC esperados" value={num(m.expected, 1)} /><Readout label="MAC softmax completa" value={num(full, 0)} /></>}>
    <svg viewBox={`0 0 ${width} 180`} role="img" aria-label="Masa de probabilidad acumulada por rango" style={{ width: '100%', height: 'auto' }}>
      <line x1="30" y1="150" x2={right} y2="150" stroke="var(--line)" /><line x1="30" y1="15" x2="30" y2="150" stroke="var(--line)" />
      <polyline fill="none" stroke="var(--viz-1)" strokeWidth="3" points={m.cumulative.map((p, i) => `${x(i)},${r2(150 - 130 * p)}`).join(' ')} />
      {[first, second].map(cut => <line key={cut} x1={x(cut - 1)} x2={x(cut - 1)} y1="15" y2="150" stroke="var(--viz-2)" strokeDasharray="5 4" />)}
      <text x="30" y="170" fill="var(--ink-2)" fontSize="12">rango 1</text><text x={right} y="170" textAnchor="end" fill="var(--ink-2)" fontSize="12">rango 128</text><text x="34" y="15" fill="var(--ink-2)" fontSize="12">masa acumulada</text>
    </svg>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Modelo explícito: 128 palabras con frecuencia proporcional a rango elevado a −{num(exponent, 1)}. La cabeza tiene {first} palabras y dos selectores; las colas usan dimensiones {d1} y {d2}. Las masas son del modelo, no de un corpus medido.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Por token: cabeza {num(m.head, 0)} MAC; si se visita, primera cola {num(m.tail1, 0)} y segunda cola {num(m.tail2, 0)} MAC adicionales. Se cuentan productos matriz-vector y proyección, sin sesgos ni coste de normalización. La inferencia completa de las 128 probabilidades no tiene este coste esperado de una sola etiqueta.</p>
  </Widget>;
}
