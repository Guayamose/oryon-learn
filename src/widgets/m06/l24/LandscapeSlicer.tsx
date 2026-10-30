import { useCallback, useMemo, useState } from 'react';
import { Widget, Plot, Contours, HeatmapImage, PointMark, Segmented, Toggle, Readout, Callout, RichText, Legend, useThemeTokens, useNarrow, num, type Vec3 } from '@/widgets/kit';
import { Scene3D, Surface, Points3D } from '@/widgets/kit/Scene3D';
import { LANDSCAPE } from './landscapeData';
import { bilinear, ramp, fmtLoss, useMounted } from './lib';

/*
  Interactivo 1 de m06-l24: rebanar la pérdida.
  Pregunta: ¿qué se ve de verdad en un corte 2D L(θ* + α δ₁ + β δ₂) y qué es artefacto de la escala de los pesos?
  Superficies precalculadas (en CPU, ver landscapeData.ts) de cuatro MLP ReLU 2-16 + 6 × (16-16) + 16-3 (7 capas ocultas, 1731 parámetros) entrenados en
  espirales: sin y con conexiones residuales, con lote 16 y con lote completo (600). El lector gira la superficie,
  alterna la normalización por filtros y aplica reparametrizaciones que no cambian la función (primera capa por c,
  sesgos ocultos por c, última capa por 1/c). Con filtros el corte no cambia (invariancia exacta); sin filtros, sí, y
  también cambia λ_max del Hessiano completo: la nitidez no es una propiedad de la función.
*/

type Arch = 'plain' | 'res';
type Batch = 's' | 'l';
type Rep = 'x1' | 'q' | 'x8';
const N = LANDSCAPE.n;
const H = 2 / (N - 1);
const CAP = 60;
const ZMAX = 1.7;
const zOf = (L: number) => (ZMAX * Math.log1p(Math.min(L, CAP))) / Math.log1p(CAP);
const LEVELS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 40];
const REP_LABEL: Record<Rep, string> = { x1: 'original', q: '$c = 1/4$', x8: '$c = 8$' };

