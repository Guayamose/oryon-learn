import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, LineChart, Player, useStepper, useNarrow, num, r2 } from '@/widgets/kit';
import { coordTrace, COL, type AdaptId } from './lib';

/*
  Interactivo 2 de m06-l20: pasos por coordenada.
  Pregunta: ¿cómo consigue un método adaptativo que dos parámetros con escalas de gradiente de 100 a 1 avancen a la vez?
  Cuadrática f = ½ (a₁ (x₁ − 1)² + a₂ (x₂ − 1)²) con a₁/a₂ elegido por el lector. En cada iteración se ven, por coordenada,
  el gradiente, la raíz del acumulador, el multiplicador η/(√v + ε) y el paso real, en escala logarítmica, junto al error
  de cada coordenada frente al de SGD con su mayor paso estable. El lector cambia el método, η, β₂ y ε y comprueba
  dónde acaba la adaptación (ε grande: vuelve SGD) y qué hace el ruido.
*/

const T = 150;
const SEED = 5;
const METHODS: { value: AdaptId; label: string }[] = [
  { value: 'adam', label: 'Adam' },
  { value: 'rmsprop', label: 'RMSProp' },
  { value: 'adagrad', label: 'AdaGrad' },
];

const sci = (v: number) => {
  if (!Number.isFinite(v) || v === 0) return '0';
  let e = Math.floor(Math.log10(Math.abs(v)));
  let m = v / Math.pow(10, e);
  if (Math.round(m * 10) / 10 >= 10) {
    m /= 10;
    e += 1;
  }
  if (e >= -2 && e <= 3) return num(v, e >= 1 ? 0 : e >= 0 ? 1 : 3);
  return `${num(m, 1)}e${e < 0 ? '−' : ''}${Math.abs(e)}`;
};

