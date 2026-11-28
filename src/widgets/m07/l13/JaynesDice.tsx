import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Segment,
  Polygon,
  PointMark,
  FunctionGraph,
  Slider,
  Toggle,
  Segmented,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  rng,
  useNarrow,
  usePlot,
  type Vec2,
} from '@/widgets/kit';
import { ClientOnly, PlotText, entropyBits, hitAndRun, kl, logsumexp, logits, maxent, num, panelTitleStyle, projectPolytope, px, useMounted, LN2 } from './lib';

/*
  Interactivo 1 de m07-l13: el dado de Jaynes.
  Pregunta: si solo sé que la media de un dado es μ, ¿qué distribución debo usar sin inventar nada más?
  El lector fija μ (y, si quiere, también la varianza). La distribución de máxima entropía p* (contorno gris) es de
  Gibbs, p*(k) ∝ exp(λk) o exp(λ₁k + λ₂k²). Las barras azules son una propuesta q con los mismos momentos: se
  arrastran y las demás se reajustan para seguir cumpliendo las restricciones. Lectura clave: H(p*) − H(q) = D(q‖p*),
  siempre ≥ 0. Debajo, la entropía de 300 distribuciones compatibles al azar (todas a la izquierda de H*) y el dual
  g(λ) = log Z(λ) − λμ, cuyo mínimo es λ*; en μ = 1 o μ = 6 el dual no tiene mínimo.
*/

const K = [1, 2, 3, 4, 5, 6];
const K2 = K.map((k) => k * k);
const HMAX = Math.log2(6);
type Kind = 'two' | 'ramp' | 'random' | 'custom';

function constraints(mu: number, useVar: boolean, s2: number) {
  const A = [K.map(() => 1), K];
  const b = [1, mu];
  if (useVar) {
    A.push(K2);
    b.push(s2 + mu * mu);
  }
  return { A, b };
}

/** Rango de varianzas posibles en {1..6} con media μ: mínimo con dos caras contiguas, máximo con las caras 1 y 6. */
function varRange(mu: number): [number, number] {
  const a = Math.floor(mu);
  const b = Math.ceil(mu);
  return [(mu - a) * (b - mu), (mu - 1) * (6 - mu)];
}

function twoFaces(mu: number): number[] {
  const a = Math.min(5, Math.floor(mu));
  const w = mu - a; // peso de la cara a + 1
  return K.map((k) => (k === a ? 1 - w : k === a + 1 ? w : 0));
}

function ramp(mu: number): number[] {
  // p_k = 1/6 + c (k − 3.5): la menor modificación lineal de la uniforme con media μ
  const c = (mu - 3.5) / 17.5;
  return K.map((k) => 1 / 6 + c * (k - 3.5));
}

