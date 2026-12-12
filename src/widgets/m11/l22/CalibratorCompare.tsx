import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Segmented, Toggle, Button, Callout, RichText } from '@/widgets/kit';
import {
  useWidth,
  useNarrow,
  num,
  Frame,
  SvgText,
  scaleOf,
  linearTicks,
  pathOf,
  panelTitle,
  sigmoid,
  logit,
  gTrue,
  sampleCal,
  fitAll,
  excess,
  type Distortion,
  type Calibrator,
} from './lib';

/*
  Interactivo 1 de m11-l22: Platt, isotónica y beta frente a frente.
  Pregunta: ¿qué calibrador conviene según la forma de la distorsión y el tamaño del conjunto de calibración?
  Modelo explícito (lo describe el texto y lo reproduce la celda «El tamaño del conjunto de calibración»): el log-odds
  del modelo es z ~ N(0, 1.8²), su probabilidad s = σ(z) y la verdadera P(Y = 1 | s) = g(s) depende de la distorsión.
  Se simulan n pares (z, y) con rng(seed), se ajustan los tres calibradores con las reglas de la lección y se calcula
  por cuadratura el exceso de Brier E[(ĝ − g)²] y el de log-loss E[KL(g ‖ ĝ)] que añade cada uno.
*/

const DIST: { value: Distortion; label: string }[] = [
  { value: 'asimetrico', label: 'Asimétrica' },
  { value: 'sobreconfiado', label: 'Sobreconfiado' },
  { value: 'infraconfiado', label: 'Infraconfiado' },
  { value: 'meseta', label: 'Meseta' },
  { value: 'calibrado', label: 'Ya calibrado' },
];

const C_PLATT = 'var(--viz-2)';
const C_ISO = 'var(--viz-3)';
const C_BETA = 'var(--viz-5)';
const C_DATA = 'var(--viz-1)';

const SGRID = Array.from({ length: 241 }, (_, i) => 0.002 + (0.996 * i) / 240);
const NBINS = 10;
const N_VAR = 20;

type Method = 'platt' | 'iso' | 'beta';
const METHODS: { key: Method; name: string; color: string }[] = [
  { key: 'platt', name: 'Platt', color: C_PLATT },
  { key: 'iso', name: 'Isotónica', color: C_ISO },
  { key: 'beta', name: 'Beta', color: C_BETA },
];

const fmtE = (v: number) => (Number.isFinite(v) ? num(1e4 * v, 1) : '∞');