/** Barras en escala logarítmica para las dos coordenadas: las alturas son log(v) entre `lo` y `hi`. */
function LogBars({ values, lo, hi, en }: { values: [number, number]; lo: number; hi: number; en: boolean }) {
  const W = 100;
  const H = 64;
  const l0 = Math.log10(lo);
  const l1 = Math.log10(hi);
  const h = (v: number) => (v <= lo ? 0 : Math.min(1, (Math.log10(v) - l0) / (l1 - l0)) * (H - 4));
  const decades: number[] = [];
  for (let e = Math.ceil(l0); e <= Math.floor(l1); e++) decades.push(e);
  const cols = [COL.x1, COL.x2];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={64} role="img" aria-label={en ? 'Log-scale bars for the two coordinates' : 'Barras en escala logarítmica de las dos coordenadas'} style={{ display: 'block' }}>
      {decades.map((e) => {
        const y = r2(H - 2 - ((e - l0) / (l1 - l0)) * (H - 4));
        return <line key={e} x1={0} x2={W} y1={y} y2={y} stroke="var(--grid)" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />;
      })}
      {values.map((v, i) => {
        const hh = r2(h(v));
        return <rect key={i} x={r2(14 + i * 38)} y={r2(H - 2 - hh)} width={26} height={hh} fill={cols[i]} rx={1.5} />;
      })}
      <line x1={0} x2={W} y1={H - 2} y2={H - 2} stroke="var(--axis)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default function PerCoordinateSteps({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [method, setMethod] = useState<AdaptId>('adam');
  const [logRatio, setLogRatio] = useState(2);
  const [logEta, setLogEta] = useState(-1);
  const [beta1, setBeta1] = useState(0.9);
  const [beta2, setBeta2] = useState(0.999);
  const [logEps, setLogEps] = useState(-8);
  const [sigma, setSigma] = useState(0);
  const narrow = useNarrow();

  const a: [number, number] = [Math.pow(10, logRatio), 1];
  const eta = Math.pow(10, logEta);
  const eps = Math.pow(10, logEps);

  const tr = useMemo(() => coordTrace(method, a, eta, beta1, beta2, eps, sigma, T, SEED), [method, logRatio, eta, beta1, beta2, eps, sigma]);

  const sgd = useMemo(() => {
    const eS = 1 / a[0];
    const x = [0, 0];
    const err: [number, number][][] = [[[0, 1]], [[0, 1]]];
    // SGD sin ruido con el paso 1/a_max, el que resuelve en un paso la coordenada rápida (el óptimo, 2/(a1 + a2), apenas lo duplica)
    for (let t = 1; t <= T; t++) {
      for (let i = 0; i < 2; i++) {
        x[i] -= eS * a[i] * (x[i] - 1);
        err[i].push([t, Math.max(Math.abs(x[i] - 1), 1e-12)]);
      }
    }
    return err;
  }, [logRatio]);

  const stepper = useStepper(T, { interval: 90, startAtEnd: false });
  useEffect(() => stepper.setStep(4), []); // arranca en t = 5, cuando ya hay historia
  const t = Math.min(T, stepper.step + 1); // iteración mostrada (1..T)
  const i = t - 1;

  const mag = (arr: number[][]) => arr.map((r) => r.map(Math.abs));
  const gAbs = useMemo(() => mag(tr.g), [tr]);
  const dxAbs = useMemo(() => mag(tr.dx), [tr]);
  const domain = (arr: number[][]): [number, number] => {
    let hi = 0;
    for (const r of arr) for (const v of r) if (Number.isFinite(v)) hi = Math.max(hi, v);
    hi = Math.max(hi, 1e-9) * 2;
    return [hi / 1e6, hi];
  };
  const doms = useMemo(() => ({ g: domain(gAbs), s: domain(tr.sqrtV), m: domain(tr.mult), d: domain(dxAbs) }), [tr, gAbs, dxAbs]);

  const errSeries = [0, 1].map((k) => ({
    name: k === 0 ? `coord. 1 (${method === 'adam' ? 'Adam' : method === 'rmsprop' ? 'RMSProp' : 'AdaGrad'})` : `coord. 2 (${method === 'adam' ? 'Adam' : method === 'rmsprop' ? 'RMSProp' : 'AdaGrad'})`,
    color: k === 0 ? COL.x1 : COL.x2,
    // discontinua la segunda: con Adam las dos curvas coinciden y así se ven ambas
    dashed: k === 1,
    points: tr.x.map((p, j) => [j, Math.max(Math.abs(p[k] - 1), 1e-12)] as [number, number]),
  }));
  const sgdSlow = { name: en ? 'coord. 2 (SGD, step 1/a₁)' : 'coord. 2 (SGD, paso 1/a₁)', color: 'var(--ink-2)', dashed: true, points: sgd[1] };

  const ratioMult = tr.mult[i][1] / tr.mult[i][0];
  const ratioA = a[0] / a[1];
  const err1 = Math.abs(tr.x[t][0] - 1);
  const err2 = Math.abs(tr.x[t][1] - 1);

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (en) {
  if (ratioA > 3 && ratioMult < 0.5 * ratioA) {
    status = { tone: 'warn', text: 'With $\\varepsilon$ comparable to $\\sqrt{v}$ the multiplier stops adapting: the small-gradient coordinate remains at $\\eta/\\varepsilon$, a fixed step like SGD, and that coordinate again advances slowly.' };
  } else if (sigma > 0.05) {
    status = { tone: 'info', text: 'With noise, $v$ estimates $E[g^2]$, the squared mean plus variance. Near the minimum the mean vanishes but variance does not: $\\sqrt{v}$ stops falling, the step does not vanish, and error remains in a band set by $\\eta$.' };
  } else if (method === 'adagrad') {
    status = { tone: 'info', text: 'AdaGrad accumulates without forgetting: the multiplier can only decrease. Here it compensates each coordinate’s scale, but with $\\eta$ small it slows before arriving.' };
  } else {
    status = { tone: 'good', text: 'The multipliers adjust to each gradient’s scale: the large-gradient coordinate receives a step about $' + sci(ratioA) + '$ times smaller, and both advance together.' };
  }
  } else {
  if (ratioA > 3 && ratioMult < 0.5 * ratioA) {
    status = { tone: 'warn', text: 'Con $\\varepsilon$ comparable a $\\sqrt{v}$ el multiplicador deja de adaptarse: el de la coordenada de gradiente pequeño se queda en $\\eta/\\varepsilon$, un paso fijo como el de SGD, y esa coordenada vuelve a avanzar despacio.' };
  } else if (sigma > 0.05) {
    status = { tone: 'info', text: 'Con ruido, $v$ estima $E[g^2]$, la media al cuadrado más la varianza. Cerca del mínimo la media se anula pero la varianza no: $\\sqrt{v}$ deja de bajar, el paso no se apaga y el error se queda en una banda que fija $\\eta$.' };
  } else if (method === 'adagrad') {
    status = { tone: 'info', text: 'AdaGrad acumula sin olvidar: el multiplicador solo puede bajar. Aquí compensa la escala de cada coordenada, pero con $\\eta$ pequeño se frena antes de llegar.' };
  } else {
    status = { tone: 'good', text: 'Los multiplicadores se ajustan solos a la escala de cada gradiente: la coordenada de gradiente grande recibe un paso unas $' + sci(ratioA) + '$ veces menor, y las dos avanzan a la vez.' };
  }
  }

  const reset = () => {
    setMethod('adam');
    setLogRatio(2);
    setLogEta(-1);
    setBeta1(0.9);
    setBeta2(0.999);
    setLogEps(-8);
    setSigma(0);
    stepper.setPlaying(false);
    stepper.setStep(4);
  };

  const panels: { title: string; vals: [number, number]; dom: [number, number] }[] = [
    { title: en ? '$|g_i|$ gradient' : '$|g_i|$ gradiente', vals: [gAbs[i][0], gAbs[i][1]], dom: doms.g },
    { title: en ? String.raw`$\sqrt{v_i}$ accumulator` : String.raw`$\sqrt{v_i}$ acumulador`, vals: [tr.sqrtV[i][0], tr.sqrtV[i][1]], dom: doms.s },
    { title: en ? String.raw`$\eta/(\sqrt{v_i}+\varepsilon)$ multiplier` : String.raw`$\eta/(\sqrt{v_i}+\varepsilon)$ multiplicador`, vals: [tr.mult[i][0], tr.mult[i][1]], dom: doms.m },
    { title: en ? String.raw`$|\Delta x_i|$ actual step` : String.raw`$|\Delta x_i|$ paso real`, vals: [dxAbs[i][0], dxAbs[i][1]], dom: doms.d },
  ];

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Play and see how each coordinate’s multiplier compensates for its gradient. Then increase ε until adaptation stops, or add noise." : "Reproduce y mira cómo el multiplicador de cada coordenada compensa su gradiente. Después sube ε hasta que dejen de adaptarse, o añade ruido."}
      controls={
        <>
          <Segmented<AdaptId> label={en ? "Method" : "Método"} value={method} onChange={(m) => { setMethod(m); stepper.setStep(0); }} options={METHODS} />
          <Slider label={en ? "Scale ratio $a_1/a_2$" : "Cociente de escalas $a_1/a_2$"} value={logRatio} min={0} max={3} step={0.01} onChange={setLogRatio} format={(v) => num(Math.pow(10, v), 0)} />
          <Slider label={en ? "Step $\\eta$" : "Paso $\\eta$"} value={logEta} min={-2.5} max={0.5} step={0.01} onChange={setLogEta} format={(v) => num(Math.pow(10, v), 3)} />
          {method === 'adam' && <Slider label="$\beta_1$" value={beta1} min={0} max={0.99} step={0.005} onChange={setBeta1} format={(v) => num(v, 3)} />}
          {method !== 'adagrad' && <Slider label="$\beta_2$" value={beta2} min={0.5} max={0.9995} step={0.0005} onChange={setBeta2} format={(v) => num(v, 4)} />}
          <Slider label="$\varepsilon$" value={logEps} min={-8} max={1} step={0.05} onChange={setLogEps} format={(v) => `1e${v < 0 ? '−' : ''}${num(Math.abs(v), 1)}`} />
          <Slider label={en ? "Relative noise $\\sigma$" : "Ruido relativo $\\sigma$"} value={sigma} min={0} max={1} step={0.01} onChange={setSigma} format={(v) => num(v, 2)} />
          <Player locale={locale} stepper={stepper} label={() => `t = ${t}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Multiplier, coord. 1" : "Multiplicador, coord. 1"} value={sci(tr.mult[i][0])} color={COL.x1} />
          <Readout label={en ? "Multiplier, coord. 2" : "Multiplicador, coord. 2"} value={sci(tr.mult[i][1])} color={COL.x2} />
          <Readout label={en ? "Multiplier ratio" : "Cociente de multiplicadores"} value={`${sci(ratioMult)}`} emphasis />
          <Readout label={en ? "Scale ratio $a_1/a_2$" : "Cociente de escalas $a_1/a_2$"} value={sci(ratioA)} />
          <Readout label={en ? "Error $|x_i - 1|$ at $t$" : "Error $|x_i - 1|$ en $t$"} value={`${sci(err1)} ${en ? 'and' : 'y'} ${sci(err2)}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))', gap: '0.6rem 0.7rem', minWidth: 0 }}>
        {panels.map((p) => (
          <div key={p.title} style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', lineHeight: 1.25, minHeight: '2.1em' }}>
              <RichText text={p.title} />
            </div>
            <LogBars en={en} values={p.vals} lo={p.dom[0]} hi={p.dom[1]} />
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4, fontSize: '0.72rem', fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ color: COL.x1 }}>{sci(p.vals[0])}</span>
              <span style={{ color: COL.x2 }}>{sci(p.vals[1])}</span>
            </div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)', margin: '0.25rem 0 0.5rem' }}>{en ? 'Log-scale bars, each panel with a fixed range throughout the run. Orange: coordinate 1 (large scale). Teal: coordinate 2.' : 'Barras en escala logarítmica, cada panel con su rango fijo durante toda la ejecución. Naranja: coordenada 1 (escala grande). Aguamarina: coordenada 2.'}</div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
          <RichText text={en ? "Error $|x_i - 1|$ for each coordinate, on a log scale" : "Error $|x_i - 1|$ de cada coordenada, en escala logarítmica"} />
        </div>
        <LineChart
          height={narrow ? 210 : 270}
          marker={t}
          series={[...errSeries, sgdSlow]}
          x={{ label: en ? 'iteration t' : 'iteración t', domain: [0, T] }}
          y={{ log: true, domain: [1e-8, 2] }}
        />
      </div>
    </Widget>
  );
}
