import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Segment,
  PointMark,
  Polygon,
  Slider,
  Toggle,
  Button,

  Legend,
  Callout,
  RichText,
  ControlGroup,
  useNarrow,
  num,
  type Vec2,
} from '@/widgets/kit';
import { riskBetaRule, bayesRiskUniform, maxRiskBetaRule } from './lib';

/*
  Interactivo 1 de m05-l23: funciones de riesgo que se cruzan.
  Pregunta: ¿qué significa que un estimador de una proporción sea «mejor» que otro?
  Con X ~ Bin(n, p) se dibujan los riesgos cuadráticos exactos, como función del p verdadero, de cuatro reglas:
  el EMV X/n, la media posterior bajo un prior Beta(a, b) ajustable, el minimax (X + √n/2)/(n + √n) y la regla
  constante 1/2, que ignora los datos. Las curvas se cruzan: ninguna gana en todo p. Debajo, una franja colorea
  qué regla tiene menor riesgo en cada p. Al llevar el prior a Beta(√n/2, √n/2) la curva naranja se vuelve plana y
  coincide con la del minimax: es la regla de Bayes de riesgo constante.
*/

const C_MLE = 'var(--viz-1)';
const C_BAYES = 'var(--viz-2)';
const C_MM = 'var(--viz-5)';
const C_CONST = 'var(--ink-3)';
const GRID = 240;

type Key = 'mle' | 'bayes' | 'mm' | 'cst';

