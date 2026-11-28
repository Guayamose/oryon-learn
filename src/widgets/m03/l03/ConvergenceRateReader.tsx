import { useMemo, useState } from 'react';
import { Widget, LineChart, Segmented, Toggle, Select, Slider, Readout, Callout, RichText, ControlGroup, useNarrow } from '@/widgets/kit';
import { newtonErrors, cosErrors, sciTex, fx } from './lib';

/*
  Interactivo 2 de m03-l03: leer la velocidad de convergencia.
  Pregunta: ¿cómo se reconoce a simple vista si un error decrece de forma sublineal, lineal o cuadrática?
  El lector superpone seis sucesiones de error y cambia entre escala lineal, semilogarítmica y log-log. Descubre que
  la lineal es una recta en semilog con pendiente log₁₀ r, que la cuadrática se desploma (los dígitos se duplican)
  y que la sublineal solo se endereza en log-log, con pendiente −p. Las lecturas, para la sucesión analizada y el
  paso k elegido, son exactamente las cantidades de las definiciones: eₖ₊₁/eₖ, eₖ₊₁/eₖ² y el orden estimado.
*/

const K = 60;
const FLOOR = 1e-16;

type Key = 'inv' | 'inv2' | 'g09' | 'g05' | 'newton' | 'cos';
interface Seq {
  key: Key;
  name: string;
  label: string;
  color: string;
  e: number[]; // e[k], k = 0..K (NaN si no está definido)
  verdict: string;
}

function build(): Seq[] {
  const kk = Array.from({ length: K + 1 }, (_, k) => k);
  const nw = newtonErrors(K);
  const cs = cosErrors(K);
  return [
    { key: 'inv', name: '1/k', label: '$e_k = 1/k$', color: 'var(--viz-1)', e: kk.map((k) => (k === 0 ? NaN : 1 / k)), verdict: '$e_{k+1}/e_k = k/(k+1) \\to 1$: **sublineal**. En semilog se curva cada vez más plana; en log-log es una recta de pendiente $-1$.' },
    { key: 'inv2', name: '1/k²', label: '$e_k = 1/k^2$', color: 'var(--viz-7)', e: kk.map((k) => (k === 0 ? NaN : 1 / (k * k))), verdict: 'El cociente también tiende a 1: **sublineal**, aunque más rápida que $1/k$. En log-log, recta de pendiente $-2$.' },
    { key: 'g09', name: '0.9ᵏ', label: '$e_k = 0.9^k$', color: 'var(--viz-2)', e: kk.map((k) => 0.9 ** k), verdict: 'Cociente constante $0.9$: **Q-lineal con tasa 0.9**. Recta en semilog de pendiente $\\log_{10} 0.9 \\approx -0.046$: una cifra cada 22 pasos.' },
    { key: 'g05', name: '0.5ᵏ', label: '$e_k = 0.5^k$', color: 'var(--viz-3)', e: kk.map((k) => 0.5 ** k), verdict: 'Cociente constante $0.5$: **Q-lineal con tasa 0.5**, un bit por paso. Pendiente $\\log_{10} 0.5 \\approx -0.301$ en semilog.' },
    { key: 'newton', name: 'Newton √2', label: 'Newton para $\\sqrt 2$', color: 'var(--viz-5)', e: nw, verdict: '$e_{k+1}/e_k \\to 0$ y $e_{k+1}/e_k^2 \\to 1/(2\\sqrt 2) \\approx 0.354$: **cuadrática**. Las cifras correctas se duplican en cada paso.' },
    { key: 'cos', name: 'x = cos x', label: 'Punto fijo de $\\cos x$', color: 'var(--viz-4)', e: cs, verdict: 'El cociente tiende a $|\\cos\' x^*| = \\sin x^* \\approx 0.674$: **Q-lineal con tasa 0.674**, la derivada de la iteración en el punto fijo.' },
  ];
}

type Scale = 'lin' | 'semilog' | 'loglog';

