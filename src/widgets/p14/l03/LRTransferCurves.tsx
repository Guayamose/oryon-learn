import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num } from '@/widgets/kit';

// Medias de dos semillas (1 y 2) medidas por el laboratorio de la lección: 20 pasos de AdamW
// sobre las secuencias artificiales, pérdida de entrenamiento final. Índices alineados con RATES.
const DATA: Record<'standard' | 'mup', Record<number, number[]>> = {"standard":{"8":[3.096618,2.83426,2.249872,1.311485,0.3274333,0.004356063,0.004862027,1.089117],"16":[2.990032,2.346064,1.173369,0.1922214,0.008065317,0.0004007746,0.5062066,2.142982],"32":[2.645052,1.378995,0.1896921,0.01593213,0.00144616,0.226474,1.201302,1.572201],"64":[1.747823,0.1880467,0.01238406,0.002756792,0.00106249,1.100435,1.375254,5.435618]},"mup":{"8":[3.096618,2.83426,2.249872,1.311485,0.3274333,0.004356063,0.004862027,1.089117],"16":[2.940556,2.661778,1.980368,0.7265024,0.04622422,0.0003899269,0.0002165816,0.9518746],"32":[2.839152,2.579514,1.893983,0.5077782,0.02245876,0.0001764595,0.000115965,0.003393485],"64":[2.783652,2.521926,1.824273,0.4045688,0.01569838,0.00005624073,0.00009082035,0.07336001]}};
const WIDTHS = [8, 16, 32, 64];
const RATES = [0.0003, 0.001, 0.003, 0.01, 0.03, 0.1, 0.2, 0.3];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
// Parámetros del transformer del laboratorio: 12 d² + 46 d (tablas, normalizaciones, cuatro matrices internas y salida).
const PARAMS = WIDTHS.map((d) => 12 * d * d + 46 * d);

/** Pendiente de mínimos cuadrados con intercepto de ln y frente a ln x. */
function logSlope(xs: number[], ys: number[]) {
  const lx = xs.map(Math.log), ly = ys.map(Math.log);
  const mx = lx.reduce((a, b) => a + b, 0) / lx.length, my = ly.reduce((a, b) => a + b, 0) / ly.length;
  let sxy = 0, sxx = 0;
  lx.forEach((v, i) => { sxy += (v - mx) * (ly[i] - my); sxx += (v - mx) ** 2; });
  return sxy / sxx;
}

const fmtRate = (r: number) => String(r);

export default function LRTransferCurves({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<'standard' | 'mup'>('standard');
  const [index, setIndex] = useState(5);
  const table = DATA[mode];
  const bestIdx = WIDTHS.map((w) => table[w].indexOf(Math.min(...table[w])));
  const bestLoss = WIDTHS.map((w, i) => table[w][bestIdx[i]]);
  const fixedLoss = WIDTHS.map((w) => table[w][index]);
  const lrSlope = logSlope(WIDTHS, bestIdx.map((k) => RATES[k]));
  const alphaBest = -logSlope(PARAMS, bestLoss);
  const alphaFixed = -logSlope(PARAMS, fixedLoss);
  const minima = bestIdx.map((k) => fmtRate(RATES[k]));
  const minimaLow = minima.slice(0, 2).join(' · '), minimaHigh = minima.slice(2).join(' · ');

  return <Widget
    hint={en ? "Choose a parameterization and vary the fixed rate. The left chart shows each width's minimum. The right chart shows the loss–size fit you would get by using one rate for all widths." : "Elige la parametrización y mueve la tasa fija. Izquierda: dónde está el mínimo de cada anchura. Derecha: qué ley de pérdida frente a tamaño ajustarías si usaras esa tasa para todos."}
    onReset={() => { setMode('standard'); setIndex(5); }}
    controls={<>
      <Segmented label={en ? "Parameterization" : "Parametrización"} value={mode} onChange={setMode} options={[{ value: 'standard', label: (en ? "Standard" : "Estándar") }, { value: 'mup', label: 'μP' }]} />
      <Slider label={en ? "Fixed rate for all widths" : "Tasa fija para todas las anchuras"} value={index} min={0} max={7} step={1} onChange={setIndex} format={(i) => fmtRate(RATES[i])} />
    </>}
    readouts={<>
      <Readout label={en ? "η* at d = 8 and 16" : "η* en d = 8 y 16"} value={minimaLow} emphasis />
      <Readout label={en ? "η* at d = 32 and 64" : "η* en d = 32 y 64"} value={minimaHigh} emphasis />
      <Readout label={en ? "Slope of ln η* versus ln d" : "Pendiente de ln η* frente a ln d"} value={num(lrSlope, 2)} />
      <Readout label={en ? "Exponent using the best rate" : "Exponente con la mejor tasa"} value={num(alphaBest, 2)} color="var(--viz-4)" />
      <Readout label={en ? "Exponent using the fixed rate" : "Exponente con la tasa fija"} value={num(alphaFixed, 2)} color="var(--viz-5)" />
      <Readout label={en ? "Exponent bias" : "Sesgo del exponente"} value={num(alphaFixed - alphaBest, 2)} />
    </>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 'var(--space-4, 16px)', minWidth: 0 }}>
      <div style={{ minWidth: 0 }}>
        <LineChart
          series={[
            ...WIDTHS.map((w, i) => ({ name: `d = ${w}`, color: COLORS[i], points: RATES.map((lr, j) => [lr, table[w][j]] as [number, number]) })),
            { name: (en ? "minima" : "mínimos"), color: 'var(--ink-2)', dashed: true, points: WIDTHS.map((_, i) => [RATES[bestIdx[i]], bestLoss[i]] as [number, number]) },
          ]}
          x={{ label: (en ? "Base learning rate" : "Tasa de aprendizaje (base)"), log: true, domain: [0.0003, 0.3] }}
          y={{ label: (en ? "Loss after 20 steps" : "Pérdida tras 20 pasos"), log: true, domain: [0.00003, 10] }}
          marker={RATES[index]} height={260} endDots={false}
        />
      </div>
      <div style={{ minWidth: 0 }}>
        <LineChart
          series={[
            // La tasa fija se dibuja encima: donde coincide con la mejor, sus trazos se ven sobre la línea continua.
            { name: (en ? "best rate on the grid" : "mejor tasa de la rejilla"), color: 'var(--viz-4)', points: PARAMS.map((n, i) => [n, bestLoss[i]] as [number, number]) },
            { name: (en ? `fixed rate ${fmtRate(RATES[index])}` : `tasa fija ${fmtRate(RATES[index])}`), color: 'var(--viz-5)', dashed: true, points: PARAMS.map((n, i) => [n, fixedLoss[i]] as [number, number]) },
          ]}
          x={{ label: (en ? "Parameters N" : "Parámetros N"), log: true, domain: [1000, 60000] }}
          y={{ label: (en ? "Loss after 20 steps" : "Pérdida tras 20 pasos"), log: true, domain: [0.00003, 10] }}
          height={260} endDots
        />
      </div>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: 0 }}>{en ? "Training loss on artificial sequences, averaged over laboratory seeds 1 and 2. Lines connect measured learning rates. The exponents describe slopes through these four points." : "Medias de las semillas 1 y 2 del laboratorio: pérdida de entrenamiento sobre secuencias artificiales. Las líneas solo unen tasas evaluadas; los exponentes son pendientes de cuatro puntos, descriptivas, no una ley de lenguaje."}</p>
  </Widget>;
}
