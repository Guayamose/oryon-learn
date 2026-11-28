import { useMemo, useState } from 'react';
import { Button, Legend, Plot, Readout, Slider, Widget, num, r2, rng, usePlot } from '@/widgets/kit';

const N = 120, DF = N - 2, CRITICAL = 3.9214781812406447, BETA_TRUE = 1;
const WINDOW = 6, MAX_F = 10;
type Region = { kind: 'bounded' | 'rays' | 'all' | 'empty' | 'lower' | 'upper' | 'point'; roots: number[] };

/** Resuelve a b² + b b + c ≤ 0 sin sustituir la recta real por una malla. */
export function quadraticRegion(a: number, b: number, c: number): Region {
  if (a === 0) {
    if (b === 0) return { kind: c <= 0 ? 'all' : 'empty', roots: [] };
    return { kind: b > 0 ? 'lower' : 'upper', roots: [-c / b] };
  }
  const disc = b * b - 4 * a * c;
  if (disc < 0) return { kind: a < 0 ? 'all' : 'empty', roots: [] };
  if (disc === 0) return { kind: a < 0 ? 'all' : 'point', roots: a < 0 ? [] : [-b / (2 * a)] };
  const rootDisc = Math.sqrt(disc);
  const stable = -.5 * (b + (b >= 0 ? rootDisc : -rootDisc));
  const roots = [stable / a, c / stable].sort((x, y) => x - y);
  return { kind: a > 0 ? 'bounded' : 'rays', roots };
}

export function andersonRubin(seed: number, strength: number) {
  const random = rng(seed), z: number[] = [], x: number[] = [], y: number[] = [];
  for (let i = 0; i < N; i++) {
    const zi = random.normal(), v = random.normal(), e = random.normal();
    const u = .65 * v + Math.sqrt(1 - .65 ** 2) * e;
    const xi = strength * zi + v;
    z.push(zi); x.push(xi); y.push(1 + BETA_TRUE * xi + u);
  }
  const mean = (arr: number[]) => arr.reduce((sum, value) => sum + value, 0) / N;
  const mz = mean(z), mx = mean(x), my = mean(y);
  let zz = 0, zx = 0, zy = 0;
  for (let i = 0; i < N; i++) { const zi = z[i] - mz; zz += zi ** 2; zx += zi * (x[i] - mx); zy += zi * (y[i] - my); }
  let xx = 0, xy = 0, yy = 0;
  for (let i = 0; i < N; i++) {
    const zi = z[i] - mz;
    const rx = x[i] - mx - zi * zx / zz, ry = y[i] - my - zi * zy / zz;
    xx += rx ** 2; xy += rx * ry; yy += ry ** 2;
  }
  const k = CRITICAL * zz / DF;
  const a = zx ** 2 - k * xx, b = -2 * zy * zx + 2 * k * xy, c = zy ** 2 - k * yy;
  const region = quadraticRegion(a, b, c);
  const firstStageF = zx ** 2 / (zz * xx / DF);
  return { zz, zx, zy, xx, xy, yy, a, b, c, region, firstStageF };
}

type Data = ReturnType<typeof andersonRubin>;
function statistic(data: Data, candidate: number) {
  const residual = data.yy - 2 * candidate * data.xy + candidate ** 2 * data.xx;
  return (data.zy - candidate * data.zx) ** 2 / (data.zz * residual / DF);
}
function regionText(region: Region) {
  const f = (v: number) => num(v, 3);
  switch (region.kind) {
    case 'bounded': return `[${f(region.roots[0])}, ${f(region.roots[1])}]`;
    case 'rays': return `(−∞, ${f(region.roots[0])}] ∪ [${f(region.roots[1])}, +∞)`;
    case 'all': return 'Toda la recta real';
    case 'empty': return 'Conjunto vacío';
    case 'lower': return `(−∞, ${f(region.roots[0])}]`;
    case 'upper': return `[${f(region.roots[0])}, +∞)`;
    case 'point': return `{${f(region.roots[0])}}`;
  }
}