export default function JaynesDice({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mu, setMu] = useState(4.5);
  const [useVar, setUseVar] = useState(false);
  const [s2, setS2] = useState(1);
  const [kind, setKind] = useState<Kind>('two');
  const [q, setQ] = useState<number[]>(twoFaces(4.5));
  const [seed, setSeed] = useState(7);
  const narrow = useNarrow();
  const mounted = useMounted();

  const edge = mu <= 1.0001 || mu >= 5.9999;
  const varOn = useVar && !edge;
  const [vmin, vmax] = varRange(mu);
  const s2c = Math.min(vmax - 0.03, Math.max(vmin + 0.03, s2));

  const sol = useMemo(() => {
    if (edge) {
      const p = K.map((k) => (Math.abs(k - mu) < 0.01 ? 1 : 0));
      return { lam: [mu > 3.5 ? Infinity : -Infinity], p, ok: true, iters: 0 };
    }
    const F = varOn ? [K, K2] : [K];
    const m = varOn ? [mu, s2c + mu * mu] : [mu];
    return maxent(F, m);
  }, [mu, varOn, s2c, edge]);
  const pStar = sol.p;

  // muestras compatibles (solo en el cliente: aleatoriedad y logaritmos)
  const samples = useMemo(() => {
    if (edge || !mounted) return [] as number[][];
    const { A } = constraints(mu, varOn, s2c);
    return hitAndRun(pStar, A, 300, rng(seed), 4);
  }, [mu, varOn, s2c, edge, pStar, seed, mounted]);

  const presetQ = (k: Kind, m: number, v: boolean, s: number, prev: number[], p0: number[]): number[] => {
    if (m <= 1.0001 || m >= 5.9999) return K.map((x) => (Math.abs(x - m) < 0.01 ? 1 : 0));
    const { A, b } = constraints(m, v, s);
    let y: number[];
    if (k === 'two') y = twoFaces(m);
    else if (k === 'ramp') y = ramp(m);
    else if (k === 'random') {
      const smp = hitAndRun(p0, A, 1, rng(seed * 31 + 5), 40);
      return smp[0] ?? p0;
    } else y = prev;
    return projectPolytope(y, A, b) ?? p0;
  };

  // recalcula la propuesta cuando cambian las restricciones (conserva su «forma»)
  const refresh = (m: number, v: boolean, s: number, k: Kind = kind) => {
    const e = m <= 1.0001 || m >= 5.9999;
    const vOn = v && !e;
    const [lo, hi] = varRange(m);
    const sc = Math.min(hi - 0.03, Math.max(lo + 0.03, s));
    const F = vOn ? [K, K2] : [K];
    const mm = vOn ? [m, sc + m * m] : [m];
    const p0 = e ? K.map((x) => (Math.abs(x - m) < 0.01 ? 1 : 0)) : maxent(F, mm).p;
    setQ(presetQ(k, m, vOn, sc, q, p0));
  };

  const onMu = (m: number) => {
    setMu(m);
    refresh(m, useVar, s2);
  };
  const onVar = (v: boolean) => {
    setUseVar(v);
    refresh(mu, v, s2);
  };
  const onS2 = (s: number) => {
    setS2(s);
    refresh(mu, useVar, s);
  };
  const onKind = (k: Kind) => {
    setKind(k);
    if (k === 'random') setSeed((s) => s + 1);
    refresh(mu, useVar, s2, k);
  };

  // arrastrar la barra j: fija q_j y reajusta el resto con el menor cambio que conserva las restricciones
  const drag = (j: number, v: number) => {
    if (edge) return;
    const { A, b } = constraints(mu, varOn, s2c);
    const ej = K.map((_, i) => (i === j ? 1 : 0));
    const tryV = (t: number) => {
      const y = q.map((x, i) => (i === j ? t : x));
      return projectPolytope(y, [...A, ej], [...b, t]);
    };
    const target = Math.max(0, Math.min(1, v));
    let res = tryV(target);
    if (!res) {
      // el valor pedido no es alcanzable: se busca el más cercano que sí lo es
      let ok = q[j];
      let bad = target;
      for (let it = 0; it < 30; it++) {
        const mid = (ok + bad) / 2;
        if (tryV(mid)) ok = mid;
        else bad = mid;
      }
      res = tryV(ok);
    }
    if (res) {
      setKind('custom');
      setQ(res);
    }
  };

  const reset = () => {
    setMu(4.5);
    setUseVar(false);
    setS2(1);
    setKind('two');
    setQ(twoFaces(4.5));
    setSeed(7);
  };

  const Hs = entropyBits(pStar);
  const Hq = entropyBits(q);
  const Dq = kl(q, pStar) / LN2;
  const meanQ = q.reduce((s, x, i) => s + x * K[i], 0);
  const varQ = q.reduce((s, x, i) => s + x * K2[i], 0) - meanQ * meanQ;
  const ymax = Math.max(...pStar, ...q) > 0.68 ? 1.05 : 0.72;
  const below = samples.length ? samples.filter((s) => entropyBits(s) < Hs + 1e-9).length : 0;
  const best = samples.length ? Math.max(...samples.map(entropyBits)) : NaN;

  // dual g(λ) (o un corte por λ₂ = λ₂*) y su mínimo
  const lamStar = sol.lam;
  const dualF = (l: number) => {
    const lam = varOn ? [l, lamStar[1]] : [l];
    const F = varOn ? [K, K2] : [K];
    const m = varOn ? [mu, s2c + mu * mu] : [mu];
    return logsumexp(logits(lam, F)) - lam.reduce((s, v, i) => s + v * m[i], 0);
  };
  const lc = Number.isFinite(lamStar[0]) ? lamStar[0] : mu > 3.5 ? 4 : -4;
  const xr: [number, number] = edge ? (mu > 3.5 ? [-1, 9] : [-9, 1]) : [lc - (varOn ? 1.2 : 3), lc + (varOn ? 1.2 : 3)];
  const yr = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i <= 80; i++) {
      const v = dualF(xr[0] + ((xr[1] - xr[0]) * i) / 80);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    if (edge) lo = Math.min(lo, 0);
    const span = Math.max(0.3, hi - lo);
    return [lo - 0.3 * span, Math.min(hi, lo + 3 * span) + 0.05 * span] as [number, number];
  }, [mu, varOn, s2c, edge, xr[0], xr[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const gStar = edge ? NaN : dualF(lamStar[0]);

  const status = (() => {
    if (edge)
      return {
        tone: 'warn' as const,
        text: en ? `With $\\mu = ${mu > 3.5 ? 6 : 1}$ only one distribution is compatible, always yielding ${mu > 3.5 ? 6 : 1}. The dual has no minimum: it decreases indefinitely and $\\lambda^* = ${mu > 3.5 ? '+' : '-'}\\infty$.` : `Con $\\mu = ${mu > 3.5 ? 6 : 1}$ solo hay una distribución compatible, la que siempre saca ${mu > 3.5 ? 6 : 1}. El dual no tiene mínimo: decrece sin cesar y $\\lambda^* = ${mu > 3.5 ? '+' : '-'}\\infty$.`,
      };
    if (Dq < 1e-4) return { tone: 'good' as const, text: en ? 'Your proposal matches the maximum-entropy distribution: $\\KL(q\\,\\|\\,p^*) = 0$.' : 'Tu propuesta coincide con la de máxima entropía: $\\KL(q\\,\\|\\,p^*) = 0$.' };
    return {
      tone: 'info' as const,
      text: en ? `It meets the same constraints and has ${num(Hs - Hq, 3)} bits less entropy: exactly $\\KL(q\\,\\|\\,p^*)$.` : `Cumple las mismas restricciones y tiene ${num(Hs - Hq, 3)} bits menos de entropía: exactamente $\\KL(q\\,\\|\\,p^*)$.`,
    };
  })();

  const barW = 0.36;
  const kindOpts: { value: Kind; label: string }[] = [
    { value: 'two', label: en ? 'Two faces' : 'Dos caras' },
    { value: 'ramp', label: en ? 'Ramp' : 'Rampa' },
    { value: 'random', label: en ? 'Random' : 'Al azar' },
  ];

  return (
    <Widget
      onReset={reset}
      hint={en ? "Move the mean. Drag the blue bars: the others readjust to preserve the mean (and variance if fixed)." : "Mueve la media. Arrastra las barras azules: las demás se reajustan para conservar la media (y la varianza si la fijas)."}
      controls={
        <>
          <Slider label={en ? "Observed mean $\\mu$" : "Media observada $\\mu$"} value={mu} min={1} max={6} step={0.05} onChange={onMu} />
          <Toggle label={en ? "Also fix variance" : "Fijar también la varianza"} checked={useVar} onChange={onVar} disabled={edge} />
          {varOn && <Slider label={en ? "Variance $\\sigma^2$" : "Varianza $\\sigma^2$"} value={s2c} min={Math.ceil((vmin + 0.03) * 100) / 100} max={Math.floor((vmax - 0.03) * 100) / 100} step={0.01} onChange={onS2} />}
          <Segmented label={en ? "Your proposal $q$" : "Tu propuesta $q$"} options={kind === 'custom' ? [...kindOpts, { value: 'custom', label: en ? 'Yours' : 'Tuya' }] : kindOpts} value={kind} onChange={onKind} />
          <Button onClick={() => { setQ(pStar); setKind('custom'); }} disabled={edge}>
            {en ? 'Copy maximum entropy' : 'Copiar la de máxima entropía'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout
            label={varOn ? '$(\\lambda_1, \\lambda_2)$' : (en ? 'Multiplier $\\lambda$' : 'Multiplicador $\\lambda$')}
            value={varOn ? `(${num(lamStar[0], 3)}, ${num(lamStar[1], 3)})` : num(lamStar[0], 4)}
          />
          <Readout label="$\Ent(p^*)$" value={`${num(Hs, 4)} bits`} color="var(--ink-2)" />
          <Readout label="$\Ent(q)$" value={`${num(Hq, 4)} bits`} color="var(--viz-1)" />
          <Readout label="$\Ent(p^*) - \Ent(q)$" value={`${num(Hs - Hq, 4)} bits`} emphasis />
          <Readout label="$\KL(q\,\|\,p^*)$" value={`${num(Dq, 4)} bits`} emphasis />
          <Readout label={en ? "Mean and variance of $q$" : "Media y varianza de $q$"} value={`${num(meanQ, 3)},  ${num(varQ, 3)}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[0.45, 6.55]} y={[-0.075, ymax]} equal={false} height={narrow ? 230 : 280} grid={false} axes={false} ticks={false} ariaLabel={en ? "Maximum-entropy distribution and draggable proposal" : "Distribución de máxima entropía y propuesta arrastrable"}>
        {[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].filter((v) => v < ymax - 0.05).map((v) => (
          <g key={v}>
            <Segment from={[0.45, v]} to={[6.55, v]} color="var(--viz-grid)" width={1} />
            <PlotText at={[0.45, v]} anchor="start" offset={[2, -7]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
              {v.toFixed(1)}
            </PlotText>
          </g>
        ))}
        <Segment from={[0.45, 0]} to={[6.55, 0]} color="var(--viz-axis)" width={1.25} />
        {K.map((k, i) => (
          <g key={k}>
            <Polygon
              points={[[k - barW, 0], [k + barW, 0], [k + barW, pStar[i]], [k - barW, pStar[i]]]}
              fill="var(--ink-2)"
              fillOpacity={0.08}
              stroke="var(--ink-2)"
              width={1.5}
            />
            <Polygon points={[[k - 0.2, 0], [k + 0.2, 0], [k + 0.2, q[i]], [k - 0.2, q[i]]]} fill="var(--viz-1)" fillOpacity={0.85} stroke="var(--viz-1)" width={1} />
            <PlotText at={[k, 0]} offset={[0, 12]}>
              {String(k)}
            </PlotText>
          </g>
        ))}
        {/* la media como punto de equilibrio */}
        <Polygon points={[[mu, 0], [mu - 0.09, -0.045], [mu + 0.09, -0.045]]} fill="var(--accent)" fillOpacity={1} stroke="var(--accent)" width={1} />
        {K.map((k, i) => (
          <Draggable
            key={`d${k}`}
            value={[k, q[i]] as Vec2}
            onChange={(pt) => drag(i, pt[1])}
            constrain={(pt) => [k, Math.max(0, Math.min(1, pt[1]))]}
            color="var(--viz-1)"
            r={6}
            snap={0.01}
            name={`${en ? 'probability of face' : 'probabilidad de la cara'} ${k}`}
          />
        ))}
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'maximum entropy $p^*$' : 'máxima entropía $p^*$', color: 'var(--ink-2)', kind: 'area' },
            { label: en ? 'your proposal $q$ (draggable)' : 'tu propuesta $q$ (arrastrable)', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'mean $\\mu$' : 'media $\\mu$', color: 'var(--accent)', kind: 'dot' },
          ]}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.75rem', marginTop: '0.5rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitleStyle}>
            <RichText text={en ? "Entropy of 300 random compatible distributions (bits)" : "Entropía de 300 distribuciones compatibles al azar (bits)"} />
          </div>
          <ClientOnly minHeight={120}>
            <Plot x={[0, HMAX + 0.08]} y={[-0.25, 1.05]} equal={false} height={120} grid={false} axes={false} ticks={false} ariaLabel={en ? "Entropies of compatible distributions" : "Entropías de distribuciones compatibles"}>
              <Segment from={[0, 0]} to={[HMAX + 0.08, 0]} color="var(--viz-axis)" width={1.25} />
              {[0, 0.5, 1, 1.5, 2, 2.5].map((v) => (
                <PlotText key={v} at={[v, 0]} anchor={v === 0 ? 'start' : 'middle'} offset={[v === 0 ? 1 : 0, 11]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
                  {v.toFixed(1)}
                </PlotText>
              ))}
              <Dots samples={samples} />
              {!edge && <Segment from={[Hs, -0.02]} to={[Hs, 1.0]} color="var(--ink-2)" width={2} />}
              {!edge && (
                <PlotText at={[Hs, 1.0]} anchor="end" offset={[-4, 2]} style={{ fontSize: 11 }}>
                  {`H* = ${num(Hs, 3)}`}
                </PlotText>
              )}
              <PointMark at={[Hq, 0.5]} color="var(--viz-1)" r={6} />
            </Plot>
          </ClientOnly>
          <div style={{ font: '400 0.74rem var(--font-sans)', color: 'var(--ink-3)', margin: '0 0 0 0.25rem' }}>
            {samples.length ? (en ? `${below} of ${samples.length} below H*; best, ${num(best, 3)} bits. The blue point is your q.` : `${below} de ${samples.length} por debajo de H*; la mejor, ${num(best, 3)} bits. El punto azul es tu q.`) : (en ? 'No samples: only one compatible distribution exists.' : 'Sin muestras: solo hay una distribución compatible.')}
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitleStyle}>
            <RichText text={varOn ? (en ? 'Dual $g(\\lambda) = \\log Z(\\lambda) - \\lambda\\cdot\\mu$, slice $\\lambda_2 = \\lambda_2^*$' : 'Dual $g(\\lambda) = \\log Z(\\lambda) - \\lambda\\cdot\\mu$, corte $\\lambda_2 = \\lambda_2^*$') : 'Dual $g(\\lambda) = \\log Z(\\lambda) - \\lambda\\mu$ (nats)'} />
          </div>
          <ClientOnly minHeight={120}>
          <Plot x={xr} y={yr} equal={false} height={120} grid={false} axes={false} ticks={false} ariaLabel={en ? "Dual function" : "Función dual"}>
            <Segment from={[xr[0], yr[0] + 0.0001]} to={[xr[1], yr[0] + 0.0001]} color="var(--viz-axis)" width={1.25} />
            {edge && <Segment from={[xr[0], 0]} to={[xr[1], 0]} color="var(--ink-3)" width={1} dashed />}
            <FunctionGraph f={dualF} color="var(--accent)" width={2.25} samples={160} />
            {!edge && <Segment from={[lamStar[0], yr[0]]} to={[lamStar[0], gStar]} color="var(--ink-3)" width={1} dashed />}
            {!edge && <PointMark at={[lamStar[0], gStar]} color="var(--accent)" r={5} />}
            {!edge && (
              <PlotText at={[lamStar[0], yr[0]]} anchor="start" offset={[5, -9]} style={{ fontSize: 11 }}>
                {`λ* = ${num(lamStar[0], 3)}`}
              </PlotText>
            )}
            {edge && (
              <PlotText at={[(xr[0] + xr[1]) / 2, 0]} offset={[0, -10]} style={{ fontSize: 11, fontWeight: 400 }}>
                {en ? 'infimum 0, not attained' : 'ínfimo 0, no alcanzado'}
              </PlotText>
            )}
          </Plot>
          </ClientOnly>
          <div style={{ font: '400 0.74rem var(--font-sans)', color: 'var(--ink-3)', margin: '0 0 0 0.25rem' }}>
            {edge ? (en ? 'No minimum: λ escapes to infinity.' : 'Sin mínimo: λ huye hacia el infinito.') : `${en ? 'Minimum' : 'Mínimo'} g(λ*) = ${num(gStar, 4)} nats = H(p*).`}
          </div>
        </div>
      </div>
    </Widget>
  );
}

/** Nube de puntos de las entropías muestreadas (dentro de un Plot). */
function Dots({ samples }: { samples: number[][] }) {
  const { sx, sy } = usePlot();
  return (
    <g fill="var(--viz-3)" opacity={0.55}>
      {samples.map((s, i) => (
        <circle key={i} cx={px(sx(entropyBits(s)))} cy={px(sy(0.12 + 0.72 * ((i * 0.6180339887) % 1)))} r={2.3} />
      ))}
    </g>
  );
}
