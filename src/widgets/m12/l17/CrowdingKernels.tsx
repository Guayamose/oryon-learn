import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend } from '@/widgets/kit';
import { useWidth, num, PanelTitle, SvgText, linearTicks, minus } from './lib';
import { ballPairDistances } from './data';

/*
  Interactivo 3 de m12-l17: el problema de aglomeración.
  Pregunta: ¿por qué un plano no puede reproducir las distancias moderadas de un espacio de dimensión alta, y qué cambia
  con un núcleo de colas pesadas?
  Modelo explícito:
   A. 20 000 pares de puntos uniformes en la bola unidad de dimensión D (muestreo con rng; dirección gaussiana normalizada y
      radio U^{1/D}), frente a 20 000 pares en el disco unidad (D = 2). Se dibuja la densidad de la distancia entre pares.
   B. Núcleos de similitud en la incrustación: gaussiano exp(−d²/2) y de Student con ν grados de libertad,
      (1 + d²/ν)^{−(ν+1)/2}, como funciones de la distancia d en 2D.
   C. Equilibrio de un par: si p_ij ∝ exp(−d_h²/(2σ²)) y se exige que la similitud de salida sea proporcional a p_ij, con la
      constante fijada para que d_h = σ caiga en d = 1, la distancia pedida en 2D es d_l(d_h) = d_h con el núcleo gaussiano y
      d_l = sqrt(ν[(k_ν(1)^{−1} e^{(d_h²−1)/2})^{2/(ν+1)} − 1]) con el de Student, donde k_ν(1) = (1 + 1/ν)^{−(ν+1)/2}.
      No es una solución de t-SNE (la constante real depende de todos los pares), sino la lectura par a par de q_ij = p_ij.
*/

const M = 20000;
const NB = 40;

function histogram(d: Float64Array, hi: number): number[] {
  const h = new Array(NB).fill(0);
  for (const v of d) {
    const b = Math.min(NB - 1, Math.floor((v / hi) * NB));
    h[b] += 1;
  }
  const bw = hi / NB;
  return h.map((c) => c / (d.length * bw));
}
function median(d: Float64Array): number {
  const a = Array.from(d).sort((x, y) => x - y);
  return a[a.length >> 1];
}

const gauss = (d: number) => Math.exp(-0.5 * d * d);
const student = (d: number, nu: number) => Math.pow(1 + (d * d) / nu, -(nu + 1) / 2);
function dlStudent(dh: number, nu: number): number {
  const k1 = Math.pow(1 + 1 / nu, -(nu + 1) / 2);
  const inner = Math.pow(Math.exp((dh * dh - 1) / 2) / k1, 2 / (nu + 1)) - 1;
  return Math.sqrt(Math.max(0, nu * inner));
}