function Curve({ data, candidate }: { data: Data; candidate: number }) {
  const { sx, sy, clipId } = usePlot();
  const samples = Array.from({ length: 241 }, (_, i) => -WINDOW + 2 * WINDOW * i / 240);
  const line = samples.map(v => `${r2(sx(v))},${r2(sy(Math.min(MAX_F, statistic(data, v))))}`).join(' ');
  const { kind, roots } = data.region;
  let segments: [number, number][] = [];
  if (kind === 'all') segments = [[-WINDOW, WINDOW]];
  if (kind === 'bounded') segments = [[roots[0], roots[1]]];
  if (kind === 'rays') segments = [[-WINDOW, roots[0]], [roots[1], WINDOW]];
  if (kind === 'lower') segments = [[-WINDOW, roots[0]]];
  if (kind === 'upper') segments = [[roots[0], WINDOW]];
  return <g clipPath={`url(#${clipId})`}>
    {segments.map(([lo, hi], i) => {
      const left = Math.max(-WINDOW, lo), right = Math.min(WINDOW, hi);
      return right > left ? <rect key={i} x={r2(sx(left))} y={r2(sy(MAX_F))} width={r2(sx(right) - sx(left))} height={r2(sy(0) - sy(MAX_F))} fill="var(--viz-3)" opacity="0.10" /> : null;
    })}
    <line x1={r2(sx(-WINDOW))} x2={r2(sx(WINDOW))} y1={r2(sy(CRITICAL))} y2={r2(sy(CRITICAL))} stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 4" />
    <polyline points={line} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" />
    <line x1={r2(sx(candidate))} x2={r2(sx(candidate))} y1={r2(sy(0))} y2={r2(sy(MAX_F))} stroke="var(--ink-2)" strokeDasharray="3 4" />
    <circle cx={r2(sx(candidate))} cy={r2(sy(Math.min(MAX_F, statistic(data, candidate))))} r="4" fill="var(--viz-3)" />
  </g>;
}