export default function CalibratorCompare({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(560, 260);
  const [kind, setKind] = useState<Distortion>('asimetrico');
  const [logN, setLogN] = useState(Math.log10(200));
  const [seed, setSeed] = useState(1);
  const [plattOn, setPlattOn] = useState<'logit' | 'p'>('logit');
  const [showVar, setShowVar] = useState(false);
  const n = Math.round(10 ** logN);

  const smp = useMemo(() => sampleCal(kind, n, 1000 * seed + 7), [kind, n, seed]);
  const fit = useMemo(() => fitAll(smp, plattOn), [smp, plattOn]);
  const exc = useMemo(
    () => ({
      raw: excess(kind, sigmoid),
      platt: excess(kind, fit.platt),
      iso: excess(kind, fit.iso),
      beta: excess(kind, fit.beta),
    }),
    [kind, fit],
  );
  const variants = useMemo(() => {
    if (!showVar) return [];
    return Array.from({ length: N_VAR }, (_, k) => fitAll(sampleCal(kind, n, 1000 * seed + 101 + k), plattOn));
  }, [showVar, kind, n, seed, plattOn]);

  // diagrama de fiabilidad de la muestra de calibración: 10 bins de igual anchura en s
  const bins = useMemo(() => {
    const out: { s: number; f: number; c: number }[] = [];
    const sumS = new Array(NBINS).fill(0);
    const sumY = new Array(NBINS).fill(0);
    const cnt = new Array(NBINS).fill(0);
    for (let i = 0; i < smp.z.length; i++) {
      const s = sigmoid(smp.z[i]);
      const b = Math.min(NBINS - 1, Math.floor(s * NBINS));
      sumS[b] += s;
      sumY[b] += smp.y[i];
      cnt[b] += 1;
    }
    for (let b = 0; b < NBINS; b++) if (cnt[b]) out.push({ s: sumS[b] / cnt[b], f: sumY[b] / cnt[b], c: cnt[b] });
    return out;
  }, [smp]);

  const W = Math.max(260, w);
  const mg = { l: 36, r: 10, t: 10, b: 34 };
  const H = Math.round(Math.min(narrow ? 330 : 400, W * 0.82));
  const sx = scaleOf(0, 1, mg.l, W - mg.r);
  const sy = scaleOf(0, 1, H - mg.b, mg.t);
  const curve = (c: Calibrator) => pathOf(SGRID.map((s) => [sx(s), sy(c(logit(s)))]));
  const truthPath = pathOf(SGRID.map((s) => [sx(s), sy(gTrue(kind, logit(s)))]));
  const maxC = Math.max(...bins.map((b) => b.c));

  // densidad de s (histograma de la muestra) en una tira inferior
  const HH = 46;
  const hist = useMemo(() => {
    const k = 40;
    const c = new Array(k).fill(0);
    for (let i = 0; i < smp.z.length; i++) c[Math.min(k - 1, Math.floor(sigmoid(smp.z[i]) * k))] += 1;
    return c;
  }, [smp]);
  const hMax = Math.max(...hist, 1);

  const best = (['platt', 'iso', 'beta'] as Method[]).reduce((a, b) => (exc[b].brier < exc[a].brier ? b : a), 'platt' as Method);
  const bestName = METHODS.find((m) => m.key === best)!.name;
  const worseThanRaw = (['platt', 'iso', 'beta'] as Method[]).filter((m) => exc[m].brier > exc.raw.brier);
  const status = (() => {
    if (english) {
      const bestEn = best === 'iso' ? 'isotonic' : bestName;
      if (kind === 'calibrado') return { tone: 'warn' as const, text: `The model is already calibrated: any calibrator can only add error. With $n = ${n}$, ${bestEn} causes the least damage. ${plattOn === 'p' ? 'Platt on $p$ does not include the identity: even as $n$ grows, its error does not approach zero.' : ''}` };
      if (worseThanRaw.length) return { tone: 'warn' as const, text: `With $n = ${n}$, ${worseThanRaw.map((m) => m === 'iso' ? 'isotonic' : m).join(' and ')} worsens the uncalibrated model: fitting variance exceeds the bias corrected.` };
      return { tone: 'good' as const, text: `With $n = ${n}$, ${bestEn} wins on excess Brier. ${Number.isFinite(exc.iso.kl) ? '' : 'Isotonic predicts exactly 0 or 1 on an interval where $g$ is strictly between 0 and 1: its expected log-loss is infinite.'}` };
    }
    if (kind === 'calibrado')
      return {
        tone: 'warn' as const,
        text: `El modelo ya está calibrado: cualquier calibrador solo puede añadir error. Con $n = ${n}$, el que menos estropea es ${bestName}. ${plattOn === 'p' ? 'Platt sobre $p$ no contiene la identidad: aunque $n$ crezca, su error no baja a cero.' : ''}`,
      };
    if (worseThanRaw.length)
      return {
        tone: 'warn' as const,
        text: `Con $n = ${n}$, ${worseThanRaw.map((m) => METHODS.find((x) => x.key === m)!.name.toLowerCase()).join(' y ')} ${worseThanRaw.length > 1 ? 'empeoran' : 'empeora'} el modelo sin calibrar: la varianza del ajuste supera al sesgo que corrige.`,
      };
    return {
      tone: 'good' as const,
      text: `Con $n = ${n}$ gana ${bestName} en exceso de Brier. ${Number.isFinite(exc.iso.kl) ? '' : 'La isotónica predice exactamente 0 o 1 en algún tramo con $g$ estrictamente entre 0 y 1: su log-loss esperada es infinita.'}`,
    };
  })();

  const reset = () => {
    setKind('asimetrico');
    setLogN(Math.log10(200));
    setSeed(1);
    setPlattOn('logit');
    setShowVar(false);
  };

  const cell = { fontFamily: 'var(--font-sans)', fontSize: '0.8rem', fontVariantNumeric: 'tabular-nums' as const, padding: '0.12rem 0.3rem', textAlign: 'right' as const };

  return (
    <Widget
      onReset={reset}
      hint={english ? "Choose a distortion and reduce $n$: isotonic becomes stepped and erratic, while Platt stays stable but cannot always follow the truth. “View 20 samples” shows each method’s variance." : "Elige la distorsión y baja $n$: la isotónica se vuelve escalonada y errática, Platt se queda quieta pero no siempre puede seguir a la verdad. «Ver 20 muestras» muestra la varianza de cada método."}
      controls={
        <>
          <Select label={english ? "Model distortion" : "Distorsión del modelo"} value={kind} options={english ? DIST.map((item, i) => ({ ...item, label: ['Asymmetric', 'Overconfident', 'Underconfident', 'Plateau', 'Already calibrated'][i] })) : DIST} onChange={setKind} />
          <Slider label={english ? "Calibration size $n$" : "Tamaño de calibración $n$"} value={logN} min={Math.log10(30)} max={Math.log10(5000)} step={0.01} onChange={setLogN} format={() => String(n)} />
          <Segmented
            label={english ? "Platt on" : "Platt sobre"}
            value={plattOn}
            onChange={setPlattOn}
            options={[
              { value: 'logit', label: 'log-odds $z$' },
              { value: 'p', label: english ? 'probability $s$' : 'probabilidad $s$' },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Button onClick={() => setSeed((s) => s + 1)}>{english ? 'Another sample' : 'Otra muestra'}</Button>
            <Toggle label={english ? "View 20 samples" : "Ver 20 muestras"} checked={showVar} onChange={setShowVar} />
          </div>
        </>
      }
      readouts={
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1fr)', rowGap: '0.1rem' }}>
            <span style={{ ...cell, textAlign: 'left', color: 'var(--ink-3)' }}>× 10⁻⁴</span>
            <span style={{ ...cell, color: 'var(--ink-3)' }}>Brier</span>
            <span style={{ ...cell, color: 'var(--ink-3)' }}>log-loss</span>
            <span style={{ ...cell, textAlign: 'left', color: 'var(--ink-2)' }}>{english ? 'uncalibrated' : 'sin calibrar'}</span>
            <span style={cell}>{fmtE(exc.raw.brier)}</span>
            <span style={cell}>{fmtE(exc.raw.kl)}</span>
            {METHODS.map((m) => (
              <div key={m.key} style={{ display: 'contents' }}>
                <span style={{ ...cell, textAlign: 'left', color: m.color, fontWeight: 600 }}>{english && m.key === 'iso' ? 'Isotonic' : m.name}</span>
                <span style={{ ...cell, fontWeight: m.key === best ? 700 : 400 }}>{fmtE(exc[m.key].brier)}</span>
                <span style={cell}>{fmtE(exc[m.key].kl)}</span>
              </div>
            ))}
          </div>
          <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.78rem', color: 'var(--ink-2)', marginTop: '0.3rem' }}>
            <RichText text={`Platt: $a = ${num(fit.plattParams[0], 2)}$, $b = ${num(fit.plattParams[1], 2)}$ · beta: $a = ${num(fit.betaParams[0], 2)}$, $b = ${num(fit.betaParams[1], 2)}$, $c = ${num(fit.betaParams[2], 2)}$`} />
          </div>
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={english ? `Calibrators fitted on $n = ${n}$ pairs versus the truth $g(s) = \\Pr(Y = 1 \\mid s)$` : `Calibradores ajustados con $n = ${n}$ pares frente a la verdad $g(s) = \\Pr(Y = 1 \\mid s)$`} />
        </div>
        <Frame width={W} height={H} m={mg} sx={sx} sy={sy} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(0, 1, 5)} xLabel={english ? "model probability s" : "probabilidad del modelo s"} ariaLabel={english ? "Fitted calibrators and true probability versus model score" : "Calibradores ajustados y probabilidad verdadera frente a la puntuación del modelo"}>
          <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 4" />
          {variants.map((v, k) => (
            <g key={k} opacity={0.22}>
              <path d={curve(v.platt)} fill="none" stroke={C_PLATT} strokeWidth={1.1} />
              <path d={curve(v.iso)} fill="none" stroke={C_ISO} strokeWidth={1.1} strokeDasharray="2 3" />
              <path d={curve(v.beta)} fill="none" stroke={C_BETA} strokeWidth={1.1} strokeDasharray="9 3 2 3" />
            </g>
          ))}
          {bins.map((b, i) => (
            <circle key={i} cx={sx(b.s)} cy={sy(b.f)} r={2.5 + 6 * Math.sqrt(b.c / maxC)} fill={C_DATA} opacity={0.3} stroke={C_DATA} strokeWidth={1} />
          ))}
          <path d={truthPath} fill="none" stroke="var(--ink-2)" strokeWidth={2.4} strokeDasharray="6 4" />
          <path d={curve(fit.platt)} fill="none" stroke={C_PLATT} strokeWidth={2.4} />
          <path d={curve(fit.beta)} fill="none" stroke={C_BETA} strokeWidth={2.4} strokeDasharray="9 3 2 3" />
          <path d={curve(fit.iso)} fill="none" stroke={C_ISO} strokeWidth={2.4} strokeDasharray="2 3" />
          <SvgText x={sx(0.03)} y={sy(0.94)} size={10.5} weight={500} color="var(--ink-3)">
            {english ? 'diagonal: calibrated' : 'diagonal: calibrado'}
          </SvgText>
        </Frame>
        <div style={{ ...panelTitle, marginTop: '0.2rem' }}>
          <RichText text={english ? "Histogram of $s$ in the calibration sample" : "Histograma de $s$ en la muestra de calibración"} />
        </div>
        <svg viewBox={`0 0 ${W} ${HH}`} width={W} height={HH} role="img" aria-label={english ? "Histogram of calibration scores" : "Histograma de las puntuaciones de calibración"} style={{ display: 'block', maxWidth: '100%' }}>
          {hist.map((c, i) => {
            const x0 = sx(i / hist.length);
            const x1 = sx((i + 1) / hist.length);
            const hh = Math.round(((HH - 6) * c) / hMax * 100) / 100;
            return <rect key={i} x={x0 + 0.5} y={HH - 2 - hh} width={Math.max(0.5, x1 - x0 - 1)} height={hh} fill={C_DATA} opacity={0.45} />;
          })}
          <line x1={mg.l} x2={W - mg.r} y1={HH - 1.5} y2={HH - 1.5} stroke="var(--viz-axis)" strokeWidth={1} />
        </svg>
      </div>
      <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', padding: 0, listStyle: 'none' }}>
        {[
          { label: english ? 'truth $g(s)$' : 'verdad $g(s)$', color: 'var(--ink-2)', dash: '6 4', dot: false },
          { label: english ? 'frequency per bin (size: data count)' : 'frecuencia por bin (tamaño: nº de datos)', color: C_DATA, dash: '', dot: true },
          { label: english ? 'Platt (solid)' : 'Platt (continua)', color: C_PLATT, dash: '', dot: false },
          { label: english ? 'isotonic (dots)' : 'isotónica (puntos)', color: C_ISO, dash: '2 3', dot: false },
          { label: english ? 'beta (dash-dot)' : 'beta (trazo-punto)', color: C_BETA, dash: '9 3 2 3', dot: false },
        ].map((item) => <li key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <svg width="28" height="12" aria-hidden="true">{item.dot ? <circle cx="14" cy="6" r="3" fill={item.color} /> : <line x1="0" y1="6" x2="28" y2="6" stroke={item.color} strokeWidth="2.4" strokeDasharray={item.dash || undefined} />}</svg>
          <RichText text={item.label} />
        </li>)}
      </ul>
    </Widget>
  );
}
