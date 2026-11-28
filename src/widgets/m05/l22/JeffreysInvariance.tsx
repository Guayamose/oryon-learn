import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, linePath, areaPath, f2, lbeta, sigmoid, grid, normalizeLog, gridQuantile } from './lib';

/*
  Interactivo 1 de m05-l22: uniforme en p no es uniforme en log-odds.
  Pregunta: ¿existe un prior «no informativo» que no dependa de la parametrización?
  Dos analistas aplican la misma regla a un parámetro de Bernoulli: A la aplica en la escala de p y B en la de
  log-odds η = log(p/(1 − p)). Cada panel dibuja los dos priors y los dos posteriores en una de las escalas
  (las densidades se transforman con el jacobiano dp/dη = p(1 − p)). Con la regla «uniforme» los posteriores no
  coinciden (y el de B puede ser impropio); con la regla de Jeffreys coinciden siempre, porque √I(θ) se
  transforma exactamente como una densidad. El MAP, en cambio, sigue dependiendo de la escala.
*/

type Rule = 'uniform' | 'jeffreys';
const C_A = 'var(--viz-2)';
const C_B = 'var(--viz-3)';
const NP = 361;
const ETA_LIM = 7;

/** parámetros (a, b) del prior beta que induce la regla aplicada en p (A) o en η (B); (0, 0) es impropio */
const priorAB = (rule: Rule, who: 'A' | 'B'): [number, number] => (rule === 'jeffreys' ? [0.5, 0.5] : who === 'A' ? [1, 1] : [0, 0]);

/** log-densidad (sin normalizar si a = b = 0) en la escala de p y en la de η */
const logDensP = (p: number, a: number, b: number) => (a - 1) * Math.log(p) + (b - 1) * Math.log1p(-p) - (a > 0 && b > 0 ? lbeta(a, b) : 0);
const logDensEta = (eta: number, a: number, b: number) => {
  const p = sigmoid(eta);
  return a * Math.log(p) + b * Math.log1p(-p) - (a > 0 && b > 0 ? lbeta(a, b) : 0);
};

interface Summary {
  mean: number;
  lo: number;
  hi: number;
  mapP: number;
  mapEta: number;
}

/** resumen de un posterior Beta(α, β) propio: media, intervalo central al 95 % y modas en las dos escalas */
function summarize(al: number, be: number): Summary {
  const xs = grid(-45, 45, 4501);
  const lf = Float64Array.from(xs, (e) => logDensEta(e, al, be));
  const f = normalizeLog(xs, lf);
  const mapP = al >= 1 && be >= 1 ? (al + be > 2 ? (al - 1) / (al + be - 2) : 0.5) : al < be ? 0 : 1;
  return { mean: al / (al + be), lo: sigmoid(gridQuantile(xs, f, 0.025)), hi: sigmoid(gridQuantile(xs, f, 0.975)), mapP, mapEta: al / (al + be) };
}