export default function AndersonRubin({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [seed, setSeed] = useState(270601);
  const [strength, setStrength] = useState(.45);
  const [candidate, setCandidate] = useState(1);
  const data = useMemo(() => andersonRubin(seed, strength), [seed, strength]);
  const f = statistic(data, candidate), accepted = f <= CRITICAL;
  const text = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.55rem 0' };
  return <Widget layout="bottom" hint={english ? "Move β₀, change first-stage strength and try other samples." : "Mueve β₀, cambia la fuerza de la primera etapa y prueba otras muestras."}
    onReset={() => { setSeed(270601); setStrength(.45); setCandidate(1); }}
    controls={<>
      <Slider label={english ? "First-stage strength π" : "Fuerza de primera etapa π"} value={strength} min={0} max={1} step={.02} onChange={setStrength} format={v => num(v, 2)} />
      <Slider label={english ? "Candidate value β₀" : "Valor candidato β₀"} value={candidate} min={-WINDOW} max={WINDOW} step={.05} onChange={setCandidate} format={v => num(v, 2)} />
      <Button onClick={() => setSeed(s => s + 1)}>{english ? 'New sample' : 'Nueva muestra'}</Button>
      <Button onClick={() => { setSeed(270601); setStrength(.45); setCandidate(1); }}>{english ? 'Bounded example' : 'Ejemplo acotado'}</Button>
      <Button onClick={() => { setSeed(270610); setStrength(0); setCandidate(1); }}>{english ? 'Two-ray example' : 'Ejemplo dos rayos'}</Button>
      <Button onClick={() => { setSeed(270601); setStrength(0); setCandidate(1); }}>{english ? 'Whole-line example' : 'Ejemplo toda la recta'}</Button>
    </>}
    readouts={<>
      <Readout label={english ? "AR statistic F(1,118)" : "Estadístico AR F(1,118)"} value={num(f, 3)} emphasis />
      <Readout label={english ? "5% critical value" : "Crítico al 5 %"} value={num(CRITICAL, 3)} />
      <Readout label={english ? "Decision on β₀" : "Decisión sobre β₀"} value={accepted ? (english ? 'Not rejected' : 'No se rechaza') : (english ? 'Rejected' : 'Se rechaza')} />
      <Readout label={english ? "First-stage F" : "F primera etapa"} value={num(data.firstStageF, 3)} />
      <Readout label={english ? "True β" : "β verdadero"} value={num(BETA_TRUE, 1)} />
      <Readout label={english ? "Seed" : "Semilla"} value={String(seed)} />
    </>}>
    <p style={text}>{english ? "For each candidate regress Y − β₀X on a constant and Z. The AR test checks whether the coefficient on Z is zero. The dashed line is the 5% critical value; failure to reject does not prove β₀ is true." : <> Para cada candidato, regresamos Y − β₀X sobre una constante y Z. El test AR contrasta que el coeficiente de Z sea cero. La línea discontinua es el crítico del 5 %; no rechazar no demuestra que β₀ sea verdadero.</>}</p>
    <Plot x={[-WINDOW, WINDOW]} y={[0, MAX_F]} equal={false} height={260} margin={{ left: 52, bottom: 42, right: 14, top: 12 }} ariaLabel={english ? "Anderson–Rubin statistic over a candidate window and critical threshold" : "Estadístico Anderson-Rubin en una ventana de candidatos y umbral crítico"}>
      <Curve data={data} candidate={candidate} />
    </Plot>
    <Legend items={[{ label: english ? 'AR statistic' : 'Estadístico AR', color: 'var(--viz-1)' }, { label: english ? '5% critical value' : 'Crítico del 5 %', color: 'var(--viz-2)' }, { label: english ? 'Candidate' : 'Candidato', color: 'var(--viz-3)', kind: 'dot' }]} />
    <p style={text}>{english ? <> The horizontal axis shows candidate β₀ and the vertical axis the F statistic. Shading indicates non-rejected values in the visible window. The plot shows β₀ only from −6 to 6 and clips F above {MAX_F}. That grid is not used to determine endpoints.</> : <> El eje horizontal muestra el candidato β₀ y el vertical, el estadístico F. El sombreado indica los valores no rechazados dentro de la ventana visible. La gráfica solo muestra β₀ entre −6 y 6 y recorta F por arriba en {MAX_F}. No se usa esa malla para determinar los extremos.</>}</p>
    <p style={{ ...text, color: 'var(--ink)' }}><strong>{english ? 'Complete non-rejection set:' : 'Conjunto completo que no se rechaza:'}</strong> {english ? regionText(data.region).replace('Toda la recta real', 'Entire real line').replace('Conjunto vacío', 'Empty set') : regionText(data.region)}.</p>
    <p style={text}>{english ? "Solve the quadratic inequality (zᵀ(y−β₀x))² ≤ c(zᵀz)‖M₍₁,z₎(y−β₀x)‖²/118 over the entire line, with centered z, x and y and c = F₁,₁₁₈;₀,₉₅. Depending on coefficients the set may be bounded, two rays or the whole line. Displayed endpoints are rounded." : <> Se resuelve en toda la recta la desigualdad cuadrática (zᵀ(y−β₀x))² ≤ c(zᵀz)‖M₍₁,z₎(y−β₀x)‖²/118, con z, x e y centrados y c = F₁,₁₁₈;₀,₉₅. Según sus coeficientes, el conjunto puede ser acotado, consistir en dos rayos o cubrir toda la recta. Los extremos mostrados se redondean.</>}</p>
    <p style={text}>{english ? <> Reproducible model: n = {N}; Z, V and E are independent standard normals; X = πZ + V, U = 0.65V + √(1−0.65²)E and Y = 1 + X + U. Correlation between X and U introduces endogeneity; Z is exogenous and satisfies exclusion by construction. With π = 0 there is no population relevance. Under the true null U is homoskedastic normal and independent of Z, so this F reference is exact in finite samples. Heteroskedasticity requires different calibration.</> : <> Modelo reproducible: n = {N}; Z, V y E son normales estándar independientes; X = πZ + V, U = 0,65V + √(1−0,65²)E e Y = 1 + X + U. La correlación entre X y U introduce endogeneidad; Z es exógeno y cumple exclusión por construcción. Con π = 0 no hay relevancia poblacional. Bajo la nula verdadera, U es normal homocedástico e independiente de Z, así que esta referencia F es exacta en muestra finita. Con heterocedasticidad se requiere otra calibración.</>}</p>
  </Widget>;
}
