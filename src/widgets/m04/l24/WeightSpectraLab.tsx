import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Select, Toggle, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, logTicks, mpDensity, mpQuantile, twEdge, sig, fix, type Tick } from './lib';
import { MLP, GPT2, type Spectrum } from './weightData';

/*
  Interactivo 4 de m04-l24: espectros de pesos de redes reales.
  Pregunta: ¿qué deja el entrenamiento en el espectro de una matriz de pesos, y qué parte de lo que se ve es ruido?
  Datos precalculados (weightData.ts): un perceptrón 64-512-256-128-10 entrenado con SGD sobre sklearn digits en tres
  variantes y en cinco puntos de control, y cuatro matrices del MLP de GPT-2 small. Para cada matriz W (N×M, N ≥ M) se
  muestra la densidad espectral empírica de WᵀW/N en escala logarítmica con el ajuste de Marchenko-Pastur (σ² por la
  mediana, γ = M/N fijo por la forma), el umbral de Tracy-Widom al 99 %, y el modelo nulo de las mismas entradas
  barajadas. A la derecha, el gráfico rango-autovalor en doble logaritmo con la recta de Hill sobre el 10 % superior.
*/

type Net = 'lazy' | 'rich' | 'random' | 'gpt2';
const NET_LABEL: Record<Net, string> = {
  lazy: 'Perceptrón · init. He',
  rich: 'Perceptrón · init. 0.3 He',
  random: 'Perceptrón · etiq. barajadas',
  gpt2: 'GPT-2 small',
};
const GPT_LABELS = ['h.0 · c_fc', 'h.5 · c_fc', 'h.11 · c_fc', 'h.5 · c_proj'];
const EPOCHS = MLP.rich.map((c) => c.epoch);

interface Analysis {
  N: number;
  M: number;
  g: number;
  s2: number;
  edge: number;
  thr: number;
  out: number;
  hill: number;
  k: number;
  outMass: number;
}

function analyze(eig: number[], N: number, M: number): Analysis {
  const g = M / N;
  const sorted = [...eig].sort((a, b) => a - b);
  const med = sorted[Math.floor(M / 2)];
  const s2 = med / mpQuantile(g, 0.5);
  const edge = s2 * (1 + Math.sqrt(g)) ** 2;
  const thr = s2 * twEdge(N, M).q99;
  let out = 0;
  let mass = 0;
  let tot = 0;
  for (const x of eig) {
    tot += x;
    if (x > thr) {
      out++;
      mass += x;
    }
  }
  const desc = [...eig].sort((a, b) => b - a);
  const k = Math.max(5, Math.floor(0.1 * M));
  let s = 0;
  for (let i = 0; i < k; i++) s += Math.log(desc[i] / desc[k]);
  return { N, M, g, s2, edge, thr, out, hill: 1 + k / s, k, outMass: mass / tot };
}