export default function RiskFunctionsCompare({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [n, setN] = useState(16);
  const [a, setA] = useState(1);
  const [b, setB] = useState(1);
  const [p0, setP0] = useState(0.3);
  const [show, setShow] = useState<Record<Key, boolean>>({ mle: true, bayes: true, mm: true, cst: true });

  const s = Math.sqrt(n) / 2;
  const rules: Record<Key, { label: string; short: string; toggle: string; color: string; R: (p: number) => number; max: number; bayes: number }> = useMemo(
    () => ({
      mle: { label: en ? 'MLE $X/n$' : 'EMV $X/n$', short: en ? 'MLE' : 'EMV', toggle: en ? 'MLE $X/n$' : 'EMV $X/n$', color: C_MLE, R: (p) => riskBetaRule(p, n, 0, 0), max: 1 / (4 * n), bayes: 1 / (6 * n) },
      bayes: {
        label: `Bayes, prior $\\mathrm{Beta}(${num(a, 2)}, ${num(b, 2)})$`,
        short: 'Bayes',
        toggle: 'Bayes, prior $\\mathrm{Beta}(a, b)$',
        color: C_BAYES,
        R: (p) => riskBetaRule(p, n, a, b),
        max: maxRiskBetaRule(n, a, b),
        bayes: bayesRiskUniform(n, a, b),
      },
      mm: {
        label: 'Minimax $(X + \\sqrt{n}/2)/(n + \\sqrt{n})$',
        short: 'Minimax',
        toggle: 'Minimax',
        color: C_MM,
        R: (p) => riskBetaRule(p, n, s, s),
        max: 1 / (4 * (1 + Math.sqrt(n)) ** 2),
        bayes: 1 / (4 * (1 + Math.sqrt(n)) ** 2),
      },
      cst: { label: en ? 'Constant $\\delta \\equiv 1/2$' : 'Constante $\\delta \\equiv 1/2$', short: en ? 'Constant' : 'Constante', toggle: en ? 'Constant $1/2$' : 'Constante $1/2$', color: C_CONST, R: (p) => (p - 0.5) ** 2, max: 0.25, bayes: 1 / 12 },
    }),
    [n, a, b, s, en],
  );

  const keys = (Object.keys(rules) as Key[]).filter((k) => show[k]);
  const ymax = 0.5 / n;
  // paso de la rejilla vertical «redondo» (1, 2 o 5 por una potencia de 10)
  const yStepNice = (() => {
    const raw = ymax / 5;
    const e = 10 ** Math.floor(Math.log10(raw));
    const f = raw / e;
    return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e;
  })();

  // franja de ganadores: tramos contiguos de p en los que la misma regla tiene el menor riesgo
  const strips = useMemo(() => {
    const out: { k: Key; from: number; to: number }[] = [];
    if (!keys.length) return out;
    for (let i = 0; i < GRID; i++) {
      const p = (i + 0.5) / GRID;
      let best = keys[0];
      let bv = Infinity;
      for (const k of keys) {
        const v = rules[k].R(p);
        if (v < bv - 1e-15) {
          bv = v;
          best = k;
        }
      }
      const last = out[out.length - 1];
      if (last && last.k === best) last.to = (i + 1) / GRID;
      else out.push({ k: best, from: i / GRID, to: (i + 1) / GRID });
    }
    return out;
  }, [keys.join(','), rules]); // eslint-disable-line react-hooks/exhaustive-deps

  const flat = Math.abs(a - s) < 0.06 && Math.abs(b - s) < 0.06;
  const dominated = (() => {
    // ¿alguna regla visible domina a otra en todo [0, 1]? (en esta familia, casi nunca)
    for (const i of keys)
      for (const j of keys) {
        if (i === j) continue;
        let le = true;
        let lt = false;
        for (let g = 0; g <= 200 && le; g++) {
          const p = g / 200;
          const ri = rules[i].R(p);
          const rj = rules[j].R(p);
          if (ri > rj + 1e-12) le = false;
          if (ri < rj - 1e-12) lt = true;
        }
        if (le && lt) return en ? `${rules[i].short} dominates ${rules[j].short}` : `${rules[i].short} domina a ${rules[j].short.toLowerCase()}`;
      }
    return null;
  })();

  const h = narrow ? 300 : 360;
  const ML = narrow ? 46 : 54;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setN(16);
        setA(1);
        setB(1);
        setP0(0.3);
        setShow({ mle: true, bayes: true, mm: true, cst: true });
      }}
      hint={en ? 'Move $n$ and the Beta$(a, b)$ prior. Find the prior that flattens the orange curve; see which rule wins in each range of $p$ in the lower strip.' : 'Mueve $n$ y el prior Beta$(a, b)$. Busca el prior que hace plana la curva naranja; mira quién gana en cada tramo de $p$ en la franja inferior.'}
      controls={
        <>
          <Slider label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={n} min={1} max={100} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <ControlGroup title={en ? 'Prior for the Bayes rule' : 'Prior de la regla de Bayes'}>
            <Slider label="$a$" value={a} min={0.1} max={10} step={0.05} onChange={setA} format={(v) => num(v, 2)} color={C_BAYES} />
            <Slider label="$b$" value={b} min={0.1} max={10} step={0.05} onChange={setB} format={(v) => num(v, 2)} color={C_BAYES} />
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button
                onClick={() => {
                  setA(Math.round(s * 100) / 100);
                  setB(Math.round(s * 100) / 100);
                }}
              >
                {'a = b = √n/2'}
              </Button>
              <Button
                onClick={() => {
                  setA(1);
                  setB(1);
                }}
              >
                {en ? 'Uniform' : 'Uniforme'}
              </Button>
            </div>
          </ControlGroup>
          <Slider label={en ? 'True $p$ (cursor)' : '$p$ verdadero (cursor)'} value={p0} min={0} max={1} step={0.005} onChange={setP0} format={(v) => num(v, 3)} />
          <ControlGroup title={en ? 'Visible rules' : 'Reglas visibles'}>
            {(Object.keys(rules) as Key[]).map((k) => (
              <Toggle key={k} label={rules[k].toggle} checked={show[k]} color={rules[k].color} onChange={(v) => setShow({ ...show, [k]: v })} />
            ))}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <RiskTable rows={keys.map((k) => ({ name: rules[k].short, color: rules[k].color, vals: [rules[k].R(p0), rules[k].max, rules[k].bayes] }))} p0={p0} en={en} />
          {flat ? (
            <Callout tone="good">
              <RichText text={en ? `With $a = b = \\sqrt{n}/2 = ${num(s, 2)}$, the risk of the Bayes rule is constant, $1/(4(1+\\sqrt n)^2) = ${num(rules.mm.max * 1000, 3)}\\cdot 10^{-3}$: it equals the minimax rule and this prior is least favorable.` : `Con $a = b = \\sqrt{n}/2 = ${num(s, 2)}$ el riesgo de la regla de Bayes es constante, $1/(4(1+\\sqrt n)^2) = ${num(rules.mm.max * 1000, 3)}\\cdot 10^{-3}$: coincide con el minimax y este prior es el menos favorable.`} />
            </Callout>
          ) : dominated ? (
            <Callout tone="info">
              <RichText text={en ? `${dominated} for every $p$.` : `${dominated} en todo $p$.`} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? 'No visible rule dominates another: each wins over some range of $p$.' : 'Ninguna regla visible domina a otra: cada una gana en algún tramo de $p$.'} />
            </Callout>
          )}
        </>
      }
    >
      <Plot
        x={[0, 1]}
        y={[0, ymax * 1.05]}
        equal={false}
        height={h}
        grid
        xStep={narrow ? 0.2 : 0.1}
        yStep={yStepNice}
        margin={{ left: ML, bottom: 22, top: 10, right: 12 }}
        xLabel={en ? 'true p' : 'p verdadero'}
        yLabel={en ? 'risk R(p, δ)' : 'riesgo R(p, δ)'}
        ariaLabel={en ? 'Squared-error risk functions of several proportion estimators' : 'Funciones de riesgo cuadrático de varios estimadores de una proporción'}
      >
        {keys.map((k) => (
          <FunctionGraph key={k} f={(p) => rules[k].R(p)} domain={[0, 1]} color={rules[k].color} width={k === 'bayes' ? 3 : 2.25} dashed={k === 'cst'} />
        ))}
        <Segment from={[p0, 0]} to={[p0, ymax * 1.05]} color="var(--ink-3)" width={1} dashed />
        {keys.map((k) => {
          const v = rules[k].R(p0);
          return v <= ymax * 1.05 ? <PointMark key={k} at={[p0, v]} color={rules[k].color} r={4.5} /> : null;
        })}
      </Plot>
      <Plot x={[0, 1]} y={[0, 1]} equal={false} height={20} grid={false} axes={false} ticks={false} margin={{ left: ML, right: 12, top: 2, bottom: 2 }} ariaLabel={en ? 'Rule with lowest risk at each p' : 'Regla con menor riesgo en cada p'}>
        {strips.map((st, i) => (
          <Polygon
            key={i}
            points={[
              [st.from, 1],
              [st.to, 1],
              [st.to, 0],
              [st.from, 0],
            ] as Vec2[]}
            fill={rules[st.k].color}
            fillOpacity={0.85}
            width={0}
          />
        ))}
      </Plot>
      <div style={{ font: '500 0.72rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.1rem 0 0 0', paddingLeft: ML }}>
        {en ? 'strip: rule with lowest risk at each p' : 'franja: regla con menor riesgo en cada p'}
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend items={keys.map((k) => ({ label: rules[k].label, color: rules[k].color, kind: k === 'cst' ? ('dash' as const) : ('line' as const) }))} />
      </div>
    </Widget>
  );
}

