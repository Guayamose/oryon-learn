import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import {
  Widget, Slider, Toggle, Readout, Legend, Plot, Curve, Segment, PointMark, num,
  useThemeTokens, useNarrow,
} from '@/widgets/kit';
import { Scene3D, Surface, Points3D, Curve3D, Label3D } from '@/widgets/kit/Scene3D';

/*
  Superficie L(N, D) = E + A/n^α + B/d^β ajustada en la lección a las 105 ejecuciones de p14-l05
  (n = N/10³, d = D/10⁶; Huber δ = 10⁻³ sobre log L, L-BFGS-B con tolerancias estrictas).
  FULL: ajuste a los cinco presupuestos. HOLD: ajuste sin el presupuesto 8·10¹¹ (celda de sensibilidad).
*/
const FULL = [2.298399775332925, 0.22103416073669366, 0.09284796127075622, 0.5585960742834907, 0.36814707255671014];
const HOLD = [2.3089771332018842, 0.21742732095254627, 0.08322766791830492, 0.5622802418778705, 0.40351122899874636];
const BUDGETS = [5e10, 1e11, 2e11, 4e11, 8e11];
// Vértices del enfoque 2 (parábolas de p14-l05) en cada presupuesto medido.
const VERTEX2 = [9439, 12891, 17317, 22536, 28278];
// [N, D, pérdida de las semillas 11, 22 y 33], siete tamaños por presupuesto, en el orden de BUDGETS.
const RUNS: number[][] = [
  [2705, 3080192, 2.48461, 2.48272, 2.48767], [4080, 2041856, 2.46882, 2.46924, 2.46797], [6180, 1347584, 2.4588, 2.46023, 2.45975], [9060, 919552, 2.45426, 2.45971, 2.45708], [13617, 610304, 2.46141, 2.46065, 2.46011], [20192, 411648, 2.46465, 2.46661, 2.46929], [30432, 272384, 2.48127, 2.47803, 2.483],
  [3945, 4222976, 2.45666, 2.45846, 2.45389], [5856, 2844672, 2.44681, 2.44713, 2.4463], [8672, 1921024, 2.43713, 2.43701, 2.44033], [12912, 1290240, 2.43736, 2.43751, 2.43432], [19337, 860160, 2.43736, 2.43892, 2.43917], [28697, 579584, 2.44672, 2.44741, 2.44755], [42720, 389120, 2.45564, 2.46085, 2.45327],
  [5540, 6014976, 2.4332, 2.43439, 2.4357], [8292, 4018176, 2.42337, 2.42355, 2.42516], [12225, 2725888, 2.41632, 2.41779, 2.41788], [18225, 1828864, 2.41817, 2.41341, 2.41942], [27345, 1218560, 2.42012, 2.41873, 2.41855], [40665, 819200, 2.42861, 2.42459, 2.42611], [60465, 550912, 2.43923, 2.43798, 2.43687],
  [7737, 8615936, 2.41228, 2.41202, 2.41432], [11556, 5767168, 2.40357, 2.40477, 2.40385], [17412, 3827712, 2.39853, 2.39803, 2.39973], [25700, 2592768, 2.39851, 2.40063, 2.39715], [38660, 1724416, 2.40218, 2.40378, 2.40183], [57537, 1157120, 2.41062, 2.40985, 2.41073], [85892, 774144, 2.419, 2.42076, 2.41891],
  [10905, 12226560, 2.39348, 2.39326, 2.39224], [16356, 8151040, 2.38698, 2.38612, 2.38573], [24420, 5459968, 2.38396, 2.38227, 2.38282], [36705, 3631104, 2.38625, 2.38337, 2.38486], [54681, 2437120, 2.38809, 2.38639, 2.38822], [81252, 1640448, 2.394, 2.3961, 2.39755], [121257, 1097728, 2.40343, 2.40457, 2.40258],
];
const MEAN = RUNS.map((r) => (r[2] + r[3] + r[4]) / 3);

// Dominio dibujado: log10 N en [3.3, 5.3] y log10 D en [5.3, 7.3], llevados a [-3, 3] en la escena.
const LN0 = 4.3, LD0 = 6.3, SC = 3, Z0 = 2.47, ZS = 14;
const loss = (p: number[], lgN: number, lgD: number) =>
  p[0] + p[1] * 10 ** (-p[3] * (lgN - 3)) + p[2] * 10 ** (-p[4] * (lgD - 6));
const toScene = (lgN: number, lgD: number, L: number): [number, number, number] =>
  [(lgN - LN0) * SC, (lgD - LD0) * SC, (L - Z0) * ZS];