export default function WeightSpectraLab() {
  const narrow = useNarrow();
  const [net, setNet] = useState<Net>('rich');
  const [layer, setLayer] = useState<'0' | '1'>('0');
  const [gpt, setGpt] = useState<'0' | '1' | '2' | '3'>('1');
  const [ei, setEi] = useState(EPOCHS.length - 1);
  const [showNull, setShowNull] = useState(true);
  const [refA, wA] = useWidth<HTMLDivElement>(440, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const isGpt = net === 'gpt2';
  const ck = isGpt ? null : MLP[net][ei];
  const spec: Spectrum = isGpt ? GPT2[Number(gpt)] : ck!.layers[Number(layer)];
  const [N, M] = spec.shape;

  const A = useMemo(() => analyze(spec.eig, N, M), [spec, N, M]);
  const B = useMemo(() => analyze(spec.shuf, N, M), [spec, N, M]);

  /* ---------- rango del eje x (log10) ---------- */
  const allMin = Math.min(spec.eig[spec.eig.length - 1], spec.shuf[spec.shuf.length - 1]);
  const allMax = Math.max(spec.eig[0], spec.shuf[0]);
  const lo = Math.floor((Math.log10(Math.max(allMin, 1e-3)) - 0.05) * 5) / 5;
  const hi = Math.ceil((Math.log10(allMax) + 0.08) * 5) / 5;
  const BINS = 44;
  const bw = (hi - lo) / BINS;

  const histOf = (vals: number[]) => {
    const c = new Array(BINS).fill(0);
    for (const v of vals) {
      const k = Math.floor((Math.log10(Math.max(v, 1e-12)) - lo) / bw);
      if (k >= 0 && k < BINS) c[k]++;
    }
    return c.map((x) => x / (vals.length * bw));
  };
  const hTrain = useMemo(() => histOf(spec.eig), [spec, lo, hi]); // eslint-disable-line react-hooks/exhaustive-deps
  const hNull = useMemo(() => histOf(spec.shuf), [spec, lo, hi]); // eslint-disable-line react-hooks/exhaustive-deps

  // Marchenko-Pastur ajustado, como densidad de log10 λ: ρ(x) · x · ln 10
  const mp = useMemo(() => {
    const us: number[] = [];
    const ys: number[] = [];
    const lmx = A.s2 * (1 - Math.sqrt(A.g)) ** 2;
    const lpx = A.edge;
    for (let i = 0; i <= 400; i++) {
      const x = lmx + ((lpx - lmx) * i) / 400;
      if (x <= 0) continue;
      us.push(Math.log10(x));
      ys.push(mpDensity(x, A.g, A.s2) * x * Math.LN10);
    }
    return { us, ys };
  }, [A]);

  const yMax = Math.max(0.5, ...hTrain, ...(showNull ? hNull : []), ...mp.ys) * 1.12;

  /* ---------- panel A ---------- */
  const hA = narrow ? 240 : 300;
  const mA = { l: 36, r: 10, t: 16, b: 34 };
  const sxA = scaleOf(lo, hi, mA.l, wA - mA.r);
  const syA = scaleOf(0, yMax, hA - mA.b, mA.t);
  const yTicksA: Tick[] = [];
  const yStep = yMax > 2.5 ? 1 : yMax > 1.2 ? 0.5 : 0.25;
  for (let v = 0; v <= yMax + 1e-9; v += yStep) yTicksA.push({ v: Number(v.toFixed(2)), label: fix(v, yStep < 0.5 ? 2 : 1) });

  /* ---------- panel B: rango frente a autovalor, doble log ---------- */
  const R = Math.min(M, 200);
  const ranks = Array.from({ length: R }, (_, i) => Math.log10(i + 1));
  const lt = ranks.map((_, i) => Math.log10(spec.eig[i]));
  const ln = ranks.map((_, i) => Math.log10(spec.shuf[i]));
  const yLoB = Math.floor(Math.min(...lt, ...ln) * 5) / 5 - 0.1;
  const yHiB = Math.ceil(Math.max(...lt) * 5) / 5 + 0.1;
  const hB = narrow ? 220 : 300;
  const mB = { l: 40, r: 10, t: 16, b: 34 };
  const sxB = scaleOf(0, Math.log10(R) + 0.05, mB.l, wB - mB.r);
  const syB = scaleOf(yLoB, yHiB, hB - mB.b, mB.t);
  // recta de Hill: λ_r = λ_k (r/k)^(−1/(α−1)) para r ≤ k
  const lamK = spec.eig[A.k];
  const hillXs = [0, Math.log10(A.k + 1)];
  const hillYs = hillXs.map((u) => Math.log10(lamK) - (u - Math.log10(A.k + 1)) / (A.hill - 1));

  const reset = () => {
    setNet('rich');
    setLayer('0');
    setGpt('1');
    setEi(EPOCHS.length - 1);
    setShowNull(true);
  };

  const note = (() => {
    if (!isGpt && EPOCHS[ei] === 0) return { tone: 'info' as const, text: 'En la inicialización las entradas son gaussianas independientes: el espectro es Marchenko-Pastur y no hay nada fuera del umbral.' };
    if (isGpt) return { tone: 'good' as const, text: `Unos ${A.out} de ${M} autovalores superan el umbral y el gráfico de la derecha es casi una recta: una cola pesada de verdad. Barajar las mismas entradas la destruye: la estructura está en las correlaciones, no en la ley de cada peso.` };
    if (net === 'random' && A.out > 15) return { tone: 'warn' as const, text: `Memorizar etiquetas barajadas saca ${A.out} autovalores del bulk: ya no es una perturbación de rango bajo. Y la red no generaliza (test ${fix(100 * ck!.test, 0)} %).` };
    if (A.out > 0 && A.out <= 15)
      return { tone: 'info' as const, text: `${A.out} autovalores aislados con 10 clases: bulk más espigas, una perturbación de rango bajo. El $\\alpha$ de Hill (${fix(A.hill, 2)}) no mide aquí ninguna cola: mezcla esas espigas con el borde del bulk, y no hay ley de potencias que ajustar.` };
    return null;
  })();

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Compara la red entrenada con su modelo nulo (las mismas entradas, barajadas) y recorre las épocas. Después mira GPT-2: ¿bulk más unas pocas espigas o una cola entera?"
      controls={
        <>
          <Select label="Red" value={net} options={(Object.keys(NET_LABEL) as Net[]).map((k) => ({ value: k, label: NET_LABEL[k] }))} onChange={setNet} />
          {isGpt ? (
            <Segmented label="Matriz" value={gpt} options={GPT_LABELS.map((l, i) => ({ value: String(i) as '0' | '1' | '2' | '3', label: l }))} onChange={setGpt} />
          ) : (
            <>
              <Segmented
                label="Capa"
                value={layer}
                options={[
                  { value: '0', label: 'W₂ (512 → 256)' },
                  { value: '1', label: 'W₃ (256 → 128)' },
                ]}
                onChange={setLayer}
              />
              <Slider label="Época" value={ei} min={0} max={EPOCHS.length - 1} step={1} onChange={setEi} format={() => String(EPOCHS[ei])} />
            </>
          )}
          <Toggle label="Superponer el modelo nulo (entradas barajadas)" checked={showNull} onChange={setShowNull} />
        </>
      }
      readouts={
        <>
          {ck && <Readout label="Acierto en entrenamiento / test" value={`${fix(100 * ck.train, 1)} % / ${fix(100 * ck.test, 1)} %`} />}
          <Readout label="Forma N×M y $\gamma = M/N$" value={`${N}×${M}, ${fix(A.g, 3)}`} />
          <Readout label="$\lambda_{\max}$ / borde MP ajustado" value={`${sig(spec.eig[0] / A.edge, 3)}  (nulo: ${sig(spec.shuf[0] / B.edge, 3)})`} emphasis color="var(--viz-1)" />
          <Readout label="Autovalores sobre el umbral TW 99 %" value={`${A.out}  (nulo: ${B.out})`} emphasis color="var(--viz-1)" />
          <Readout label="Fracción de $\norm{\mat{W}}_F^2$ fuera del bulk" value={`${fix(100 * A.outMass, 1)} %`} />
          <Readout label={`$\\alpha$ de Hill (${A.k} mayores)`} value={`${fix(A.hill, 2)}  (nulo: ${fix(B.hill, 2)})`} />
          {note && (
            <Callout tone={note.tone}>
              <RichText text={note.text} />
            </Callout>
          )}
          {showNull && B.out > 0 && (
            <Callout tone="info">
              <RichText text="El nulo también tiene un autovalor aislado: barajar conserva la ley de cada peso, incluida su media, y una media no nula es una perturbación de rango uno $\mu\,\vb{1}\vb{1}\T$. Es una espiga BBP, no estructura aprendida." />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow, 1.25)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`Densidad espectral de $\\mat{W}\\T\\mat{W}/N$ (${isGpt ? `GPT-2, ${GPT_LABELS[Number(gpt)]}` : `época ${EPOCHS[ei]}`})`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={logTicks(lo, hi)} yTicks={yTicksA} xLabel="autovalor / σ² de las entradas (escala log)" ariaLabel="Densidad espectral empírica de la matriz de pesos con el ajuste de Marchenko-Pastur">
              {hTrain.map((dv, k) => {
                const x0 = sxA(lo + k * bw);
                const x1 = sxA(lo + (k + 1) * bw);
                const top = Math.max(mA.t - 2, syA(dv));
                return dv > 0 ? <rect key={k} x={x0 + 0.4} y={top} width={Math.max(0.5, x1 - x0 - 0.8)} height={Math.max(0, syA(0) - top)} fill="var(--viz-1)" opacity={0.7} /> : null;
              })}
              {showNull && (
                <path
                  d={hNull.map((dv, k) => `${k ? 'L' : 'M'}${sxA(lo + k * bw)},${syA(dv)}L${sxA(lo + (k + 1) * bw)},${syA(dv)}`).join('')}
                  fill="none"
                  stroke="var(--viz-2)"
                  strokeWidth={1.8}
                />
              )}
              <path d={linePath(mp.us, mp.ys, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
              <line x1={sxA(Math.log10(A.thr))} x2={sxA(Math.log10(A.thr))} y1={mA.t} y2={hA - mA.b} stroke="var(--ink-3)" strokeWidth={1.3} strokeDasharray="4 4" />
              {spec.eig
                .filter((x) => x > A.thr)
                .map((x, i) => (
                  <line key={i} x1={sxA(Math.log10(x))} x2={sxA(Math.log10(x))} y1={mA.t} y2={mA.t + 12} stroke="var(--viz-7)" strokeWidth={2} />
                ))}
              <SvgText x={sxA(Math.log10(A.thr)) + 4} y={syA(0.62 * yMax)} color="var(--ink-3)" size={10.5}>
                umbral TW
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: 'red entrenada', color: 'var(--viz-1)', kind: 'area' },
                ...(showNull ? [{ label: 'nulo: entradas barajadas', color: 'var(--viz-2)', kind: 'line' as const }] : []),
                { label: 'Marchenko-Pastur ajustado', color: 'var(--ink-2)', kind: 'line' },
                { label: 'autovalores sobre el umbral', color: 'var(--viz-7)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`Los ${R} mayores autovalores frente a su rango (doble log)`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={logTicks(0, Math.log10(R))} yTicks={logTicks(yLoB, yHiB)} xLabel="rango (1 = el mayor)" ariaLabel="Autovalores ordenados frente a su rango en doble escala logarítmica">
              {showNull && <path d={linePath(ranks, ln, sxB, syB)} fill="none" stroke="var(--viz-2)" strokeWidth={2} />}
              <path d={linePath(ranks, lt, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={1.2} opacity={0.6} />
              {ranks.map((u, i) => (i < 60 || i % 3 === 0 ? <circle key={i} cx={sxB(u)} cy={syB(lt[i])} r={2.3} fill="var(--viz-1)" /> : null))}
              <path d={linePath(hillXs, hillYs, sxB, syB)} fill="none" stroke="var(--viz-5)" strokeWidth={2} strokeDasharray="6 4" />
              <line x1={mB.l} x2={wB - mB.r} y1={syB(Math.log10(A.thr))} y2={syB(Math.log10(A.thr))} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="4 4" />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: 'red entrenada', color: 'var(--viz-1)', kind: 'dot' },
                ...(showNull ? [{ label: 'nulo barajado', color: 'var(--viz-2)', kind: 'line' as const }] : []),
                { label: `ajuste de Hill, α = ${fix(A.hill, 2)}`, color: 'var(--viz-5)', kind: 'dash' },
                { label: 'umbral TW', color: 'var(--ink-3)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