export default function ConvergenceRateReader({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const verdictsEn: Record<Key, string> = {
    inv: '$e_{k+1}/e_k = k/(k+1) \\to 1$: **sublinear**. In semilog it flattens; in log-log it is a line of slope $-1$.',
    inv2: 'The ratio also tends to 1: **sublinear**, though faster than $1/k$. In log-log, a line of slope $-2$.',
    g09: 'Constant ratio $0.9$: **Q-linear at rate 0.9**. Semilog slope $\\log_{10} 0.9 \\approx -0.046$: one digit every 22 steps.',
    g05: 'Constant ratio $0.5$: **Q-linear at rate 0.5**, one bit per step. Semilog slope $\\log_{10} 0.5 \\approx -0.301$.',
    newton: '$e_{k+1}/e_k \\to 0$ and $e_{k+1}/e_k^2 \\to 1/(2\\sqrt 2) \\approx 0.354$: **quadratic**. Correct digits double each step.',
    cos: 'The ratio tends to $|\\cos\' x^*| = \\sin x^* \\approx 0.674$: **Q-linear at rate 0.674**, the iteration derivative at the fixed point.',
  };
  const seqs = useMemo(build, []);
  const [scale, setScale] = useState<Scale>('semilog');
  const [shown, setShown] = useState<Record<Key, boolean>>({ inv: true, inv2: true, g09: true, g05: true, newton: true, cos: true });
  const [focus, setFocus] = useState<Key>('newton');
  const [k, setK] = useState(3);
  const narrow = useNarrow();

  const f = seqs.find((s) => s.key === focus)!;
  const e = f.e;
  const valid = (j: number) => j >= 0 && j <= K && Number.isFinite(e[j]) && e[j] > 0;
  const kMin = focus === 'inv' || focus === 'inv2' ? 2 : 1;
  // último k analizable: e_{k+1} por encima del suelo de doble precisión
  let kMax = K - 1;
  while (kMax > kMin && !(e[kMax + 1] > 1e-300)) kMax--;
  const kk = Math.min(Math.max(k, kMin), kMax);
  const ek = e[kk];
  const ek1 = e[kk + 1];
  const ekm = e[kk - 1];
  const ratio = ek1 / ek;
  const quad = ek1 / (ek * ek);
  const order = valid(kk - 1) ? Math.log(ek1 / ek) / Math.log(ek / ekm) : NaN;
  const slopeSemi = Math.log10(ratio);
  const slopeLog = kk >= 1 ? Math.log(ratio) / Math.log((kk + 1) / kk) : NaN;
  let need = -1;
  for (let j = 0; j <= K; j++)
    if (e[j] <= 1e-10) {
      need = j;
      break;
    }

  const series = seqs
    .filter((s) => shown[s.key])
    .map((s) => {
      const pts: [number, number][] = [];
      for (let j = 0; j <= K; j++) {
        const v = s.e[j];
        if (!Number.isFinite(v)) continue;
        if (scale === 'loglog' && j === 0) continue;
        if (scale !== 'lin' && v < FLOOR) {
          // la curva sale por el borde inferior donde de verdad lo cruza (interpolación en escala logarítmica),
          // no en el paso siguiente: si no, Newton parecería caer más despacio de lo que cae
          const prev = pts[pts.length - 1];
          if (prev) {
            const lx = (x: number) => (scale === 'loglog' ? Math.log(x) : x);
            const t = (Math.log(prev[1]) - Math.log(FLOOR)) / (Math.log(prev[1]) - Math.log(v));
            const xc = lx(prev[0]) + t * (lx(j) - lx(prev[0]));
            pts.push([Math.round((scale === 'loglog' ? Math.exp(xc) : xc) * 100) / 100, FLOOR]);
          }
          break;
        }
        pts.push([j, v]);
      }
      return { name: s.name, points: pts, color: s.color };
    });

  const reset = () => {
    setScale('semilog');
    setShown({ inv: true, inv2: true, g09: true, g05: true, newton: true, cos: true });
    setFocus('newton');
    setK(3);
  };

  return (
    <Widget
      locale={locale}
      layout="side"
      onReset={reset}
      hint={en ? 'Change scale and find which curves become straight. Choose a sequence and move $k$: the readouts are the quantities in the definitions.' : 'Cambia de escala y busca qué curvas se vuelven rectas. Elige una sucesión y mueve $k$: las lecturas son las cantidades de las definiciones.'}
      controls={
        <>
          <Segmented
            label={en ? 'Scale' : 'Escala'}
            value={scale}
            onChange={setScale}
            options={[
              { value: 'lin', label: en ? 'Linear' : 'Lineal' },
              { value: 'semilog', label: 'Semilog' },
              { value: 'loglog', label: 'Log-log' },
            ]}
          />
          <ControlGroup title={en ? 'Sequences' : 'Sucesiones'}>
            <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '0.15rem 0.6rem' }}>
              {seqs.map((s) => (
                <Toggle key={s.key} label={en ? s.label.replace('Newton para', 'Newton for').replace('Punto fijo de', 'Fixed point of') : s.label} checked={shown[s.key]} color={s.color} onChange={(v) => setShown({ ...shown, [s.key]: v })} />
              ))}
            </div>
          </ControlGroup>
          <Select
            label={en ? 'Analyze' : 'Analizar'}
            value={focus}
            onChange={(v) => {
              setFocus(v);
              setShown({ ...shown, [v]: true });
            }}
            options={seqs.map((s) => ({ value: s.key, label: s.name }))}
          />
          <Slider label={en ? 'Step $k$' : 'Paso $k$'} value={kk} min={kMin} max={kMax} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => String(Math.round(v))} color={f.color} />
        </>
      }
      readouts={
        <>
          <Readout label="$e_k$" value={sciTex(ek, 3)} tex color={f.color} emphasis />
          <Readout label={en ? 'Correct digits at $k$ and $k+1$' : 'Cifras correctas en $k$ y $k+1$'} value={`${fx(-Math.log10(ek), 2)} → ${fx(-Math.log10(ek1), 2)}`} />
          <Readout label={en ? '$e_{k+1}/e_k$ (linear rate)' : '$e_{k+1}/e_k$ (tasa lineal)'} value={sciTex(ratio, 3)} tex />
          <Readout label={en ? '$e_{k+1}/e_k^2$ (quadratic constant)' : '$e_{k+1}/e_k^2$ (constante cuadrática)'} value={sciTex(quad, 3)} tex />
          <Readout label={en ? 'Estimated order $q_k$' : 'Orden estimado $q_k$'} value={Number.isFinite(order) ? fx(order, 3) : (en ? 'unavailable' : 'sin dato')} />
          <Readout label={en ? 'Local slope: semilog / log-log' : 'Pendiente local: semilog / log-log'} value={`${fx(slopeSemi, 3)} / ${Number.isFinite(slopeLog) ? fx(slopeLog, 2) : (en ? 'unavailable' : 'sin dato')}`} />
          <Readout label={en ? 'First $k$ with $e_k \\le 10^{-10}$' : 'Primer $k$ con $e_k \\le 10^{-10}$'} value={need >= 0 ? String(need) : `${en ? 'more than' : 'más de'} ${K}`} />
          <Callout tone="info">
            <RichText text={en ? verdictsEn[f.key] : f.verdict} />
          </Callout>
        </>
      }
    >
      <LineChart
        height={narrow ? 270 : 360}
        marker={scale === 'loglog' && kk === 0 ? undefined : kk}
        series={series}
        x={{ label: scale === 'loglog' ? (en ? 'iteration k (log scale)' : 'iteración k (escala log)') : (en ? 'iteration k' : 'iteración k'), domain: scale === 'loglog' ? [1, K] : [0, K], log: scale === 'loglog' }}
        y={{ label: 'error eₖ', domain: scale === 'lin' ? [0, 1.05] : [FLOOR, 2], log: scale !== 'lin' }}
      />
    </Widget>
  );
}
