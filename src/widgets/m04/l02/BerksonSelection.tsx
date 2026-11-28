import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, Legend, RichText, Plot, Curve, FunctionGraph, LineChart, usePlot, rng } from '@/widgets/kit';
import { num, pearson, pctAuto, r2, scoreOf, theoryCorr, useNarrow, type Score } from './lib';

/*
  Interactivo 4 de m04-l02: la paradoja de Berkson.
  Pregunta: si dos rasgos son independientes en la población, ¿pueden parecer dependientes entre los seleccionados?
  Se muestrean N pares (A, B) normales independientes. Se selecciona la fracción f con mayor puntuación, y la puntuación
  puede ser la suma, el mejor de los dos rasgos, el peor de los dos o solo A. Con suma o máximo aparece una correlación
  negativa entre los seleccionados; con «solo A» o «ambos altos» (mínimo), la región seleccionada es un producto y la
  independencia sobrevive. Las lecturas comparan la correlación de la muestra con la teórica exacta, y la gráfica
  inferior muestra la teoría de cada regla para todas las fracciones.
*/

const N = 900;
const R = 3.6;
const MODES: { value: Score; label: string; color: string }[] = [
  { value: 'sum', label: 'suma $A + B$', color: 'var(--viz-5)' },
  { value: 'max', label: 'mejor de los dos', color: 'var(--viz-2)' },
  { value: 'min', label: 'ambos altos (mínimo)', color: 'var(--viz-3)' },
  { value: 'a', label: 'solo $A$', color: 'var(--viz-7)' },
];
const modeName = (s: Score) => (s === 'sum' ? 'suma A + B' : s === 'max' ? 'mejor de los dos' : s === 'min' ? 'ambos altos (mínimo)' : 'solo A');

function Points({ a, b, sel, showAll, narrow }: { a: number[]; b: number[]; sel: boolean[]; showAll: boolean; narrow: boolean }) {
  const { sx, sy } = usePlot();
  const r = narrow ? 2.2 : 2.7;
  return (
    <g>
      {showAll &&
        a.map((x, i) => (sel[i] ? null : <circle key={i} cx={r2(sx(x))} cy={r2(sy(b[i]))} r={r} fill="var(--viz-1)" fillOpacity={0.22} />))}
      {a.map((x, i) => (sel[i] ? <circle key={i} cx={r2(sx(x))} cy={r2(sy(b[i]))} r={r + 0.4} fill="var(--viz-5)" fillOpacity={0.8} stroke="var(--viz-surface)" strokeWidth={0.6} /> : null))}
    </g>
  );
}

