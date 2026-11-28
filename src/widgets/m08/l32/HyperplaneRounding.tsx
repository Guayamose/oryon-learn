import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, LineChart, RichText, useWidth, useNarrow, rng, num } from '@/widgets/kit';
import { gwMin, gwRatio, px } from './lib';

/*
  Interactivo 3 de m08-l32: el hiperplano aleatorio de Goemans-Williamson.
  Pregunta: ¿con qué probabilidad separa un hiperplano aleatorio dos vectores que forman un ángulo theta, y por qué
  eso garantiza 0.878 veces la cota de la SDP?
  A la izquierda, v_i y v_j en su plano. Un hiperplano aleatorio corta el plano en una recta por el origen cuya normal r
  tiene dirección uniforme; separa a los dos vectores si y solo si r cae en uno de los dos arcos sombreados, de longitud
  theta cada uno. A la derecha, la probabilidad theta / pi frente a lo que la arista aporta a la SDP, (1 - cos theta) / 2,
  y su cociente, cuyo mínimo es la constante alpha.
*/

const DEG = 180 / Math.PI;
const BLUE = 'var(--viz-1)';
const ORANGE = 'var(--viz-2)';
const MAG = 'var(--viz-5)';
/** 200 normales iniciales, fijas: el estado inicial ya muestra la frecuencia de separación. */
const INIT = (() => {
  const r = rng(2024);
  return Array.from({ length: 200 }, () => 2 * Math.PI * r.uniform());
})();

