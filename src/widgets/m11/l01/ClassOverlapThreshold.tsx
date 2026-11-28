import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Curve, Region, Slider, Readout, Legend, Select, Button, Draggable, Callout, RichText, ControlGroup, useNarrow, num, clamp, type Vec2 } from '@/widgets/kit';
import { phi, posterior, bayesBoundaries, riskOfRule, PlotText, panelTitle, type TwoClass } from './lib';

/*
  Interactivo 4 de m11-l01: umbral óptimo y error irreducible.
  Modelo explícito: X | Y = 0 ~ N(μ₀, σ₀²), X | Y = 1 ~ N(μ₁, σ₁²), P(Y = 1) = π₁, coste de un falso negativo c_FN
  (el de un falso positivo vale 1). Se dibujan π₀ f₀ y π₁ f₁, el área de error de la regla «decir 1 si x > t» que el
  lector arrastra y P(Y = 1 | x). La regla de Bayes decide 1 donde c_FN π₁ f₁ > π₀ f₀ (umbral c_FP/(c_FP + c_FN) sobre la
  posterior); con varianzas distintas la frontera tiene dos puntos. Riesgos exactos con Φ (lib.ts).
*/

const X0 = -5;
const X1 = 7;
const PRESETS: Record<string, { label: string; m: TwoClass }> = {
  equal: { label: 'Varianzas iguales', m: { mu0: 0, s0: 1, mu1: 2, s1: 1, pi1: 0.5, cfn: 1 } },
  unequal: { label: 'Varianzas distintas', m: { mu0: 0, s0: 1, mu1: 1.5, s1: 2, pi1: 0.5, cfn: 1 } },
  rare: { label: 'Clase positiva rara', m: { mu0: 0, s0: 1, mu1: 2, s1: 1, pi1: 0.05, cfn: 1 } },
};
const NEG = 'var(--viz-1)';
const POS = 'var(--viz-2)';
const BAYES = 'var(--viz-5)';

