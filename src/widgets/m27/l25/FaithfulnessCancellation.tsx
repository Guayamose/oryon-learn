import { useMemo, useState } from 'react';
import { Button, Readout, Segmented, Slider, Widget, num, r2, rng, useWidth } from '@/widgets/kit';

// Aproximación de la función de distribución normal estándar.
function phi(x: number) {
  const z = Math.abs(x), t = 1 / (1 + 0.2316419 * z);
  const tail = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) *
    (0.319381530 * t - 0.356563782 * t ** 2 + 1.781477937 * t ** 3 - 1.821255978 * t ** 4 + 1.330274429 * t ** 5);
  return x >= 0 ? 1 - tail : tail;
}

export function cancellationStats(b: number, n: number) {
  const slope = b + 1;
  const rho = slope / Math.sqrt(slope * slope + 2);
  const delta = Math.sqrt(n - 3) * Math.atanh(rho);
  // Aproximación de Fisher bajo la alternativa, no potencia exacta finita.
  const power = 1 - phi(1.95996398454 - delta) + phi(-1.95996398454 - delta);
  return { slope, rho, power };
}

export default function FaithfulnessCancellation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [b, setB] = useState(-1), [n, setN] = useState(200), [seed, setSeed] = useState(2725);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const sample = useMemo(() => {
    const random = rng(seed);
    return Array.from({ length: n }, () => {
      const x = random.normal(), um = random.normal(), uy = random.normal();
      return { x, m: x + um, uy };
    });
  }, [n, seed]);
  const data = sample.map(v => ({ x: v.x, y: b * v.x + v.m + v.uy }));
  const mx = data.reduce((s, v) => s + v.x, 0) / n, my = data.reduce((s, v) => s + v.y, 0) / n;
  const sxx = data.reduce((s, v) => s + (v.x - mx) ** 2, 0);
  const syy = data.reduce((s, v) => s + (v.y - my) ** 2, 0);
  const sxy = data.reduce((s, v) => s + (v.x - mx) * (v.y - my), 0);
  const r = sxy / Math.sqrt(sxx * syy);
  const z = Math.sqrt(n - 3) * Math.atanh(Math.max(-0.999999, Math.min(0.999999, r)));
  const p = 2 * (1 - phi(Math.abs(z)));
  const exact = cancellationStats(b, n);
  const left = 44, right = width - 16, top = 14, bottom = 215;
  const limit = Math.max(4, Math.ceil(Math.max(...data.map(v => Math.max(Math.abs(v.x), Math.abs(v.y))))));
  const sx = (v: number) => left + (v + limit) / (2 * limit) * (right - left);
  const sy = (v: number) => bottom - (v + limit) / (2 * limit) * (bottom - top);
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };
  return <Widget locale={locale} layout="bottom" onReset={() => { setB(-1); setN(200); setSeed(2725); }}
    hint={en ? "Change the direct effect and sample size; compare population correlation, sample and power." : "Modifica el efecto directo y el tamaño de muestra; compara correlación poblacional, muestra y potencia."}
    controls={<>
      <Slider label={en ? "Direct effect b" : "Efecto directo b"} min={-1.6} max={-0.4} step={0.05} value={b} onChange={setB} />
      <Segmented label={en ? "Observations" : "Observaciones"} value={String(n)} onChange={value => setN(Number(value))} options={[50, 200, 1000, 5000].map(value => ({ value: String(value), label: String(value) }))} />
      <Button onClick={() => setSeed(s => s + 1)}>{en ? 'New sample' : 'Nueva muestra'}</Button>
    </>}
    readouts={<>
      <Readout label={en ? "Total effect b+1" : "Efecto total b+1"} value={num(exact.slope, 2)} emphasis />
      <Readout label={en ? "Population ρ" : "ρ poblacional"} value={num(exact.rho, 3)} />
      <Readout label={en ? "Sample r" : "r muestral"} value={num(r, 3)} />
      <Readout label={en ? "Approximate Fisher p" : "p Fisher aproximado"} value={num(p, 4)} />
      <Readout label={en ? "Approximate power" : "Potencia aproximada"} value={num(100 * exact.power, 1) + ' %'} />
    </>}>
    <p style={paragraph}>{en ? "Known model: X=Uₓ, M=X+Uₘ, Y=bX+M+Uᵧ. All three noises are independent standard normals. The arrows X→Y and X→M→Y exist when b≠0; their effects sum to b+1." : "Modelo conocido: X=Uₓ, M=X+Uₘ, Y=bX+M+Uᵧ. Los tres ruidos son normales estándar independientes. Las flechas X→Y y X→M→Y existen si b≠0; sus efectos se suman en b+1."}</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height="247" viewBox={'0 0 ' + width + ' 247'} role="img" aria-label={en ? "Scatter of X and Y and population conditional mean line" : "Dispersión de X e Y y recta de media condicional poblacional"}>
        <line x1={r2(sx(0))} x2={r2(sx(0))} y1={top} y2={bottom} stroke="var(--viz-grid)" />
        <line x1={left} x2={right} y1={r2(sy(0))} y2={r2(sy(0))} stroke="var(--viz-grid)" />
        {data.slice(0, 300).map((v, i) => <circle key={i} cx={r2(sx(v.x))} cy={r2(sy(v.y))} r="2.5" fill="var(--viz-1)" opacity=".9" />)}
        <line x1={r2(sx(-limit))} y1={r2(sy(-limit * exact.slope))} x2={r2(sx(limit))} y2={r2(sy(limit * exact.slope))} stroke="var(--viz-2)" strokeWidth="2.5" />
        <text x={left} y="234" fill="var(--viz-text)" fontSize="11">{'−' + limit}</text>
        <text x={right} y="234" textAnchor="end" fill="var(--viz-text)" fontSize="11">{'X: ' + limit}</text>
        <text x="5" y="24" fill="var(--viz-text)" fontSize="11">{'Y: ' + limit}</text>
        <text x="5" y={bottom} fill="var(--viz-text)" fontSize="11">{'−' + limit}</text>
      </svg>
    </div>
    <p style={paragraph}>{en ? <>Points: up to the first 300 observations; readouts use all {n}. The orange line is E[Y|X]=(b+1)X, calculated from the model rather than fitted to the sample. The seed is {seed}.</> : <>Puntos: hasta las primeras 300 observaciones; las lecturas usan las {n}. La recta naranja es E[Y|X]=(b+1)X, calculada con el modelo y no ajustada a la muestra. La semilla es {seed}.</>}</p>
    <p style={paragraph}>{en ? "When b=−1, Y=Uₘ+Uᵧ and X is independent of Y although the DAG has two causal paths. An oracle PC removes X−Y: the distribution is unfaithful. In a particular sample the test may reject even under that null or miss a small dependence. Displayed power uses Fisher’s normal approximation with α=0.05; it is neither a finite-sample guarantee nor universal for other models." : "Cuando b=−1, Y=Uₘ+Uᵧ y X es independiente de Y aunque el DAG contiene dos caminos causales. Un PC con oráculo elimina X−Y: la distribución no es fiel. En una muestra concreta, el test puede rechazar incluso en esa nula o no detectar una dependencia pequeña. La potencia mostrada usa la aproximación normal de Fisher con α=0,05; no es una garantía finita ni un cálculo universal para otros modelos."}</p>
  </Widget>;
}
