import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, useThemeTokens } from '@/widgets/kit';
import { useNarrow, useWidth, num, Frame, SvgText, panelTitle, scaleOf, linearTicks, pathOf, divergent, heatmapURL } from './lib';
import DATA from './irregular.json';

/*
  Interactivo 1 de m11-l24: funciones irregulares (el experimento de suavizado de Grinsztajn et al., 2022, sección 5.2,
  en versión de regresión sobre un objetivo 2D explícito).
  Todos los números salen de la celda local «Las tres ablaciones en un problema sintético» (irregular.json):
  f(x) = 0.5 sin(2π x1) + 2·1[x1 > 0.55, x2 > 0.3] − 1.5·1[x2 > 0.75] + 1[|x1 − 0.25| < 0.05] en [0, 1]²,
  3000 ejemplos de entrenamiento con ruido N(0, 0.1²) y 5000 de prueba. Antes de entrenar, el objetivo de
  entrenamiento se sustituye por un suavizado de Nadaraya-Watson con núcleo gaussiano de anchura ℓ.
  GBDT: HistGradientBoostingRegressor con parada temprana; MLP: 2 capas de 256 con Adam y parada temprana.
  Curvas: RMSE de prueba, media de 3 semillas y banda entre la mínima y la máxima. Mapas: semilla 0, rejilla 32 × 32.
*/

interface D {
  ells: number[];
  grid: number;
  seeds: number[];
  rmse: { gbdt: number[][][]; mlp: number[][][] };
  grids: { target: number[][]; gbdt: number[][]; mlp: number[][] };
}
const DD = DATA as unknown as D;
const ELLS = DD.ells;
const G = DD.grid;
const VMAX = 3;

const stat = (a: number[][][], k: number, j: number) => {
  const v = a.map((s) => s[k][j]);
  return { mean: v.reduce((s, x) => s + x, 0) / v.length, lo: Math.min(...v), hi: Math.max(...v) };
};

function Heat({ url, title, size }: { url: string; title: string; size: number }) {
  const m = { l: 26, r: 6, t: 6, b: 24 };
  const sx = scaleOf(0, 1, m.l, size - m.r);
  const sy = scaleOf(0, 1, size - m.b, m.t);
  return (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={title} />
      </div>
      <Frame
        width={size}
        height={size}
        m={m}
        sx={sx}
        sy={sy}
        xTicks={[0, 0.5, 1].map((v) => ({ v, label: String(v) }))}
        yTicks={[0, 0.5, 1].map((v) => ({ v, label: String(v) }))}
        ariaLabel={title}
        under={url ? <image href={url} x={m.l} y={m.t} width={size - m.l - m.r} height={size - m.t - m.b} preserveAspectRatio="none" style={{ imageRendering: 'pixelated' }} /> : null}
      />
    </div>
  );
}