export default function CrowdingKernels({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ref, w] = useWidth<HTMLDivElement>(700, 280);
  const [D, setD] = useState(10);
  const [logNu, setLogNu] = useState(0);
  const [logY, setLogY] = useState(true);
  const nu = Math.pow(10, logNu);

  const W = Math.max(280, w);
  const cols = W >= 780 ? 3 : W >= 520 ? 2 : 1;
  const gap = 12;
  const pw = Math.floor((W - gap * (cols - 1)) / cols);
  const ph = Math.round(Math.min(250, Math.max(190, pw * 0.72)));

  const stats = useMemo(() => {
    const dD = ballPairDistances(D, M, 100 + D);
    const d2 = ballPairDistances(2, M, 7);
    return { hD: histogram(dD, 2), h2: histogram(d2, 2), mD: median(dD), m2: median(d2) };
  }, [D]);

  const mL = 38;
  const mB = 36;
  const mT = 8;
  const mR = 8;
  const px = (v: number, lo: number, hi: number) => Math.round((mL + ((v - lo) / (hi - lo)) * (pw - mL - mR)) * 100) / 100;
  const py = (v: number, lo: number, hi: number) => Math.round((ph - mB - ((v - lo) / (hi - lo)) * (ph - mB - mT)) * 100) / 100;

  // A: histograma
  const hmax = Math.max(...stats.hD, ...stats.h2) * 1.08;
  const stepPath = (h: number[]) => {
    let d = `M${px(0, 0, 2)},${py(0, 0, hmax)}`;
    h.forEach((v, b) => {
      d += `L${px((b * 2) / NB, 0, 2)},${py(v, 0, hmax)}L${px(((b + 1) * 2) / NB, 0, 2)},${py(v, 0, hmax)}`;
    });
    return d + `L${px(2, 0, 2)},${py(0, 0, hmax)}`;
  };
  const tx = linearTicks(0, 2, 4);
  const hy = linearTicks(0, hmax, 3);

  // B: núcleos
  const dmax = 6;
  const gridD = Array.from({ length: 121 }, (_, i) => (i / 120) * dmax);
  const LOGLO = -6;
  const yB = (v: number) => (logY ? py(Math.log10(Math.max(v, 1e-12)), LOGLO, 0) : py(v, 0, 1));
  const lineB = (f: (d: number) => number) => gridD.map((d, i) => `${i ? 'L' : 'M'}${px(d, 0, dmax)},${yB(f(d))}`).join('');
  const yTicksB = logY ? [0, -2, -4, -6].map((e) => ({ v: e, label: e === 0 ? '1' : `10${'⁻' + String(-e).replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])}`, y: py(e, LOGLO, 0) })) : [0, 0.5, 1].map((v) => ({ v, label: String(v), y: py(v, 0, 1) }));

  // C: distancia pedida
  const dhMax = 4;
  const dlLo = -0.5;
  const dlHi = 3;
  const gridH = Array.from({ length: 81 }, (_, i) => 0.32 + (i / 80) * (dhMax - 0.32));
  const yC = (v: number) => py(Math.log10(Math.min(Math.max(v, 10 ** dlLo), 10 ** dlHi)), dlLo, dlHi);
  const lineC = (f: (d: number) => number) => gridH.map((d, i) => `${i ? 'L' : 'M'}${px(d, 0, dhMax)},${yC(f(d))}`).join('');
  const dlAt3 = dlStudent(3, nu);
  const fmtBig = (v: number) => (v >= 1000 ? `${num(v / 1000, 1)}·10³` : num(v, v < 10 ? 2 : 0));

  const axisText = { weight: 500, size: 10.5 } as const;

  return (
    <Widget
      onReset={() => {
        setD(10);
        setLogNu(0);
        setLogY(true);
      }}
      hint={en ? "Increase dimension: pairwise distances concentrate. Then lower $\\nu$ and see how the heavy-tailed kernel turns tiny affinities into large distances." : "Sube la dimensión: las distancias entre pares se concentran. Después baja $\\nu$ y mira cómo el núcleo de colas pesadas convierte afinidades diminutas en distancias grandes."}
      controls={
        <>
          <Slider label={en ? "Dimension $D$ de la bola" : "Dimensión $D$ de la bola"} value={D} min={2} max={30} step={1} onChange={setD} format={(v) => String(v)} />
          <Slider label={en ? "Degrees of freedom $\\nu$ of Student kernel" : "Grados de libertad $\\nu$ del núcleo de Student"} value={logNu} min={-0.5} max={1.5} step={0.01} onChange={setLogNu} format={(v) => num(Math.pow(10, v), 2)} />
          <Toggle label={en ? "Logarithmic vertical scale in the central figure" : "Escala logarítmica en el eje vertical de la figura central"} checked={logY} onChange={setLogY} />
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? "Median pairwise distance" : "Distancia mediana entre pares"}, $D = ${D}$`} value={`${num(stats.mD, 2)} R`} color="var(--viz-1)" />
          <Readout label={en ? "Median pairwise distance, 2D" : "Distancia mediana entre pares, 2D"} value={`${num(stats.m2, 2)} R`} color="var(--viz-4)" />
          <Readout label={`${en ? "With" : "Con"} $\\nu = ${num(nu, 2)}$, ${en ? "a pair at" : "un par a"} $3\\sigma$ ${en ? "requires in 2D" : "pide en 2D"}`} value={`${fmtBig(dlAt3)}`} emphasis />
          <Readout label={en ? "With Gaussian kernel, the same pair requires" : "Con núcleo gaussiano, el mismo par pide"} value="3" />
        </>
      }
      layout="bottom"
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap }}>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={en ? "Distance between two uniform points in a ball" : "Distancia entre dos puntos uniformes en una bola"} />
          <svg viewBox={`0 0 ${pw} ${ph}`} width={pw} height={ph} role="img" aria-label={en ? "Density of pairwise distances in dimension D and in 2D" : "Densidad de la distancia entre pares en dimensión D y en 2D"} style={{ display: 'block', maxWidth: '100%' }}>
            {hy.map((t) => (
              <g key={t.v}>
                <line x1={mL} x2={pw - mR} y1={py(t.v, 0, hmax)} y2={py(t.v, 0, hmax)} stroke="var(--viz-grid)" />
                <SvgText x={mL - 5} y={py(t.v, 0, hmax) + 3.5} anchor="end" {...axisText}>{t.label}</SvgText>
              </g>
            ))}
            {tx.map((t) => (
              <SvgText key={t.v} x={px(t.v, 0, 2)} y={ph - mB + 14} anchor="middle" {...axisText}>{t.label}</SvgText>
            ))}
            <SvgText x={pw - mR} y={ph - 2} anchor="end" {...axisText}>{en ? "distance / R" : "distancia / R"}</SvgText>
            <path d={stepPath(stats.hD)} fill="var(--viz-1)" fillOpacity={0.22} stroke="var(--viz-1)" strokeWidth={1.6} />
            <path d={stepPath(stats.h2)} fill="none" stroke="var(--viz-4)" strokeWidth={2} strokeDasharray="5 3" />
            <line x1={px(stats.mD, 0, 2)} x2={px(stats.mD, 0, 2)} y1={py(0, 0, hmax)} y2={mT} stroke="var(--viz-1)" strokeDasharray="2 3" />
            <line x1={px(stats.m2, 0, 2)} x2={px(stats.m2, 0, 2)} y1={py(0, 0, hmax)} y2={mT} stroke="var(--viz-4)" strokeDasharray="2 3" />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={en ? "Output similarity versus 2D distance" : "Similitud de salida frente a la distancia en 2D"} />
          <svg viewBox={`0 0 ${pw} ${ph}`} width={pw} height={ph} role="img" aria-label={en ? "Gaussian and Student kernels" : "Núcleo gaussiano y núcleo de Student"} style={{ display: 'block', maxWidth: '100%' }}>
            {yTicksB.map((t) => (
              <g key={t.label}>
                <line x1={mL} x2={pw - mR} y1={t.y} y2={t.y} stroke="var(--viz-grid)" />
                <SvgText x={mL - 5} y={t.y + 3.5} anchor="end" {...axisText}>{t.label}</SvgText>
              </g>
            ))}
            {[0, 2, 4, 6].map((v) => (
              <SvgText key={v} x={px(v, 0, dmax)} y={ph - mB + 14} anchor="middle" {...axisText}>{String(v)}</SvgText>
            ))}
            <SvgText x={pw - mR} y={ph - 2} anchor="end" {...axisText}>{en ? "distance d in 2D" : "distancia d en 2D"}</SvgText>
            <clipPath id="l17-crowding-clip-b">
              <rect x={mL} y={mT - 2} width={pw - mL - mR} height={ph - mB - mT + 2} />
            </clipPath>
            <g clipPath="url(#l17-crowding-clip-b)">
              <path d={lineB(gauss)} fill="none" stroke="var(--viz-3)" strokeWidth={2} />
              <path d={lineB((d) => student(d, 1))} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 3" />
              <path d={lineB((d) => student(d, nu))} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
            </g>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={en ? "2D distance required by a pair at $d_h$ (in units of $\\sigma$)" : "Distancia en 2D que pide un par a $d_h$ (en unidades de $\\sigma$)"} />
          <svg viewBox={`0 0 ${pw} ${ph}`} width={pw} height={ph} role="img" aria-label={en ? "Required 2D pair distance versus high-dimensional distance" : "Distancia en 2D pedida por un par según su distancia en alta dimensión"} style={{ display: 'block', maxWidth: '100%' }}>
            {[-0.5, 0, 1, 2, 3].map((e) => (
              <g key={e}>
                <line x1={mL} x2={pw - mR} y1={py(e, dlLo, dlHi)} y2={py(e, dlLo, dlHi)} stroke="var(--viz-grid)" />
                <SvgText x={mL - 5} y={py(e, dlLo, dlHi) + 3.5} anchor="end" {...axisText}>{e === -0.5 ? '0.3' : minus(String(10 ** e))}</SvgText>
              </g>
            ))}
            {[0, 1, 2, 3, 4].map((v) => (
              <SvgText key={v} x={px(v, 0, dhMax)} y={ph - mB + 14} anchor="middle" {...axisText}>{String(v)}</SvgText>
            ))}
            <SvgText x={pw - mR} y={ph - 2} anchor="end" {...axisText}>dₕ / σ</SvgText>
            <path d={lineC((d) => d)} fill="none" stroke="var(--viz-3)" strokeWidth={2} />
            <path d={lineC((d) => dlStudent(d, 1))} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 3" />
            <path d={lineC((d) => dlStudent(d, nu))} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
            <circle cx={px(1, 0, dhMax)} cy={yC(1)} r={3.5} fill="var(--viz-2)" stroke="var(--viz-surface)" />
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? 'dimension-$D$ ball (histogram)' : 'bola de dimensión $D$ (histograma)'), color: 'var(--viz-1)', kind: 'area' },
          { label: (en ? 'disk (2D)' : 'disco (2D)'), color: 'var(--viz-4)', kind: 'dash' },
          { label: (en ? 'Gaussian kernel' : 'núcleo gaussiano'), color: 'var(--viz-3)', kind: 'line' },
          { label: (en ? 'Student with chosen $\\nu$' : 'Student con $\\nu$ elegido'), color: 'var(--viz-1)', kind: 'line' },
          { label: (en ? 'Student with $\\nu = 1$ (t-SNE)' : 'Student con $\\nu = 1$ (t-SNE)'), color: 'var(--ink-2)', kind: 'dash' },
          { label: (en ? 'reference: $d_h = \\sigma$ requires $d = 1$' : 'referencia: $d_h = \\sigma$ pide $d = 1$'), color: 'var(--viz-2)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