/** N* (parámetros) bajo C = 6ND, con el ajuste en miles de parámetros y millones de tokens. */
const optimum = (p: number[], C: number) => {
  const G = ((p[3] * p[1]) / (p[4] * p[2])) ** (1 / (p[3] + p[4]));
  return 1e3 * G * (C / 6e9) ** (p[4] / (p[3] + p[4]));
};
const int = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const sci = (c: number) => {
  const e = Math.floor(Math.log10(c) + 1e-9);
  const sup = String(e).split('').map((ch) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(ch)]).join('');
  return `${num(c / 10 ** e, 2)}·10${sup}`;
};

export default function ParametricSurface({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const narrow = useNarrow();
  const [k, setK] = useState(4);
  const [hold, setHold] = useState(false);
  const p = hold ? HOLD : FULL;
  const C = 5e10 * 2 ** k;
  const lgCut = Math.log10(C / 6);
  const nStar = optimum(p, C), dStar = C / (6 * nStar);
  const lgN = Math.log10(nStar), lgD = Math.log10(dStar);
  const lStar = loss(p, lgN, lgD);
  const measured = Number.isInteger(k) && k >= 0 && k <= 4 ? k : -1;
  const surf = useMemo(() => (X: number, Y: number) => (loss(p, X / SC + LN0, Y / SC + LD0) - Z0) * ZS, [p]);

  const cut3d = (pp: number[], lc: number) => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 80; i++) {
      const a = 3.3 + (2 * i) / 80, b = lc - a;
      if (b < 5.3 || b > 7.3) continue;
      const s = toScene(a, b, loss(pp, a, b));
      pts.push([s[0], s[1], s[2] + 0.04]);
    }
    return pts;
  };
  const dots = RUNS.map((r, i) => toScene(Math.log10(r[0]), Math.log10(r[1]), MEAN[i]));
  const heldDots = hold ? dots.slice(28) : [];
  const fitDots = hold ? dots.slice(0, 28) : dots;

  // Corte 2D: pérdida frente a log10 N a lo largo de C = 6ND.
  const cutLo = Math.max(3.3, lgCut - 7.3), cutHi = Math.min(5.3, lgCut - 5.3);
  const cut2d = (pp: number[]) => Array.from({ length: 121 }, (_, i) => {
    const a = cutLo + ((cutHi - cutLo) * i) / 120;
    return [a, loss(pp, a, lgCut - a)] as [number, number];
  });
  const rows = measured >= 0 ? RUNS.slice(7 * measured, 7 * measured + 7) : [];
  const yLo = lStar - 0.008, yHi = lStar + 0.062;
  const extrap = C < BUDGETS[0] * 0.999 || C > BUDGETS[4] * 1.001;

  return (
    <Widget
      hint={en ? "Drag to rotate the surface and vary the budget. The orange point marks the surface minimum along C = 6ND. At the five measured budgets the chart shows recorded runs and the vertex from Approach 2." : "Gira la superficie arrastrando. Mueve el presupuesto: el punto naranja es el mínimo de la superficie sobre la línea C = 6ND. En los cinco presupuestos medidos aparecen las ejecuciones y el vértice del enfoque 2."}
      onReset={() => { setK(4); setHold(false); }}
      controls={<>
        <Slider label={en ? "k in C = 5·10¹⁰·2ᵏ" : "k en C = 5·10¹⁰·2ᵏ"} value={k} min={-2} max={6} step={0.25} onChange={setK}
          format={(v) => num(v, 2)} />
        <Toggle label={en ? "Fit without the 8·10¹¹ budget" : "Ajustar sin el presupuesto 8·10¹¹"} checked={hold} onChange={setHold} />
      </>}
      readouts={<>
        <Readout label="C (FLOPs)" value={sci(C)} />
        <Readout label={String.raw`$N^\ast$ ${en ? 'from the fit' : 'del ajuste'}`} value={int(nStar)} emphasis color="var(--viz-2)" />
        <Readout label={en ? "Approach 2 vertex" : "Vértice del enfoque 2"} value={measured >= 0 ? int(VERTEX2[measured]) : (en ? "unmeasured" : "no medido")} color="var(--viz-3)" />
        <Readout label={String.raw`$D^\ast/N^\ast$`} value={num(dStar / nStar, 1)} />
        <Readout label={String.raw`${en ? 'Loss at' : 'Pérdida en'} $N^\ast$`} value={num(lStar, 4)} />
        <Readout label={String.raw`${en ? 'Exponent' : 'Exponente'} $a=\beta/(\alpha+\beta)$`} value={num(p[4] / (p[3] + p[4]), 3)} />
        <Readout label={en ? "Budget" : "Presupuesto"} value={extrap ? (en ? 'extrapolation' : 'extrapolación') : measured >= 0 ? (en ? 'measured' : 'medido') : (en ? 'between measured budgets' : 'entre medidos')} />
      </>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: 'var(--space-3)', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0 0 var(--space-1)' }}>
            {en ? "Height and color show predicted loss. Blue points are the means of the 35 configurations, and gray lines show the five measured budgets." : "Altura y color: pérdida predicha. Puntos azules: medias de las 35 configuraciones; líneas grises: los cinco presupuestos medidos."}
          </p>
          <Scene3D height={narrow ? 300 : 340} extent={3} camera={narrow ? [3, -13, 8.6] : [2.5, -10.5, 7]} axes={false} grid={false}
            ariaLabel={en ? "Fitted loss surface over log N and log D with recorded runs and the isoFLOP slice" : "Superficie de pérdida ajustada sobre log N y log D con las ejecuciones y el corte isoFLOP"}>
            <Surface f={surf} x={[-3, 3]} y={[-3, 3]} resolution={48} opacity={0.85} />
            {BUDGETS.map((b, i) => <Curve3D key={i} points={cut3d(p, Math.log10(b / 6))} color={t.ink3} width={1} />)}
            <Curve3D points={cut3d(p, lgCut)} color={t.viz[4]} width={3} />
            <Points3D points={fitDots} color={t.viz[0]} size={0.07} />
            {hold && <Points3D points={heldDots} color={t.viz[7]} size={0.07} />}
            <Points3D points={[(() => { const s = toScene(lgN, lgD, lStar); return [s[0], s[1], s[2] + 0.05] as [number, number, number]; })()]} color={t.viz[1]} size={0.13} />
            <Label3D at={[0.8, -3.6, surf(0.8, -3) + 0.2]} text="log₁₀ N →" color={t.ink2} />
            <Label3D at={[-3.6, 0.8, surf(-3, 0.8) + 0.2]} text="log₁₀ D →" color={t.ink2} />
          </Scene3D>
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={[cutLo, cutHi]} y={[yLo, yHi]} equal={false} height={narrow ? 230 : 300}
            xLabel="log₁₀ N" yLabel={en ? "loss (nats)" : "pérdida (nats)"} margin={{ left: 52, bottom: 34 }} yStep={0.01}
            ariaLabel={en ? "IsoFLOP slice through the loss surface versus log N at fixed compute" : "Corte isoFLOP de la superficie: pérdida frente a log N a presupuesto fijo"}>
            {hold && <Curve points={cut2d(FULL)} color="var(--ink-3)" width={1.5} dashed />}
            <Curve points={cut2d(p)} color="var(--viz-5)" width={2.5} />
            {rows.map((r, i) => {
              const a = Math.log10(r[0]);
              const lo = Math.min(r[2], r[3], r[4]), hi = Math.max(r[2], r[3], r[4]);
              const color = hold && measured === 4 ? 'var(--viz-8)' : 'var(--viz-1)';
              return <g key={i}>
                <Segment from={[a, lo]} to={[a, hi]} color={color} width={1.5} />
                <PointMark at={[a, (r[2] + r[3] + r[4]) / 3]} color={color} r={3.5} />
              </g>;
            })}
            {measured >= 0 && <PointMark at={[Math.log10(VERTEX2[measured]), loss(p, Math.log10(VERTEX2[measured]), lgCut - Math.log10(VERTEX2[measured]))]} color="var(--viz-3)" r={6} hollow />}
            <PointMark at={[lgN, lStar]} color="var(--viz-2)" r={5} />
          </Plot>
          <Legend items={[
            { label: (en ? "isoFLOP slice of the surface" : "corte isoFLOP de la superficie"), color: 'var(--viz-5)' },
            ...(hold ? [{ label: (en ? "fit using all five budgets" : "ajuste con los cinco presupuestos"), color: 'var(--ink-3)', kind: 'dash' as const }] : []),
            ...(measured >= 0 ? [{ label: hold && measured === 4 ? (en ? "held-out runs (seed mean and range)" : "ejecuciones no usadas en el ajuste (media y rango de semillas)") : (en ? "runs (seed mean and range)" : "ejecuciones (media y rango de semillas)"), color: hold && measured === 4 ? 'var(--viz-8)' : 'var(--viz-1)', kind: 'dot' as const }] : []),
            { label: (en ? "fitted minimum" : "mínimo del ajuste"), color: 'var(--viz-2)', kind: 'dot' },
            ...(measured >= 0 ? [{ label: (en ? "Approach 2 vertex" : "vértice del enfoque 2"), color: 'var(--viz-3)', kind: 'dot' as const }] : []),
          ]} />
          {measured < 0 && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: 'var(--space-2) 0 0' }}>
            {extrap ? (en ? "Budget beyond the training range: the minimum comes from extrapolating the fitted surface." : "Presupuesto fuera del rango entrenado: el mínimo es una extrapolación de la superficie.") : (en ? "This slice falls between two budget levels with recorded runs." : "Presupuesto entre dos medidos: no hay ejecuciones en este corte.")}
          </p>}
        </div>
      </div>
    </Widget>
  );
}