export default function JeffreysInvariance({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [rule, setRule] = useState<Rule>('uniform');
  const [n, setN] = useState(10);
  const [k, setK] = useState(1);
  const [refP, wP] = useWidth<HTMLDivElement>(360, 240);
  const [refE, wE] = useWidth<HTMLDivElement>(360, 240);
  const kk = Math.min(k, n);

  const [aA, bA] = priorAB(rule, 'A');
  const [aB, bB] = priorAB(rule, 'B');
  const postA: [number, number] = [aA + kk, bA + n - kk];
  const postB: [number, number] = [aB + kk, bB + n - kk];
  const properB = postB[0] > 0 && postB[1] > 0;

  const sA = useMemo(() => summarize(postA[0], postA[1]), [postA[0], postA[1]]);
  const sB = useMemo(() => (properB ? summarize(postB[0], postB[1]) : null), [postB[0], postB[1], properB]);

  /* curvas */
  const curves = useMemo(() => {
    const ps = Float64Array.from({ length: NP }, (_, i) => 0.002 + (0.996 * i) / (NP - 1));
    const es = grid(-ETA_LIM, ETA_LIM, NP);
    const mk = (xs: Float64Array, fn: (x: number) => number) => Float64Array.from(xs, (x) => Math.exp(fn(x)));
    const improper = aB === 0;
    // prior impropio de B: forma 1/(p(1 − p)) escalada para valer 1 en p = 1/2, y constante en η
    const priorBp = improper ? Float64Array.from(ps, (p) => 0.25 / (p * (1 - p))) : mk(ps, (p) => logDensP(p, aB, bB));
    const priorBe = improper ? Float64Array.from(es, () => 0.15) : mk(es, (e) => logDensEta(e, aB, bB));
    return {
      ps,
      es,
      priorAp: mk(ps, (p) => logDensP(p, aA, bA)),
      priorAe: mk(es, (e) => logDensEta(e, aA, bA)),
      priorBp,
      priorBe,
      postAp: mk(ps, (p) => logDensP(p, postA[0], postA[1])),
      postAe: mk(es, (e) => logDensEta(e, postA[0], postA[1])),
      postBp: properB ? mk(ps, (p) => logDensP(p, postB[0], postB[1])) : null,
      postBe: properB ? mk(es, (e) => logDensEta(e, postB[0], postB[1])) : null,
    };
  }, [aA, bA, aB, bB, postA[0], postA[1], postB[0], postB[1], properB]);

  const maxOf = (...arrs: (Float64Array | null)[]) => {
    let m = 0;
    for (const a of arrs) if (a) for (let i = 3; i < a.length - 3; i++) m = Math.max(m, a[i]);
    return m;
  };
  const yMaxP = Math.max(1.6, maxOf(curves.postAp, curves.postBp) * 1.12);
  const yMaxE = Math.max(0.32, maxOf(curves.postAe, curves.postBe) * 1.12);

  const H = narrow ? 210 : 250;
  const m = { l: 34, r: 10, t: 12, b: 34 };
  const sxP = scaleOf(0, 1, m.l, wP - m.r);
  const syP = scaleOf(0, yMaxP, H - m.b, m.t);
  const sxE = scaleOf(-ETA_LIM, ETA_LIM, m.l, wE - m.r);
  const syE = scaleOf(0, yMaxE, H - m.b, m.t);

  const draw = (xs: Float64Array, prA: Float64Array, prB: Float64Array, poA: Float64Array, poB: Float64Array | null, sx: (v: number) => number, sy: (v: number) => number) => (
    <>
      <path d={areaPath(xs, poA, sx, sy)} fill={C_A} fillOpacity={0.1} />
      <path d={linePath(xs, prA, sx, sy)} fill="none" stroke={C_A} strokeWidth={1.4} strokeDasharray="2 3" />
      <path d={linePath(xs, prB, sx, sy)} fill="none" stroke={C_B} strokeWidth={1.4} strokeDasharray="2 3" />
      <path d={linePath(xs, poA, sx, sy)} fill="none" stroke={C_A} strokeWidth={3} />
      {poB && <path d={linePath(xs, poB, sx, sy)} fill="none" stroke={C_B} strokeWidth={1.8} strokeDasharray={rule === 'jeffreys' ? '7 5' : undefined} />}
    </>
  );

  const etaOf = (p: number) => Math.log(p / (1 - p));
  const mapMarkP =
    sA.mapP > 0.001 && sA.mapP < 0.999 ? <line x1={sxP(sA.mapP)} x2={sxP(sA.mapP)} y1={m.t} y2={H - m.b} stroke={C_A} strokeWidth={1.2} strokeDasharray="1 3" /> : null;
  const mapMarkE = <line x1={sxE(etaOf(sA.mapEta))} x2={sxE(etaOf(sA.mapEta))} y1={m.t} y2={H - m.b} stroke={C_A} strokeWidth={1.2} strokeDasharray="1 3" />;

  const msg = (() => {
    if (rule === 'jeffreys')
      return {
        tone: 'good' as const,
        text: `Jeffreys aplicado en $p$ y Jeffreys aplicado en $\\eta$ son el mismo prior, $\\mathrm{Beta}(\\tfrac12, \\tfrac12)$: un único posterior, dibujado en dos escalas. La media y el intervalo coinciden; el MAP no ($${f2(sA.mapP, 3)}$ en $p$ frente a $${f2(sA.mapEta, 3)}$ en $\\eta$), porque la moda de una densidad depende de la escala.`,
      };
    if (!properB)
      return {
        tone: 'warn' as const,
        text: `Con $k = ${kk}$ de $n = ${n}$, el prior plano en $\\eta$ da un posterior $\\propto p^{${kk - 1}}(1 - p)^{${n - kk - 1}}$, que no es integrable cerca de $p = ${kk === 0 ? 0 : 1}$: **posterior impropio**. No hay ninguna curva que dibujar para B.`,
      };
    return {
      tone: 'warn' as const,
      text: `Las dos analistas usan la regla «plano», y sus posteriores no coinciden: media ${f2(sA.mean, 3)} frente a ${f2(sB!.mean, 3)}. Plano en $p$ equivale a una densidad logística en $\\eta$; plano en $\\eta$, a $1/(p(1-p))$ en $p$, que amontona masa en los bordes.`,
    };
  })();
  const msgEn = rule === 'jeffreys'
    ? `Jeffreys applied in $p$ and Jeffreys applied in $\\eta$ are the same prior, $\\mathrm{Beta}(\\tfrac12, \\tfrac12)$: one posterior, drawn on two scales. The mean and interval agree; the MAP does not ($${f2(sA.mapP, 3)}$ in $p$ versus $${f2(sA.mapEta, 3)}$ in $\\eta$), because the mode of a density depends on the scale.`
    : !properB
      ? `With $k = ${kk}$ out of $n = ${n}$, a flat prior in $\\eta$ gives a posterior $\\propto p^{${kk - 1}}(1 - p)^{${n - kk - 1}}$, which is not integrable near $p = ${kk === 0 ? 0 : 1}$: **improper posterior**. There is no curve to draw for B.`
      : `Both analysts use the “flat” rule, but their posteriors differ: means ${f2(sA.mean, 3)} versus ${f2(sB!.mean, 3)}. Flat in $p$ corresponds to a logistic density in $\\eta$; flat in $\\eta$ corresponds to $1/(p(1-p))$ in $p$, concentrating mass at the edges.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setRule('uniform');
        setN(10);
        setK(1);
      }}
      hint={en ? 'Compare the orange curve (rule applied in $p$) and teal curve (rule applied in $\\eta$) in both panels. Switch to Jeffreys and set $k$ to 0.' : 'Compara las curvas naranja (regla aplicada en $p$) y aguamarina (regla aplicada en $\\eta$) en los dos paneles. Cambia a Jeffreys y lleva $k$ a 0.'}
      controls={
        <>
          <Segmented
            label={en ? 'Prior rule' : 'Regla para el prior'}
            value={rule}
            options={[
              { value: 'uniform', label: en ? 'flat' : 'plano' },
              { value: 'jeffreys', label: 'Jeffreys' },
            ]}
            onChange={setRule}
          />
          <Slider label={en ? 'Trials $n$' : 'Ensayos $n$'} value={n} min={1} max={60} step={1} onChange={(v) => setN(v)} format={(v) => String(v)} />
          <Slider label={en ? 'Successes $k$' : 'Éxitos $k$'} value={kk} min={0} max={n} step={1} onChange={setK} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "A's posterior | B's posterior" : 'Posterior de A | de B'} value={`Beta(${f2(postA[0], 1)}, ${f2(postA[1], 1)}) | ${properB ? `Beta(${f2(postB[0], 1)}, ${f2(postB[1], 1)})` : en ? 'improper' : 'impropio'}`} />
          <Readout label={en ? 'Posterior mean of $p$: A | B' : 'Media posterior de $p$: A | B'} value={`${f2(sA.mean, 3)} | ${sB ? f2(sB.mean, 3) : en ? 'does not exist' : 'no existe'}`} emphasis={!!sB && Math.abs(sA.mean - sB.mean) > 0.005} />
          <Readout label={en ? '95% central interval: A | B' : 'Intervalo central al 95 %: A | B'} value={`[${f2(sA.lo, 3)}, ${f2(sA.hi, 3)}] | ${sB ? `[${f2(sB.lo, 3)}, ${f2(sB.hi, 3)}]` : en ? 'does not exist' : 'no existe'}`} />
          <Readout label={en ? "A's MAP on the $p$ scale | on $\\eta$ (mapped to $p$)" : 'MAP de A en la escala de $p$ | de $\\eta$ (llevado a $p$)'} value={`${f2(sA.mapP, 3)} | ${f2(sA.mapEta, 3)}`} />
          <Callout tone={msg.tone}>
            <RichText text={en ? msgEn : msg.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem 1.1rem' }}>
        <div style={{ minWidth: 0 }} ref={refP}>
          <div style={panelTitle}>
            <RichText text={en ? 'Probability scale $p \\in (0, 1)$' : 'Escala de la probabilidad $p \\in (0, 1)$'} />
          </div>
          <Frame width={wP} height={H} m={m} sx={sxP} sy={syP} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(0, yMaxP, 4)} xLabel="p" ariaLabel={en ? 'Priors and posteriors of both analysts on the p scale' : 'Priors y posteriores de las dos analistas en la escala de p'}>
            {draw(curves.ps, curves.priorAp, curves.priorBp, curves.postAp, curves.postBp, sxP, syP)}
            {mapMarkP}
            {aB === 0 && (
              <SvgText x={sxP(0.66)} y={syP(1.3) - 8} anchor="middle" size={10} color={C_B}>
                {en ? "B's prior: improper, arbitrary scale" : 'prior de B: impropio, escala arbitraria'}
              </SvgText>
            )}
          </Frame>
        </div>
        <div style={{ minWidth: 0 }} ref={refE}>
          <div style={panelTitle}>
            <RichText text={en ? 'Log-odds scale $\\eta = \\log\\frac{p}{1-p}$' : 'Escala de los log-odds $\\eta = \\log\\frac{p}{1-p}$'} />
          </div>
          <Frame width={wE} height={H} m={m} sx={sxE} sy={syE} xTicks={linearTicks(-6, 6, 6)} yTicks={linearTicks(0, yMaxE, 4)} xLabel="η" ariaLabel={en ? 'Priors and posteriors of both analysts on the log-odds scale' : 'Priors y posteriores de las dos analistas en la escala de log-odds'}>
            {draw(curves.es, curves.priorAe, curves.priorBe, curves.postAe, curves.postBe, sxE, syE)}
            {mapMarkE}
          </Frame>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'A: rule applied in $p$ (dashed prior, solid posterior)' : 'A: regla aplicada en $p$ (prior punteado, posterior continuo)', color: C_A, kind: 'line' },
            { label: en ? 'B: rule applied in $\\eta$' : 'B: regla aplicada en $\\eta$', color: C_B, kind: 'line' },
            { label: en ? "A's MAP on each scale" : 'MAP de A en cada escala', color: C_A, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