export default function LandscapeSlicer() {
  const [arch, setArch] = useState<Arch>('plain');
  const [batch, setBatch] = useState<Batch>('l');
  const [filt, setFilt] = useState(true);
  const [rep, setRep] = useState<Rep>('x1');
  const tk = useThemeTokens();
  const narrow = useNarrow();
  const mounted = useMounted();

  const model = LANDSCAPE.models[`${arch}-${batch}` as keyof typeof LANDSCAPE.models];
  const sub = model[rep];
  const Z: readonly number[] = filt ? model.filt : sub.raw;
  const Lc = model.loss;

  const fL = useCallback((a: number, b: number) => bilinear(Z, N, N, -1, -1, H, H, a, b), [Z]);
  const fSurf = useCallback((x: number, y: number) => zOf(fL(x / 2, y / 2)), [fL]);
  const fLog = useCallback((a: number, b: number) => Math.log10(Math.max(1e-3, fL(a, b))), [fL]);

  const stats = useMemo(() => {
    let s = 0;
    let inner = 0;
    let ni = 0;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const v = Z[j * N + i];
        s += v;
        const a = -1 + i * H;
        const b = -1 + j * H;
        if (a * a + b * b <= 0.25 + 1e-9) {
          inner += v;
          ni++;
        }
      }
    return { mean: s / (N * N), inner: inner / ni };
  }, [Z]);

  const rq = filt ? sub.rqF[0] : sub.rqR[0];
  const ratio = rq / sub.lam;

  // rampa de color: pérdida baja = azul oscuro, alta = claro (log10 de 0.03 a 40)
  const stops = useMemo(() => [...tk.seq].reverse().slice(0, 6), [tk.seq]);
  const color = useCallback((v: number) => ramp(stops, (v - Math.log10(0.03)) / (Math.log10(40) - Math.log10(0.03))), [stops]);
  const fillLevel = useCallback((lv: number) => color(Math.log10(lv)), [color]);

  const status = (() => {
    if (rep !== 'x1' && filt)
      return { tone: 'good' as const, text: `Misma función que la red original y **mismo corte**: con normalización por filtros, reescalar una capa por $c$ y la siguiente por $1/c$ no cambia nada (diferencia máxima medida: ${num(LANDSCAPE.maxdiff, 0)}). Pero $\\lambda_{\\max}$ sí ha cambiado: ${num(model.x1.lam, 1)} → ${num(sub.lam, 1)}.` };
    if (rep !== 'x1' && !filt)
      return { tone: 'warn' as const, text: `Misma función, **otro corte**: sin normalizar, la misma perturbación es relativamente grande para las capas con pesos pequeños. La pérdida media en el corte pasa de ${fmtLoss(model.x1.raw.reduce((a, b) => a + b, 0) / (N * N))} a ${fmtLoss(stats.mean)}.` };
    if (arch === 'plain' && batch === 'l' && filt)
      return { tone: 'info' as const, text: 'Lote completo y sin residuales: el valle más estrecho de los cuatro, y el de mayor $\\lambda_{\\max}$. Compara con la red residual o con lote 16.' };
    if (arch === 'res' && filt)
      return { tone: 'info' as const, text: 'Con conexiones residuales el corte es más ancho y regular, como en los ResNet de Li et al. (2018), aunque aquí la red es pequeña y la diferencia, moderada.' };
    return { tone: 'info' as const, text: 'Alterna la normalización por filtros y prueba las reparametrizaciones: ¿qué cambia en el dibujo y qué en las lecturas?' };
  })();

  const h = narrow ? 260 : 320;

  return (
    <Widget
      onReset={() => {
        setArch('plain');
        setBatch('l');
        setFilt(true);
        setRep('x1');
      }}
      hint="Gira la superficie arrastrando. Cambia de red, alterna la normalización por filtros y aplica reparametrizaciones que no cambian la función."
      controls={
        <>
          <Segmented<Arch> label="Arquitectura" value={arch} onChange={setArch} options={[{ value: 'plain', label: 'sin residuales' }, { value: 'res', label: 'residual' }]} />
          <Segmented<Batch> label="Tamaño de lote" value={batch} onChange={setBatch} options={[{ value: 's', label: '16' }, { value: 'l', label: '600 (completo)' }]} />
          <Toggle label="Normalización por filtros" checked={filt} onChange={setFilt} />
          <Segmented<Rep> label="Reescalado (misma función)" value={rep} onChange={setRep} options={(['x1', 'q', 'x8'] as Rep[]).map((r) => ({ value: r, label: REP_LABEL[r] }))} />
        </>
      }
      readouts={
        <>
          <Readout label="Pérdida en $\theta^\star$" value={fmtLoss(Lc)} />
          <Readout label="Pérdida media en el disco $\alpha^2 + \beta^2 \le 1/4$" value={fmtLoss(stats.inner)} emphasis />
          <Readout label="$\lambda_{\max}$ del Hessiano completo" value={num(sub.lam, 2)} emphasis />
          <Readout label="Curvatura en $\vb{\delta}_1$: $\hat{\vb{\delta}}_1\T\mat{H}\hat{\vb{\delta}}_1$" value={num(rq, 4)} />
          <Readout label="Fracción de $\lambda_{\max}$ que ve $\vb{\delta}_1$" value={`${num(100 * ratio, 2)} %`} />
          <Readout label="$\norm{\theta^\star}_2$" value={num(sub.norm, 1)} />
          <Readout label="Precisión de test" value={`${num(100 * model.accTe, 1)} %`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          {mounted ? (
            <Scene3D height={h} extent={2} camera={[5.4, -6.4, 4.8]} axisLabels={false} ariaLabel="Superficie de log(1 + pérdida) sobre el plano de dos direcciones aleatorias">
              <Surface f={fSurf} x={[-2, 2]} y={[-2, 2]} resolution={60} opacity={0.95} colors={stops} />
              <Points3D points={[[0, 0, zOf(Lc) + 0.05] as Vec3]} color={tk.viz[7]} size={0.08} />
            </Scene3D>
          ) : (
            <div style={{ height: h }} />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-1, 1]} y={[-1, 1]} height={h} grid={false} ticks={false} axes={false} ariaLabel="Curvas de nivel de la pérdida en el corte 2D">
            {mounted && <HeatmapImage f={fLog} color={color} resolution={120} />}
            <Contours f={fL} levels={LEVELS} color="var(--viz-surface)" width={0.9} resolution={90} />
            <PointMark at={[0, 0]} color="var(--viz-8)" r={5} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: 'solución entrenada $\\theta^\\star$ (centro del corte)', color: 'var(--viz-8)', kind: 'dot' },
            { label: 'curvas de nivel: pérdida 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 40', color: 'var(--ink-3)', kind: 'line' },
          ]}
        />
        <div style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.2rem' }}>
          <RichText text={`Altura: $\\log(1 + L)$, recortada en $L = ${CAP}$; color: $\\log_{10} L$, en la misma escala para las cuatro redes. Corte $L(\\theta^\\star + \\alpha\\vb{\\delta}_1 + \\beta\\vb{\\delta}_2)$ con $\\alpha, \\beta \\in [-1, 1]$.`} />
        </div>
      </div>
    </Widget>
  );
}