export default function HyperplaneRounding({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [thDeg, setThDeg] = useState(100);
  const [draws, setDraws] = useState<number[]>(INIT); // ángulos de las normales lanzadas (no dependen de theta)
  const [seed, setSeed] = useState(1);
  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);
  const narrow = useNarrow();

  const th = thDeg / DEG;
  const { alpha } = useMemo(() => gwMin(), []);

  const throwN = (k: number) => {
    const r = rng(seed * 7919 + draws.length);
    const add = Array.from({ length: k }, () => 2 * Math.PI * r.uniform());
    setDraws((d) => [...d, ...add].slice(-2000));
    setSeed((s) => s + 1);
  };
  const reset = () => {
    setThDeg(100);
    setDraws(INIT);
    setSeed(1);
  };

  // v_i y v_j simétricos respecto a la vertical
  const ai = Math.PI / 2 + th / 2;
  const aj = Math.PI / 2 - th / 2;
  const separates = (phi: number) => Math.sign(Math.cos(phi - ai)) !== Math.sign(Math.cos(phi - aj));
  const sepCount = draws.filter(separates).length;
  const last = draws.length ? draws[draws.length - 1] : 0.35;

  // ---------- panel geométrico ----------
  const size = narrow ? Math.min(W, 300) : Math.min(300, W * 0.46);
  const c = size / 2;
  const R = size * 0.34;
  const ring = size * 0.44;
  const P = (a: number, r: number) => [px(c + r * Math.cos(a)), px(c - r * Math.sin(a))] as const;
  const arc = (a0: number, a1: number, r: number) => {
    const [x0, y0] = P(a0, r);
    const [x1, y1] = P(a1, r);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return `M ${x0} ${y0} A ${px(r)} ${px(r)} 0 ${large} 0 ${x1} ${y1}`;
  };
  // normales que separan: las que caen entre las perpendiculares de v_i y v_j, en dos arcos opuestos de longitud theta
  const sepArc1 = arc(aj + Math.PI / 2, ai + Math.PI / 2, ring);
  const sepArc2 = arc(aj - Math.PI / 2, ai - Math.PI / 2, ring);
  const sideOf = (a: number) => (Math.cos(last - a) >= 0 ? BLUE : ORANGE);
  const [lx0, ly0] = P(last + Math.PI / 2, ring * 1.02);
  const [lx1, ly1] = P(last - Math.PI / 2, ring * 1.02);
  const [rx, ry] = P(last, R * 0.55);
  const [vix, viy] = P(ai, R);
  const [vjx, vjy] = P(aj, R);

  // ---------- curvas ----------
  const curves = useMemo(() => {
    const prob: [number, number][] = [];
    const sdp: [number, number][] = [];
    const rat: [number, number][] = [];
    for (let d = 2; d <= 180; d += 2) {
      const t = d / DEG;
      prob.push([d, t / Math.PI]);
      sdp.push([d, (1 - Math.cos(t)) / 2]);
      if (gwRatio(t) <= 1.6) rat.push([d, gwRatio(t)]);
    }
    return { prob, sdp, rat };
  }, []);

  const explain = en ? `With $\\theta = ${num(thDeg, 0)}°$ the hyperplane cuts the edge with probability $\\theta/\\pi = ${num(th / Math.PI, 3)}$, and the SDP counts it as $(1 - \\cos\\theta)/2 = ${num((1 - Math.cos(th)) / 2, 3)}$. The ratio is ${num(gwRatio(th), 3)}: ${gwRatio(th) < alpha + 0.0005 ? 'you are very close to the worst angle; obtaining the exact value requires minimization (an exercise).' : thDeg < 60 ? 'for small angles rounding easily wins (the SDP barely counts the edge).' : 'find the angle minimizing the ratio.'}` : `Con $\\theta = ${num(thDeg, 0)}°$ el hiperplano corta la arista con probabilidad $\\theta/\\pi = ${num(th / Math.PI, 3)}$, y la SDP la cuenta como $(1 - \\cos\\theta)/2 = ${num((1 - Math.cos(th)) / 2, 3)}$. El cociente es ${num(gwRatio(th), 3)}: ${gwRatio(th) < alpha + 0.0005 ? 'estás muy cerca del peor ángulo; para el valor exacto hace falta minimizar (es un ejercicio).' : thDeg < 60 ? 'para ángulos pequeños el redondeo gana de sobra (la SDP casi no cuenta la arista).' : 'busca el ángulo donde el cociente es mínimo.'}`;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Move $\\theta$ and draw hyperplanes. Separation frequency converges to $\\theta/\\pi$; find the angle minimizing the ratio." : "Mueve $\\theta$ y lanza hiperplanos. La frecuencia de separación converge a $\\theta/\\pi$; busca el ángulo que hace mínimo el cociente."}
      controls={
        <>
          <Slider label={en ? "Angle $\\theta$ between $\\vb{v}_i$ and $\\vb{v}_j$" : "Ángulo $\\theta$ entre $\\vb{v}_i$ y $\\vb{v}_j$"} value={thDeg} min={2} max={180} step={1} onChange={setThDeg} format={(v) => `${num(v, 0)}°`} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => throwN(1)}>{en ? 'Draw one' : 'Lanzar uno'}</Button>
            <Button onClick={() => throwN(200)}>{en ? 'Draw 200' : 'Lanzar 200'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\Pr[\\text{separate}] = \\theta/\\pi$" : "$\\Pr[\\text{separa}] = \\theta/\\pi$"} value={num(th / Math.PI, 4)} color={BLUE} />
          <Readout label={en ? "Observed frequency" : "Frecuencia observada"} value={draws.length ? `${num(sepCount / draws.length, 3)} (${draws.length})` : (en ? 'no draws' : 'sin lanzar')} />
          <Readout label={en ? "SDP contribution $(1-\\cos\\theta)/2$" : "Aporte a la SDP $(1-\\cos\\theta)/2$"} value={num((1 - Math.cos(th)) / 2, 4)} color={ORANGE} />
          <Readout label={en ? "Ratio" : "Cociente"} value={num(gwRatio(th), 4)} color={MAG} emphasis />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `${px(size)}px minmax(0, 1fr)`, gap: '0.75rem', alignItems: 'start' }}>
          <div style={{ minWidth: 0, display: 'flex', justifyContent: 'center' }}>
            <svg width={size} height={size} role="img" aria-label={en ? "Two unit vectors, the random hyperplane and the normal arcs that separate them" : "Dos vectores unitarios, el hiperplano aleatorio y los arcos de normales que los separan"}>
              <circle cx={c} cy={c} r={px(R)} fill="none" stroke="var(--viz-grid)" strokeWidth={1} />
              <path d={sepArc1} fill="none" stroke={MAG} strokeWidth={7} strokeOpacity={0.45} />
              <path d={sepArc2} fill="none" stroke={MAG} strokeWidth={7} strokeOpacity={0.45} />
              {draws.slice(-200).map((a, k) => {
                const [x0, y0] = P(a, ring - 7);
                const [x1, y1] = P(a, ring + 7);
                return <line key={k} x1={x0} y1={y0} x2={x1} y2={y1} stroke={separates(a) ? MAG : 'var(--ink-3)'} strokeWidth={1} strokeOpacity={0.6} />;
              })}
              {draws.length > 0 && (
                <>
                  <line x1={lx0} y1={ly0} x2={lx1} y2={ly1} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="6 4" />
                  <line x1={c} y1={c} x2={rx} y2={ry} stroke="var(--ink)" strokeWidth={1.4} />
                  <text x={rx} y={ry - 4} style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink)' }}>r</text>
                </>
              )}
              <line x1={c} y1={c} x2={vix} y2={viy} stroke={draws.length ? sideOf(ai) : BLUE} strokeWidth={3} />
              <line x1={c} y1={c} x2={vjx} y2={vjy} stroke={draws.length ? sideOf(aj) : BLUE} strokeWidth={3} />
              <circle cx={vix} cy={viy} r={4.5} fill={draws.length ? sideOf(ai) : BLUE} />
              <circle cx={vjx} cy={vjy} r={4.5} fill={draws.length ? sideOf(aj) : BLUE} />
              <text x={px(vix - 8)} y={px(viy - 8)} textAnchor="end" style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink)' }}>vᵢ</text>
              <text x={px(vjx + 8)} y={px(vjy - 8)} style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink)' }}>vⱼ</text>
            </svg>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>{en ? 'cut probability versus SDP contribution' : 'probabilidad de cortar frente a aporte a la SDP'}</div>
            <LineChart
              height={150}
              x={{ label: en ? 'θ (degrees)' : 'θ (grados)', domain: [0, 180] }}
              y={{ domain: [0, 1] }}
              marker={thDeg}
              hover={false}
              series={[
                { name: 'θ/π', points: curves.prob, color: BLUE },
                { name: '(1 − cos θ)/2', points: curves.sdp, color: ORANGE },
              ]}
            />
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '6px 0 2px' }}>{en ? 'ratio between the two' : 'cociente entre las dos'}</div>
            <LineChart
              height={130}
              x={{ label: en ? 'θ (degrees)' : 'θ (grados)', domain: [0, 180] }}
              y={{ domain: [0.8, 1.6] }}
              marker={thDeg}
              hover={false}
              series={[
                { name: en ? 'ratio' : 'cociente', points: curves.rat, color: MAG },
                { name: en ? 'α (minimum)' : 'α (el mínimo)', points: [[0, alpha], [180, alpha]], color: 'var(--ink-2)', dashed: true },
              ]}
            />
          </div>
        </div>
        <Legend
          items={[
            { label: en ? 'separating normals $\\vb{r}$ (two arcs of length $\\theta$)' : 'normales $\\vb{r}$ que separan (dos arcos de longitud $\\theta$)', color: MAG, kind: 'area' },
            { label: en ? 'positive side of hyperplane' : 'lado positivo del hiperplano', color: BLUE, kind: 'line' },
            { label: en ? 'negative side' : 'lado negativo', color: ORANGE, kind: 'line' },
          ]}
        />
        <div style={{ marginTop: '0.4rem', minHeight: '3.4em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
      </div>
    </Widget>
  );
}
