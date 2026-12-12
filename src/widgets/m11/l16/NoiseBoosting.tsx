import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useWidth, pct, r2, makeRng, sample2D, grid2D, runNoise, panelTitle, SvgText, Frame, scaleOf, logScaleOf, pathOf } from './lib';

/*
  Interactivo 3 de m11-l16: AdaBoost frente al ruido en las etiquetas.
  Pregunta: ¿por qué AdaBoost empeora al añadir rondas cuando hay etiquetas erróneas, y qué lo evita de verdad?
  Datos: modelo explícito de lib.ts. 300 puntos uniformes en [−1, 1]², clase +1 dentro del círculo de área 2;
  a cada punto se le invierte la etiqueta si uᵢ < ρ (uᵢ uniforme fijo, así que los conjuntos ruidosos están
  anidados al subir ρ). El error es el verdadero (respecto a la etiqueta limpia) sobre una rejilla de 60 × 60.
  Tres métodos con tocones, 300 rondas: AdaBoost discreto (pérdida exponencial), LogitBoost sin truncar (pérdida
  logística, pasos de Newton) y LogitBoost con la respuesta de trabajo truncada en |z| ≤ 2 (la protección que
  recomiendan Friedman, Hastie y Tibshirani). El «tirón» de un ejemplo es la magnitud de lo que aporta al ajuste:
  su peso Dᵢ en AdaBoost y |wᵢzᵢ| en LogitBoost (con z sin truncar, |wᵢzᵢ| = |y*ᵢ − pᵢ|, el gradiente).
*/

const N = 300;
const T = 301;
const SNAPS = [10, 30, 100, 300] as const;
type Snap = (typeof SNAPS)[number];
type Method = 'ada' | 'logit' | 'logit2';
const METHODS: { value: Method; label: string }[] = [
  { value: 'ada', label: 'AdaBoost' },
  { value: 'logit', label: 'LogitBoost' },
  { value: 'logit2', label: 'LogitBoost, |z| ≤ 2' },
];
const COLOR: Record<Method, string> = { ada: 'var(--viz-8)', logit: 'var(--viz-7)', logit2: 'var(--viz-3)' };
const DASH: Record<Method, string | undefined> = { ada: undefined, logit: '8 4', logit2: '2 3' };
const NAME: Record<Method, string> = { ada: 'AdaBoost (exponencial)', logit: 'LogitBoost sin truncar (logística)', logit2: 'LogitBoost con |z| ≤ 2' };