export default function BerksonSelection({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const modeLabel = (v: Score) => en ? ({sum:'sum A + B',max:'best of the two',min:'both high (minimum)',a:'only A'} as Record<Score,string>)[v] : modeName(v);
  const [seed, setSeed] = useState(7);
  const [mode, setMode] = useState<Score>('sum');
  const [f, setF] = useState(0.2);
  const [showAll, setShowAll] = useState(true);
  const narrow = useNarrow();

  const { a, b } = useMemo(() => {
    const g = rng(seed);
    const aa: number[] = [];
    const bb: number[] = [];
    for (let i = 0; i < N; i++) {
      aa.push(g.normal());
      bb.push(g.normal());
    }
    return { a: aa, b: bb };
  }, [seed]);

  const sel = useMemo(() => {
    const scores = a.map((x, i) => scoreOf(mode, x, b[i]));
    const sorted = [...scores].sort((u, v) => v - u);
    const k = Math.max(3, Math.min(N, Math.round(f * N)));
    const thr = sorted[k - 1];
    return { flags: scores.map((s) => s >= thr), thr, k };
  }, [a, b, mode, f]);

  const aS = a.filter((_, i) => sel.flags[i]);
  const bS = b.filter((_, i) => sel.flags[i]);
  const rAll = pearson(a, b);
  const rSel = pearson(aS, bS);
  const rTh = theoryCorr(mode, sel.k / N);

  // recta de regresión de B sobre A entre los seleccionados y en toda la nube
  const line = (xs: number[], ys: number[]) => {
    const n = xs.length;
    const mx = xs.reduce((s, v) => s + v, 0) / n;
    const my = ys.reduce((s, v) => s + v, 0) / n;
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < n; i++) {
      sxy += (xs[i] - mx) * (ys[i] - my);
      sxx += (xs[i] - mx) ** 2;
    }
    const m = sxx > 0 ? sxy / sxx : 0;
    return { m, c: my - m * mx };
  };
  const lSel = line(aS, bS);
  const lAll = line(a, b);

  // frontera de la región seleccionada
  const t = sel.thr;
  const boundary: [number, number][] | null =
    mode === 'sum'
      ? [
          [-8, t + 8],
          [8, t - 8],
        ]
      : mode === 'max'
        ? [
            [t, -8],
            [t, t],
            [-8, t],
          ]
        : mode === 'min'
          ? [
              [t, 8],
              [t, t],
              [8, t],
            ]
          : [
              [t, -8],
              [t, 8],
            ];

  const curves = useMemo(() => {
    const fs = Array.from({ length: 40 }, (_, i) => 0.03 + (0.965 * i) / 39);
    return MODES.map((m) => ({ mode: m.value, pts: fs.map((x) => [x, theoryCorr(m.value, x)] as [number, number]) }));
  }, []);

  const strong = Math.abs(rTh) > 0.12;
  const status =
    f > 0.95
      ? { tone: 'info' as const, text: en?'There is almost no selection: nearly the whole population remains and $r$ is the full-sample value, near 0.':'Casi no hay selección: se queda toda la población y $r$ es el de la muestra completa, cercano a 0.' }
      : strong
        ? { tone: 'warn' as const, text: en?`Among selected, $r = ${num(rSel, 2)}$ (theory ${num(rTh, 2)}), but in the full population $r = ${num(rAll, 2)}$. $A$ and $B$ are independent: selection on their common effect creates dependence.`:`Entre los seleccionados, $r = ${num(rSel, 2)}$ (teoría ${num(rTh, 2)}), pero en toda la población $r = ${num(rAll, 2)}$. $A$ y $B$ son independientes: la dependencia la crea seleccionar por un efecto común de los dos.` }
        : { tone: 'good' as const, text: en?`Under this rule the selected region is a product of one condition on $A$ and another on $B$, so independence survives: $r = ${num(rSel, 2)}$ (theory 0; the remainder is sampling noise).`:`Con esta regla la región seleccionada es un «producto» de una condición sobre $A$ y otra sobre $B$, y la independencia sobrevive: $r = ${num(rSel, 2)}$ (teoría 0, el resto es ruido de muestreo).` };

  const plotH = narrow ? 300 : 380;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setSeed(7);
        setMode('sum');
        setF(0.2);
        setShowAll(true);
      }}
      hint={en?'Select the top 20% by $A + B$ and inspect the magenta line. Change the rule: which create dependence? Lower the fraction to 3%.':'Selecciona al 20 % con mayor $A + B$ y mira la recta magenta. Cambia la regla: ¿cuáles crean dependencia y cuáles no? Baja la fracción hasta el 3 %.'}
      controls={
        <>
          <Segmented label={en?'Select by':'Se selecciona por'} value={mode} onChange={setMode} options={MODES.map((m) => ({ value: m.value, label: en?modeLabel(m.value):m.label }))} />
          <Slider label={en?'Selected fraction $f$':'Fracción seleccionada $f$'} value={f} min={0.03} max={1} step={0.01} onChange={setF} format={(v) => pctAuto(v)} color="var(--viz-5)" />
          <Toggle label={en?'Show unselected candidates':'Mostrar a los no seleccionados'} checked={showAll} onChange={setShowAll} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en?'New sample':'Nueva muestra'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en?'Selected / total':'Seleccionados / total'} value={`${sel.k} / ${N}`} />
          <Readout label={en?'$r$ in full population':'$r$ en toda la población'} value={num(rAll, 3)} />
          <Readout label={en?'$r$ among selected':'$r$ entre los seleccionados'} value={num(rSel, 3)} emphasis />
          <Readout label={en?'Exact theoretical $r$':'$r$ teórico exacto'} value={num(rTh, 3)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '0.9rem 1.25rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-R, R]} y={[-R, R]} height={plotH} grid="major" xStep={1} yStep={1} xLabel={en?'trait A':'rasgo A'} yLabel={en?'trait B':'rasgo B'} margin={{ left: 22, bottom: 24 }} ariaLabel={en?'Scatter plot of independent traits and selection of top candidates':'Nube de puntos de dos rasgos independientes y selección de los mejores'}>
            <Points a={a} b={b} sel={sel.flags} showAll={showAll} narrow={narrow} />
            {boundary && <Curve points={boundary} color="var(--ink-2)" width={1.5} dashed />}
            <FunctionGraph f={(x) => lAll.m * x + lAll.c} color="var(--ink-2)" width={1.5} dashed />
            <FunctionGraph f={(x) => lSel.m * x + lSel.c} color="var(--viz-5)" width={3} />
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en?'selected':'seleccionados', color: 'var(--viz-5)', kind: 'dot' },
                { label: en?'not selected':'no seleccionados', color: 'var(--viz-1)', kind: 'dot' },
                { label: en?'regression of $B$ on $A$ (selected)':'regresión de $B$ sobre $A$ (seleccionados)', color: 'var(--viz-5)', kind: 'line' },
                { label: en?'regression (population) and boundary':'regresión (población) y frontera', color: 'var(--ink-2)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.1rem' }}>
            <RichText text={en?'Theoretical correlation among selected by $f$':'Correlación teórica entre los seleccionados según $f$'} />
          </div>
          <LineChart
            height={narrow ? 230 : 280}
            marker={Math.min(1, sel.k / N)}
            endDots={false}
            series={[
              ...curves.filter((c) => c.mode !== mode).map((c) => ({ name: modeLabel(c.mode), points: c.pts, color: MODES.find((m) => m.value === c.mode)!.color, dashed: true })),
              ...curves.filter((c) => c.mode === mode).map((c) => ({ name: `${modeLabel(c.mode)} ${en?'(selected)':'(la elegida)'}`, points: c.pts, color: MODES.find((m) => m.value === c.mode)!.color })),
            ]}
            x={{ label: en?'selected fraction f':'fracción seleccionada f', domain: [0, 1] }}
            y={{ label: en?'correlation among selected':'correlación entre los seleccionados', domain: [-1, 0.1] }}
          />
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginTop: '0.3rem' }}>
            <RichText text={en?'The more selective the $A + B$ or best-of-two rule, the more negative the correlation; with only $A$ or both high it stays at 0.':'Cuanto más selectiva es la regla $A + B$ o «mejor de los dos», más negativa es la correlación; con «solo $A$» o «ambos altos» queda en 0.'} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