export default function ClassOverlapThreshold({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const presetLabels: Record<string, string> = { equal: 'Equal variances', unequal: 'Different variances', rare: 'Rare positive class' };
  const narrow = useNarrow();
  const [preset, setPreset] = useState('equal');
  const [m, setM] = useState<TwoClass>(PRESETS.equal.m);
  const [t, setT] = useState(1.6);
  const set = (patch: Partial<TwoClass>) => setM((o) => ({ ...o, ...patch }));

  const f0 = (x: number) => ((1 - m.pi1) * phi((x - m.mu0) / m.s0)) / m.s0;
  // clase 1 ponderada por el coste de un falso negativo: así el área sombreada es el coste esperado
  const f1 = (x: number) => (m.cfn * m.pi1 * phi((x - m.mu1) / m.s1)) / m.s1;

  const bayes = useMemo(() => bayesBoundaries(m), [m]);
  const bayesRisk = riskOfRule(m, bayes.roots, bayes.leftIsOne);
  const myRisk = riskOfRule(m, [t], false); // decir 0 a la izquierda de t y 1 a la derecha
  const best = useMemo(() => {
    // mejor umbral único «decir 1 si x > t», por búsqueda en rejilla fina
    let bt = 0;
    let br = Infinity;
    for (let k = 0; k <= 2400; k++) {
      const x = X0 - 3 + ((X1 - X0 + 6) * k) / 2400;
      const r = riskOfRule(m, [x], false);
      if (r < br) {
        br = r;
        bt = x;
      }
    }
    return { t: bt, r: br };
  }, [m]);

  const yMax = useMemo(() => {
    let v = 0;
    for (let k = 0; k <= 300; k++) {
      const x = X0 + ((X1 - X0) * k) / 300;
      v = Math.max(v, f0(x), f1(x));
    }
    return v * 1.12;
  }, [m]); // eslint-disable-line react-hooks/exhaustive-deps

  const post = useMemo(() => {
    const pts: Vec2[] = [];
    for (let k = 0; k <= 300; k++) {
      const x = X0 + ((X1 - X0) * k) / 300;
      pts.push([x, posterior(m, x)]);
    }
    return pts;
  }, [m]);

  // regiones donde la regla de Bayes dice 1
  const bayesOne: [number, number][] = (() => {
    const pts = [X0, ...bayes.roots.filter((r) => r > X0 && r < X1), X1];
    const out: [number, number][] = [];
    let one = bayes.roots.filter((r) => r <= X0).length % 2 === 0 ? bayes.leftIsOne : !bayes.leftIsOne;
    for (let k = 0; k < pts.length - 1; k++) {
      if (one) out.push([pts[k], pts[k + 1]]);
      one = !one;
    }
    return out;
  })();

  const level = 1 / (1 + m.cfn);
  const costly = Math.abs(m.cfn - 1) > 1e-9;
  const riskName = costly ? (en ? 'expected cost' : 'coste esperado') : 'error';
  const lbl = { fontWeight: 400, fontSize: narrow ? 9.5 : 11, fill: 'var(--viz-text)' } as const;
  const xt = [-4, -2, 0, 2, 4, 6];
  const tv = clamp(t, X0, X1);
  const twoCuts = bayes.roots.length === 2;
  const excess = myRisk - bayesRisk;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setPreset('equal');
        setM(PRESETS.equal.m);
        setT(1.6);
      }}
      hint={en ? 'Drag threshold $t$ (decide 1 if $x > t$). Change means, variances, prior and costs: the minimum shaded area is Bayes error.' : 'Arrastra el umbral $t$ (decides 1 si $x > t$). Cambia medias, varianzas, prior y costes: el área sombreada mínima es el error de Bayes.'}
      controls={
        <>
          <Select
            label={en ? 'Scenario' : 'Escenario'}
            value={preset}
            options={Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: en ? presetLabels[k] : v.label }))}
            onChange={(k) => {
              setPreset(k);
              setM(PRESETS[k].m);
            }}
          />
          <ControlGroup title={en ? 'Class 0 (blue) and class 1 (orange)' : 'Clase 0 (azul) y clase 1 (naranja)'}>
            <Slider label="$\mu_1$" value={m.mu1} min={-1} max={5} step={0.05} onChange={(v) => set({ mu1: v })} format={(v) => num(v, 2)} color={POS} />
            <Slider label="$\sigma_1$" value={m.s1} min={0.4} max={3} step={0.05} onChange={(v) => set({ s1: v })} format={(v) => num(v, 2)} color={POS} />
            <Slider label="$\sigma_0$" value={m.s0} min={0.4} max={3} step={0.05} onChange={(v) => set({ s0: v })} format={(v) => num(v, 2)} color={NEG} />
            <Slider label="Prior $\pi_1 = P(Y = 1)$" value={m.pi1} min={0.01} max={0.99} step={0.01} onChange={(v) => set({ pi1: v })} format={(v) => num(v, 2)} />
          </ControlGroup>
          <Slider label={en ? 'False negative cost $c_{FN}$ (with $c_{FP} = 1$)' : 'Coste de un falso negativo $c_{FN}$ (con $c_{FP} = 1$)'} value={Math.log10(m.cfn)} min={-1} max={1.3} step={0.01} onChange={(v) => set({ cfn: Math.round(10 ** v * 100) / 100 })} format={() => num(m.cfn, 2)} />
          <Button onClick={() => setT(best.t)}>{en ? 'Best single threshold' : 'Mejor umbral único'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? 'Your threshold $t$ and its' : 'Tu umbral $t$ y su'} ${riskName}`} value={`${num(t, 2)},  ${num(myRisk, 4)}`} emphasis />
          <Readout label={`${en ? 'Bayes boundary' : 'Frontera de Bayes'} (${twoCuts ? (en ? 'two points' : 'dos puntos') : bayes.roots.length ? (en ? 'one point' : 'un punto') : (en ? 'none' : 'ninguno')})`} value={bayes.roots.length ? bayes.roots.map((r) => num(r, 2)).join(',  ') : (en ? 'none: always decides the same' : 'ninguna: decide siempre lo mismo')} color={BAYES} />
          <Readout label={en ? `Bayes ${costly ? 'cost' : 'error'} (irreducible)` : `${costly ? 'Coste' : 'Error'} de Bayes (irreducible)`} value={num(bayesRisk, 4)} color={BAYES} emphasis />
          <Readout label={en ? 'Excess from your threshold' : 'Exceso de tu umbral'} value={num(excess, 4)} />
          <Readout label={en ? 'Threshold on $P(Y = 1 \\mid x)$' : 'Umbral sobre $P(Y = 1 \\mid x)$'} value={num(level, 3)} />
          {twoCuts && <Readout label={en ? 'Best single threshold and excess' : 'Mejor umbral único y su exceso'} value={`${num(best.t, 2)},  ${num(best.r - bayesRisk, 4)}`} />}
          <Callout tone={excess < 5e-5 ? 'good' : 'info'}>
            <RichText
              text={
                en ? (excess < 5e-5
                  ? `You reached Bayes ${riskName}: no rule based only on $x$ improves it.`
                  : twoCuts && best.r - bayesRisk > 5e-4
                    ? 'With unequal variances the optimal rule decides 1 on both sides: no single threshold reaches the optimum.'
                    : `Any threshold other than the optimum adds area. Move $t$ to the curves’ intersection${costly ? ', weighted by cost' : ''}.`)
                : excess < 5e-5
                  ? `Has alcanzado el ${riskName} de Bayes: ninguna regla basada solo en $x$ lo mejora.`
                  : twoCuts && best.r - bayesRisk > 5e-4
                    ? 'Con varianzas distintas la regla óptima decide 1 a ambos lados: ningún umbral único llega al óptimo.'
                    : `Cualquier umbral distinto del óptimo añade área. Lleva $t$ a donde se cortan las curvas${costly ? ' ponderadas por el coste' : ''}.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? (costly ? String.raw`$\pi_0 f_0(x)$ and $c_{FN}\,\pi_1 f_1(x)$; shaded: your rule's expected cost` : String.raw`$\pi_0 f_0(x)$ and $\pi_1 f_1(x)$; shaded: your rule's error`) : (costly ? String.raw`$\pi_0 f_0(x)$ y $c_{FN}\,\pi_1 f_1(x)$; sombreado, el coste esperado de tu regla` : String.raw`$\pi_0 f_0(x)$ y $\pi_1 f_1(x)$; sombreado, el error de tu regla`)} />
      </div>
      <Plot x={[X0, X1]} y={[-yMax * 0.2, yMax]} equal={false} height={narrow ? 180 : 210} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 6, bottom: 2 }} ariaLabel={en ? 'Class densities weighted by priors and threshold error region' : 'Densidades de clase ponderadas por su prior y región de error del umbral'}>
        {/* error de tu regla: positivos a la izquierda de t (falsos negativos), negativos a la derecha (falsos positivos) */}
        <Region f={f1} a={X0} b={tv} color={POS} opacity={0.32} samples={160} />
        <Region f={f0} a={tv} b={X1} color={NEG} opacity={0.32} samples={160} />
        <Curve points={Array.from({ length: 301 }, (_, k) => { const x = X0 + ((X1 - X0) * k) / 300; return [x, f0(x)] as Vec2; })} color={NEG} width={2.25} />
        <Curve points={Array.from({ length: 301 }, (_, k) => { const x = X0 + ((X1 - X0) * k) / 300; return [x, f1(x)] as Vec2; })} color={POS} width={2.25} />
        <Segment from={[X0, 0]} to={[X1, 0]} color="var(--viz-axis)" width={1} />
        {/* barra con la decisión de Bayes */}
        {bayesOne.map(([a, b], i) => (
          <Segment key={i} from={[a, -yMax * 0.13]} to={[b, -yMax * 0.13]} color={BAYES} width={5} />
        ))}
        {xt.map((v) => (
          <PlotText key={v} at={[v, 0]} offset={[0, 9]} style={lbl}>
            {num(v, 0)}
          </PlotText>
        ))}
        <Segment from={[tv, -yMax * 0.05]} to={[tv, yMax]} color="var(--ink)" width={1.75} dashed />
        <Draggable value={[tv, yMax * 0.9]} onChange={(p) => setT(Math.round(clamp(p[0], X0, X1) * 100) / 100)} constrain={(p) => [clamp(p[0], X0, X1), yMax * 0.9]} color="var(--ink)" r={7} name={en ? 'threshold t' : 'umbral t'} />
      </Plot>
      <div style={{ ...panelTitle, marginTop: '0.3rem' }}>
        <RichText text={en ? `$P(Y = 1 \\mid x)$ and level ${num(level, 3)} where the Bayes rule changes its decision` : `$P(Y = 1 \\mid x)$ y el nivel ${num(level, 3)} donde la regla de Bayes cambia de decisión`} />
      </div>
      <Plot x={[X0, X1]} y={[-0.08, 1.05]} equal={false} height={narrow ? 120 : 135} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 4, bottom: 2 }} ariaLabel={en ? 'Posterior probability of class 1' : 'Probabilidad posterior de la clase 1'}>
        <Segment from={[X0, 0]} to={[X1, 0]} color="var(--viz-axis)" width={1} />
        <Segment from={[X0, 1]} to={[X1, 1]} color="var(--viz-grid)" width={1} />
        <Segment from={[X0, level]} to={[X1, level]} color={BAYES} width={1.25} dashed />
        {bayes.roots
          .filter((r) => r > X0 && r < X1)
          .map((r) => (
            <Segment key={r} from={[r, 0]} to={[r, 1]} color={BAYES} width={1.75} />
          ))}
        <Curve points={post} color="var(--ink-2)" width={2.25} />
        <Segment from={[tv, 0]} to={[tv, 1]} color="var(--ink)" width={1.5} dashed />
        <PlotText at={[X0, 1]} anchor="start" offset={[2, 8]} style={lbl}>
          1
        </PlotText>
        <PlotText at={[X0, 0]} anchor="start" offset={[2, -8]} style={lbl}>
          0
        </PlotText>
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'class 0: $\\pi_0 f_0$ and its false positives' : 'clase 0: $\\pi_0 f_0$ y sus falsos positivos', color: NEG, kind: 'area' },
            { label: en ? (costly ? String.raw`class 1: $c_{FN}\,\pi_1 f_1$ and its false negatives` : String.raw`class 1: $\pi_1 f_1$ and its false negatives`) : (costly ? String.raw`clase 1: $c_{FN}\,\pi_1 f_1$ y sus falsos negativos` : String.raw`clase 1: $\pi_1 f_1$ y sus falsos negativos`), color: POS, kind: 'area' },
            { label: en ? 'where the Bayes rule says 1' : 'donde la regla de Bayes dice 1', color: BAYES, kind: 'line' },
            { label: en ? 'your threshold $t$' : 'tu umbral $t$', color: 'var(--ink)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