/** Tabla compacta de lecturas: riesgo en el cursor, riesgo máximo y riesgo de Bayes con prior uniforme (× 10⁻³). */
function RiskTable({ rows, p0, en }: { rows: { name: string; color: string; vals: number[] }[]; p0: number; en: boolean }) {
  const cell = { minWidth: 0, textAlign: 'right' as const, fontVariantNumeric: 'tabular-nums' as const, whiteSpace: 'nowrap' as const };
  const head = { ...cell, font: '600 0.72rem var(--font-sans)', color: 'var(--ink-3)' };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'max-content repeat(3, minmax(0, 1fr))', gap: '0.2rem 0.45rem', fontSize: '0.8rem', color: 'var(--ink-2)' }}>
      <div style={{ ...head, textAlign: 'left' }}>× 10⁻³</div>
      <div style={head}>
        <RichText text={`$R(${num(p0, 2)})$`} />
      </div>
      <div style={head}>{en ? 'max' : 'máx'}</div>
      <div style={head}>Bayes</div>
      {rows.map((r) => (
        <div key={r.name} style={{ display: 'contents' }}>
          <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: r.color, flex: 'none' }} />
            {r.name}
          </div>
          {r.vals.map((v, i) => (
            <div key={i} style={{ ...cell, color: 'var(--ink)' }}>
              {num(v * 1000, v * 1000 >= 100 ? 0 : 1)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