export default function NoiseBoosting({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ref, w] = useWidth<HTMLDivElement>(680, 260);
  const [rho, setRho] = useState(0.2);
  const [method, setMethod] = useState<Method>('ada');
  const [snap, setSnap] = useState<Snap>(100);

  const base = useMemo(() => {
    const d = sample2D('circle', N, 7);
    const g = makeRng(77);
    const u = Float64Array.from({ length: N }, () => g.uniform());
    return { d, u, grid: grid2D('circle', 60) };
  }, []);
  const res = useMemo(() => {
    const noisy = Uint8Array.from(base.u, (v) => (v < rho - 1e-9 ? 1 : 0));
    const y = Int8Array.from(base.d.y, (v, i) => (noisy[i] ? -v : v));
    const data = { X: base.d.X, y };
    const snaps = [...SNAPS];
    return {
      noisy,
      y,
      runs: {
        ada: runNoise(data, noisy, T, 'ada', 0, base.grid, snaps),
        logit: runNoise(data, noisy, T, 'logit', Infinity, base.grid, snaps),
        logit2: runNoise(data, noisy, T, 'logit', 2, base.grid, snaps),
      } as Record<Method, ReturnType<typeof runNoise>>,
    };
  }, [base, rho]);
  const nNoisy = res.noisy.reduce((a, b) => a + b, 0);

  const wide = w >= 640;
  const P = r2(wide ? Math.min(340, (w - 18) * 0.47) : Math.min(w, 360));
  const CW = r2(wide ? w - P - 18 : w);
  const Hc = wide ? r2((P + 40) / 2) : 180;
  const mg = { l: 42, r: 12, t: 10, b: 32 };
  const sx = logScaleOf(1, 300, mg.l, CW - mg.r);
  const syE = scaleOf(0, 0.4, Hc - mg.b, mg.t);
  const syS = scaleOf(0, 0.6, Hc - mg.b, mg.t);
  const xT = [1, 3, 10, 30, 100, 300].map((v) => ({ v, label: String(v) }));
  const yTE = [0, 0.1, 0.2, 0.3, 0.4].map((v) => ({ v, label: `${Math.round(v * 100)} %` }));
  const yTS = [0, 0.2, 0.4, 0.6].map((v) => ({ v, label: `${Math.round(v * 100)} %` }));
  const errPath = (a: Float64Array) => pathOf(Array.from({ length: 300 }, (_, k) => [sx(k + 1), syE(Math.min(0.4, a[k]))]));
  const sharePath = (a: Float64Array) => pathOf(Array.from({ length: 300 }, (_, k) => [sx(k + 1), syS(Math.min(0.6, a[k + 1]))]));

  const run = res.runs[method];
  const best = (m: Method) => {
    const a = res.runs[m].testErr;
    let b = 1;
    let bt = 0;
    for (let k = 0; k < 300; k++)
      if (a[k] < b) {
        b = a[k];
        bt = k + 1;
      }
    return { b, bt };
  };
  const bm = best(method);
  const pull = run.pulls.get(snap)!;
  const px = (v: number) => r2(((v + 1) / 2) * P);
  const py = (v: number) => r2(((1 - v) / 2) * P);
  const rr = Math.sqrt(2 / Math.PI);
  const circ = pathOf(Array.from({ length: 97 }, (_, i) => [px(rr * Math.cos((2 * Math.PI * i) / 96)), py(rr * Math.sin((2 * Math.PI * i) / 96))]));

  const reset = () => {
    setRho(0.2);
    setMethod('ada');
    setSnap(100);
  };

  const fin = (m: Method) => res.runs[m].testErr[299];
  const msg =
    nNoisy === 0
      ? (en ? 'Without noise, all three methods end with similar true error and none worsens with more rounds: there is nothing to memorize here.' : 'Sin ruido, los tres métodos acaban con un error verdadero parecido y ninguno empeora al añadir rondas: aquí no hay nada que memorizar.')
      : (en ? `With ${nNoisy} flipped labels (${pct(nNoisy / N, 0)}), AdaBoost drops to ${pct(best('ada').b, 1)} at round ${best('ada').bt} and rises to ${pct(fin('ada'), 1)} by round 300. Unclipped LogitBoost with logistic loss ends at ${pct(fin('logit'), 1)}${fin('logit') >= 0.9 * fin('ada') ? ': changing convex loss is not enough' : ''}. Clipping $|z| \\le 2$ dampens the pull of hopeless points and ends at ${pct(fin('logit2'), 1)}.` : `Con ${nNoisy} etiquetas invertidas (${pct(nNoisy / N, 0)}), AdaBoost baja hasta ${pct(best('ada').b, 1)} en la ronda ${best('ada').bt} y sube a ${pct(fin('ada'), 1)} en la 300. LogitBoost sin truncar, con pérdida logística, acaba en ${pct(fin('logit'), 1)}${fin('logit') >= 0.9 * fin('ada') ? ': cambiar la pérdida convexa no basta' : ''}. Truncar $|z| \\le 2$ apaga el tirón de los puntos sin remedio y acaba en ${pct(fin('logit2'), 1)}.`);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Increase noise and compare curves. Choose a method and round to see each point’s pull (area) and flipped labels (rings)." : "Sube el ruido y compara las curvas. Elige un método y una ronda para ver, en el panel de puntos, cuánto tira cada punto (área) y cuáles tienen la etiqueta invertida (anillo)."}
      controls={
        <>
          <Slider label={en ? "Flipped labels $\\rho$" : "Etiquetas invertidas $\\rho$"} value={rho} min={0} max={0.3} step={0.05} onChange={setRho} format={(v) => pct(v, 0)} color="var(--accent)" />
          <Segmented label={en ? "Method (point panel)" : "Método (panel de puntos)"} value={method} onChange={setMethod} options={METHODS} />
          <Segmented label={en ? "After" : "Tras"} value={String(snap)} onChange={(v) => setSnap(Number(v) as Snap)} options={SNAPS.map((k) => ({ value: String(k), label: `${k} ${en ? 'rounds' : 'rondas'}` }))} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Flipped labels" : "Etiquetas invertidas"} value={`${nNoisy} ${en ? 'of' : 'de'} ${N}`} />
          <Readout label={en ? `True error after ${snap} rounds` : `Error verdadero tras ${snap} rondas`} value={pct(run.testErr[snap - 1], 1)} color={COLOR[method]} emphasis />
          <Readout label={en ? "Minimum (round)" : "Mínimo (ronda)"} value={`${pct(bm.b, 1)} (${bm.bt})`} color={COLOR[method]} />
          <Readout label={en ? "Total pull of noisy points" : "Tirón total de los ruidosos"} value={pct(run.share[snap], 1)} color={COLOR[method]} />
          <Readout label={en ? "Fraction noisy (uniform pull)" : "Fracción de ruidosos (tirón uniforme)"} value={pct(nNoisy / N, 1)} color="var(--ink-3)" />
          <Callout tone={nNoisy === 0 ? 'info' : 'warn'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'grid', gridTemplateColumns: wide ? `${P}px minmax(0, 1fr)` : 'minmax(0, 1fr)', gap: 18 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? `${NAME[method]}: pull of each point after ${snap} rounds` : `${NAME[method]}: tirón de cada punto tras ${snap} rondas`}</div>
          <svg viewBox={`0 0 ${P} ${P}`} width={P} height={P} style={{ display: 'block', maxWidth: '100%', background: 'var(--viz-surface)', borderRadius: 6, border: '1px solid var(--viz-grid)' }} role="img" aria-label={en ? "Training points with area proportional to pull; rings indicate flipped labels" : "Puntos de entrenamiento con área proporcional a su tirón; anillo en los de etiqueta invertida"}>
            <path d={circ} fill="none" stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 4" opacity={0.6} />
            {Array.from(res.y).map((c, i) => {
              const r = Math.min(15, Math.max(1.4, 4 * Math.sqrt(N * pull[i])));
              return (
                <circle
                  key={i}
                  cx={px(base.d.X[0][i])}
                  cy={py(base.d.X[1][i])}
                  r={r2(r)}
                  fill={c > 0 ? 'var(--viz-2)' : 'var(--viz-1)'}
                  fillOpacity={0.75}
                  stroke={res.noisy[i] ? 'var(--ink)' : 'var(--viz-surface)'}
                  strokeWidth={res.noisy[i] ? 1.8 : 0.6}
                />
              );
            })}
          </svg>
          <Legend
            items={[
              { label: en ? "label +1" : "etiqueta +1", color: 'var(--viz-2)', kind: 'dot' },
              { label: en ? "label −1" : "etiqueta −1", color: 'var(--viz-1)', kind: 'dot' },
              { label: en ? "ring: flipped label" : "anillo: etiqueta invertida", color: 'var(--ink)', kind: 'line' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'True error versus rounds (log axis)' : 'Error verdadero frente a las rondas (eje logarítmico)'}</div>
          <Frame width={CW} height={Hc} m={mg} sx={sx} sy={syE} xTicks={xT} yTicks={yTE} xLabel={en ? "rounds" : "rondas"} ariaLabel={en ? "True error versus rounds for all three methods" : "Error verdadero frente a las rondas para los tres métodos"}>
            {(['ada', 'logit', 'logit2'] as Method[]).map((m) => {
              const b = best(m);
              return (
                <g key={m}>
                  <path d={errPath(res.runs[m].testErr)} fill="none" stroke={COLOR[m]} strokeDasharray={DASH[m]} strokeWidth={m === method ? 2.6 : 1.6} opacity={m === method ? 1 : 0.75} />
                  <circle cx={sx(b.bt)} cy={syE(b.b)} r={3.5} fill={COLOR[m]} stroke="var(--viz-surface)" strokeWidth={1.2} />
                </g>
              );
            })}
            <line x1={sx(snap)} x2={sx(snap)} y1={syE(0)} y2={syE(0.4)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
          </Frame>
          <div style={{ ...panelTitle, marginTop: '0.5rem' }}>{en ? 'Fraction of total pull exerted by noisy points' : 'Fracción del tirón total que ejercen los puntos ruidosos'}</div>
          <Frame width={CW} height={Hc} m={mg} sx={sx} sy={syS} xTicks={xT} yTicks={yTS} xLabel={en ? 'rounds' : 'rondas'} ariaLabel={en ? "Fraction of pull on noisy points versus rounds" : "Fracción del tirón sobre los puntos ruidosos frente a las rondas"}>
            {nNoisy > 0 && (
              <>
                <line x1={sx(1)} x2={sx(300)} y1={syS(nNoisy / N)} y2={syS(nNoisy / N)} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="2 3" />
                <SvgText x={CW - mg.r - 4} y={syS(nNoisy / N) + 13} anchor="end" size={10} color="var(--ink-3)">
                  {en ? 'if all pulled equally' : 'si todos tiraran igual'}
                </SvgText>
              </>
            )}
            {(['ada', 'logit', 'logit2'] as Method[]).map((m) => (
              <path key={m} d={sharePath(res.runs[m].share)} fill="none" stroke={COLOR[m]} strokeDasharray={DASH[m]} strokeWidth={m === method ? 2.6 : 1.6} opacity={m === method ? 1 : 0.75} />
            ))}
            <line x1={sx(snap)} x2={sx(snap)} y1={syS(0)} y2={syS(0.6)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
          </Frame>
          <Legend items={(['ada', 'logit', 'logit2'] as Method[]).map((m) => ({ label: `${NAME[m]} (${m === 'ada' ? (en ? 'solid' : 'continua') : m === 'logit' ? (en ? 'long dashes' : 'guiones largos') : (en ? 'dots' : 'puntos')})`, color: COLOR[m], kind: m === 'ada' ? 'line' as const : 'dash' as const }))} />
        </div>
      </div>
    </Widget>
  );
}