export default function IrregularTarget({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [k, setK] = useState(0);
  const [vs, setVs] = useState<'f' | 'smooth'>('f');
  const tok = useThemeTokens();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const color = useMemo(() => divergent(tok.divNeg, tok.divMid, tok.divPos), [tok]);
  const urls = useMemo(
    () => (ready ? (['target', 'gbdt', 'mlp'] as const).map((key) => heatmapURL(DD.grids[key][k].map((v) => v / VMAX), G, G, color)) : ['', '', '']),
    [ready, k, color],
  );

  const W = Math.max(260, w);
  const cols = narrow ? 1 : 3;
  const size = narrow ? Math.min(W, 300) : Math.floor((W - 16) / 3);
  const j = vs === 'f' ? 0 : 1;
  const g = stat(DD.rmse.gbdt, k, j);
  const n = stat(DD.rmse.mlp, k, j);

  const H2 = narrow ? 200 : 220;
  const mg = { l: 50, r: 12, t: 12, b: 34 };
  // eje x por índice (los valores de ℓ no están equiespaciados) y, en el eje y, la ventaja del GBDT por semilla
  const sx = scaleOf(0, ELLS.length - 1, mg.l, W - mg.r);
  const diffs = ELLS.map((_, i) => DD.rmse.mlp.map((sd, si) => sd[i][j] - DD.rmse.gbdt[si][i][j]));
  const dMean = diffs.map((v) => v.reduce((a, b) => a + b, 0) / v.length);
  const yLo = -0.02;
  const yHi = 0.045;
  const sy = scaleOf(yLo, yHi, H2 - mg.b, mg.t);
  const cl = (v: number) => Math.max(yLo, Math.min(yHi, v));
  const dLine = pathOf(dMean.map((v, i) => [sx(i), sy(cl(v))]));
  const dBand = pathOf([...diffs.map((v, i) => [sx(i), sy(cl(Math.max(...v)))] as [number, number]), ...diffs.map((v, i) => [sx(i), sy(cl(Math.min(...v)))] as [number, number]).reverse()]) + 'Z';

  const rel = (n.mean - g.mean) / g.mean;
  const msg = english ? (vs === 'f' ? (k === 0 ? `Without smoothing, GBDT wins clearly: RMSE ${num(g.mean, 3)} versus ${num(n.mean, 3)}, or ${num(100 * rel, 0)}% more error for the MLP. Its map blurs the plateau edges and the narrow strip near x₁ ≈ 0.25. Increase ℓ.` : k === 1 ? `At ℓ = 0.01 smoothing barely touches irregularities (it is on the scale of nearest-neighbor distance) and the advantage remains ${num(n.mean - g.mean, 3)}. Keep increasing it.` : `At ℓ = ${ELLS[k]} the advantage is ${num(n.mean - g.mean, 3)} (${num(100 * rel, 1)}% more MLP error). Removing irregularities removes the GBDT’s distinction: both errors grow from smoothing bias and the advantage disappears.`) : 'Against each model’s training target (the smoothed target), the MLP becomes better from about ℓ = 0.05: with a smooth target, its bias toward smooth functions is no longer a drawback. At ℓ = 0.01 the target still contains noise averaged over very few neighbors.') :
    vs === 'f'
      ? k === 0
        ? `Sin suavizar, el GBDT gana con claridad: RMSE ${num(g.mean, 3)} frente a ${num(n.mean, 3)}, un ${num(100 * rel, 0)} % más de error para el MLP. Mira su mapa: difumina los bordes de la meseta y de la franja estrecha de $x_1 \\approx 0.25$. Sube $\\ell$.`
        : k === 1
          ? `Con $\\ell = 0.01$ el suavizado apenas toca las irregularidades (es del orden de la distancia al vecino más próximo) y la ventaja aún es de ${num(n.mean - g.mean, 3)}. Sigue subiendo.`
          : `Con $\\ell = ${ELLS[k]}$ la ventaja es de ${num(n.mean - g.mean, 3)} (${num(100 * rel, 1)} % de error de más para el MLP). Al quitar las irregularidades del objetivo, el GBDT pierde justo lo que lo distinguía: los dos errores crecen por el sesgo del suavizado y la ventaja desaparece.`
      : `Frente a lo que cada modelo ve en entrenamiento (el objetivo suavizado), el MLP pasa a ser el mejor desde $\\ell \\approx 0.05$: con un objetivo suave, su sesgo hacia funciones suaves deja de ser un defecto. Con $\\ell = 0.01$ el objetivo suavizado aún contiene ruido promediado sobre muy pocos vecinos.`;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setK(0);
        setVs('f');
      }}
      hint={english ? "Move ℓ: the first map is the training target; the other two show what each model learns. Below is the MLP’s excess error for each ℓ." : "Mueve ℓ: el primer mapa es el objetivo con el que se entrena; los otros dos, lo que aprende cada modelo. Abajo, cuánto error de más tiene el MLP para cada ℓ."}
      controls={
        <>
          <Slider label={english ? "Target smoothing width ℓ" : "Anchura ℓ del suavizado del objetivo"} value={k} min={0} max={ELLS.length - 1} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => String(ELLS[Math.round(v)])} />
          <Segmented label={english ? "Error measured against" : "Error medido frente a"} value={vs} onChange={setVs} options={[{ value: 'f', label: 'f original' }, { value: 'smooth', label: english ? 'smoothed target' : 'objetivo suavizado' }]} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? "GBDT test RMSE" : "RMSE de prueba del GBDT"} value={num(g.mean, 3)} />
          <Readout label={english ? "MLP test RMSE" : "RMSE de prueba del MLP"} value={num(n.mean, 3)} />
          <Readout label={english ? "GBDT advantage (MLP RMSE − GBDT RMSE)" : "Ventaja del GBDT (RMSE MLP − GBDT)"} value={num(n.mean - g.mean, 3)} color="var(--viz-7)" emphasis />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 8, justifyItems: 'center' }}>
          <Heat url={urls[0]} title={english ? (k === 0 ? 'Training target: $f$' : `Smoothed target, $\\ell = ${ELLS[k]}$`) : k === 0 ? 'Objetivo de entrenamiento: $f$' : `Objetivo suavizado, $\\ell = ${ELLS[k]}$`} size={size} />
          <Heat url={urls[1]} title={english ? "GBDT prediction" : "Predicción del GBDT"} size={size} />
          <Heat url={urls[2]} title={english ? "MLP prediction" : "Predicción del MLP"} size={size} />
        </div>
        <div style={{ ...panelTitle, marginTop: 8 }}>
          <RichText text={english ? (vs === 'f' ? 'GBDT advantage: MLP RMSE minus GBDT RMSE versus original $f$ (mean and range of 3 seeds)' : 'GBDT advantage versus smoothed target (negative: MLP wins)') : vs === 'f' ? 'Ventaja del GBDT: RMSE del MLP menos RMSE del GBDT, frente a $f$ original (media y rango de 3 semillas)' : 'Ventaja del GBDT frente al objetivo suavizado (negativa: gana el MLP)'} />
        </div>
        <Frame width={W} height={H2} m={mg} sx={sx} sy={sy} xTicks={ELLS.map((e, i) => ({ v: i, label: String(e) }))} yTicks={linearTicks(yLo, yHi, 4)} xLabel={english ? "smoothing width ℓ" : "anchura ℓ del suavizado"} ariaLabel={english ? "GBDT advantage over MLP versus smoothing width" : "Ventaja del GBDT sobre el MLP en función de la anchura del suavizado"}>
          <line x1={mg.l} x2={W - mg.r} y1={sy(0)} y2={sy(0)} stroke="var(--ink-2)" strokeWidth={1.2} />
          <path d={dBand} fill="var(--viz-7)" opacity={0.18} />
          <path d={dLine} fill="none" stroke="var(--viz-7)" strokeWidth={2.2} />
          {dMean.map((v, i) => (
            <circle key={i} cx={sx(i)} cy={sy(cl(v))} r={i === k ? 5 : 2.5} fill={i === k ? 'var(--viz-surface)' : 'var(--viz-7)'} stroke="var(--viz-7)" strokeWidth={2} />
          ))}
          <SvgText x={W - mg.r - 4} y={sy(0) - 6} anchor="end" size={10}>
            {english ? 'no advantage' : 'sin ventaja'}
          </SvgText>
        </Frame>
      </div>
      <Legend
        items={[
          { label: english ? 'MLP RMSE − GBDT RMSE' : 'RMSE del MLP − RMSE del GBDT', color: 'var(--viz-7)', kind: 'line' },
          { label: english ? 'maps: blue negative, red positive (−3 to 3)' : 'mapas: azul negativo, rojo positivo (de −3 a 3)', color: 'var(--div-pos)', kind: 'area' },
        ]}
      />
    </Widget>
  );
}
