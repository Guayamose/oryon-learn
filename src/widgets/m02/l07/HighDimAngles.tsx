import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, RichText, rng } from '@/widgets/kit';
import { C, fixU, lgamma, panelTitle, useElementWidth } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  En alta dimensión casi todo es ortogonal.
  Pregunta: si tomo dos vectores al azar en R^d, ¿qué ángulo forman y qué longitud tienen?
  Se simulan 2000 pares de vectores con componentes independientes (gaussianas o signos ±1) para d entre 2 y 4096.
  Los histogramas del ángulo y de ‖x‖/√d se estrechan alrededor de 90° y de 1; se superpone la densidad exacta
  (sin^{d−2}θ para el ángulo, ji de d grados para la norma). La matriz de cosenos de 32 vectores se vuelve la
  identidad y la desviación típica del coseno sigue la recta 1/√d en escala log-log (es exacta: Var(cos θ) = 1/d).
*/

const DS = [2, 3, 4, 5, 6, 8, 10, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384, 512, 768, 1024, 1536, 2048, 3072, 4096];
const D0 = DS.indexOf(32);
const NPAIRS = 2000;
const K = 32;
const ANG_BINS = 90;
const R_BINS = 80;
const R_MAX = 2;
const SWEEP = [2, 8, 32, 128, 512, 2048];
const SWEEP_PAIRS = 500;

type Dist = 'gauss' | 'sign';

interface Acc {
  /** configuración simulada: d | distribución | semilla */
  key: string;
  pairs: number;
  ang: number[];
  rr: number[];
  sumC: number;
  sumC2: number;
  sumA: number;
  sumA2: number;
  sumR: number;
  sumR2: number;
}

const emptyAcc = (key = ''): Acc => ({ key, pairs: 0, ang: new Array(ANG_BINS).fill(0), rr: new Array(R_BINS).fill(0), sumC: 0, sumC2: 0, sumA: 0, sumA2: 0, sumR: 0, sumR2: 0 });

/** Generador de componentes: normales estándar o signos ±1 equiprobables (ambos con media 0 y varianza 1). */
function makeDraw(dist: Dist, seed: number) {
  const r = rng(seed);
  return dist === 'gauss' ? () => r.normal() : () => (r.uniform() < 0.5 ? -1 : 1);
}

/** Simula hasta completar `n` pares en dimensión d, acumulando en acc; sale antes si agota el presupuesto de tiempo. */
function simulate(acc: Acc, d: number, draw: () => number, n: number, budgetMs: number, buf: Float64Array[]): void {
  const t0 = performance.now();
  const [x, y] = buf;
  while (acc.pairs < n) {
    let xx = 0;
    let yy = 0;
    let xy = 0;
    for (let i = 0; i < d; i++) {
      const a = draw();
      const b = draw();
      x[i] = a;
      y[i] = b;
      xx += a * a;
      yy += b * b;
      xy += a * b;
    }
    const den = Math.sqrt(xx * yy);
    const c = den > 0 ? Math.max(-1, Math.min(1, xy / den)) : 0;
    const ang = (Math.acos(c) * 180) / Math.PI;
    acc.sumC += c;
    acc.sumC2 += c * c;
    acc.sumA += ang;
    acc.sumA2 += ang * ang;
    acc.ang[Math.min(ANG_BINS - 1, Math.floor((ang / 180) * ANG_BINS))] += 1;
    for (const s of [xx, yy]) {
      const r = Math.sqrt(s / d);
      acc.sumR += r;
      acc.sumR2 += r * r;
      if (r < R_MAX) acc.rr[Math.floor((r / R_MAX) * R_BINS)] += 1;
    }
    acc.pairs += 1;
    if ((acc.pairs & 7) === 0 && performance.now() - t0 > budgetMs) return;
  }
}

const keyOf = (d: number, dist: Dist, seed: number) => `${d}|${dist}|${seed}`;
const seedFor = (dist: Dist, seed: number, di: number) => 1000 * seed + 17 * di + (dist === 'sign' ? 7 : 0);

/** Simulación completa y síncrona (solo para el estado inicial, que es barato). */
function simulateAll(d: number, dist: Dist, seed: number, di: number): Acc {
  const a = emptyAcc(keyOf(d, dist, seed));
  simulate(a, d, makeDraw(dist, seedFor(dist, seed, di)), NPAIRS, Infinity, [new Float64Array(d), new Float64Array(d)]);
  return a;
}

const sd = (s: number, s2: number, n: number) => (n > 1 ? Math.sqrt(Math.max(0, (s2 - (s * s) / n) / (n - 1))) : NaN);

export default function HighDimAngles({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [di, setDi] = useState(D0);
  const [dist, setDist] = useState<Dist>('gauss');
  const [seed, setSeed] = useState(1);
  // el estado inicial (d = 32) se simula de una vez al montar (unos milisegundos): la figura nace llena
  const [acc, setAcc] = useState<Acc>(() => simulateAll(DS[D0], 'gauss', 1, D0));
  const accRef = useRef(acc);
  accRef.current = acc;
  // desviación típica del coseno estimada para cada d visitado (y para el barrido inicial)
  const [pts, setPts] = useState<Record<Dist, Record<number, number>>>(() => ({ gauss: { [DS[D0]]: sd(acc.sumC, acc.sumC2, acc.pairs) }, sign: {} }));
  const d = DS[di];

  // simulación principal, por trozos en cada fotograma para no bloquear la página
  useEffect(() => {
    const key = keyOf(d, dist, seed);
    if (accRef.current.key === key && accRef.current.pairs >= NPAIRS) return;
    let raf = 0;
    let alive = true;
    const a = emptyAcc(key);
    const draw = makeDraw(dist, seedFor(dist, seed, di));
    const buf = [new Float64Array(d), new Float64Array(d)];
    setAcc({ ...a });
    const step = () => {
      if (!alive) return;
      simulate(a, d, draw, NPAIRS, 10, buf);
      setAcc({ ...a, ang: [...a.ang], rr: [...a.rr] });
      if (a.pairs < NPAIRS) raf = requestAnimationFrame(step);
      else setPts((cur) => ({ ...cur, [dist]: { ...cur[dist], [d]: sd(a.sumC, a.sumC2, a.pairs) } }));
    };
    raf = requestAnimationFrame(step);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [d, di, dist, seed]);

  // barrido inicial (pocas muestras) para que la gráfica log-log tenga puntos desde el principio
  useEffect(() => {
    let raf = 0;
    let alive = true;
    let k = 0;
    let a = emptyAcc();
    let draw = makeDraw(dist, 99 + SWEEP[0]);
    let buf = [new Float64Array(SWEEP[0]), new Float64Array(SWEEP[0])];
    const step = () => {
      if (!alive || k >= SWEEP.length) return;
      simulate(a, SWEEP[k], draw, SWEEP_PAIRS, 6, buf);
      if (a.pairs >= SWEEP_PAIRS) {
        const dd = SWEEP[k];
        const val = sd(a.sumC, a.sumC2, a.pairs);
        setPts((cur) => (cur[dist][dd] !== undefined ? cur : { ...cur, [dist]: { ...cur[dist], [dd]: val } }));
        k += 1;
        if (k < SWEEP.length) {
          a = emptyAcc();
          draw = makeDraw(dist, 99 + SWEEP[k]);
          buf = [new Float64Array(SWEEP[k]), new Float64Array(SWEEP[k])];
        }
      }
      if (k < SWEEP.length) raf = requestAnimationFrame(step);
    };
    const id = window.setTimeout(() => (raf = requestAnimationFrame(step)), 250);
    return () => {
      alive = false;
      window.clearTimeout(id);
      cancelAnimationFrame(raf);
    };
  }, [dist]);

  // matriz de cosenos de K vectores (se calcula de una vez: K·d normales y K²/2 productos)
  const gram = useMemo(() => {
    const draw = makeDraw(dist, 5000 + 31 * seed + di);
    const V: Float64Array[] = [];
    for (let i = 0; i < K; i++) {
      const v = new Float64Array(d);
      let n = 0;
      for (let j = 0; j < d; j++) {
        v[j] = draw();
        n += v[j] * v[j];
      }
      const s = 1 / Math.sqrt(n || 1);
      for (let j = 0; j < d; j++) v[j] *= s;
      V.push(v);
    }
    const G: number[][] = Array.from({ length: K }, () => new Array(K).fill(0));
    let maxOff = 0;
    for (let i = 0; i < K; i++) {
      G[i][i] = 1;
      for (let j = i + 1; j < K; j++) {
        let s = 0;
        const a = V[i];
        const b = V[j];
        for (let t = 0; t < d; t++) s += a[t] * b[t];
        G[i][j] = s;
        G[j][i] = s;
        maxOff = Math.max(maxOff, Math.abs(s));
      }
    }
    return { G, maxOff };
  }, [d, di, dist, seed]);

  const n = acc.pairs;
  const sdC = sd(acc.sumC, acc.sumC2, n);
  const meanA = n ? acc.sumA / n : NaN;
  const sdA = sd(acc.sumA, acc.sumA2, n);
  const nr = 2 * n;
  const meanR = nr ? acc.sumR / nr : NaN;
  const sdR = sd(acc.sumR, acc.sumR2, nr);

  // densidades de referencia
  const angDensity = useMemo(() => {
    if (dist === 'gauss') {
      // θ tiene densidad sin^{d-2}θ / B_d en [0, π], con B_d = √π Γ((d-1)/2) / Γ(d/2)
      const logB = 0.5 * Math.log(Math.PI) + lgamma((d - 1) / 2) - lgamma(d / 2);
      return (deg: number) => {
        const th = (deg * Math.PI) / 180;
        const s = Math.sin(th);
        if (s <= 0) return d === 2 ? Math.PI / 180 / Math.PI : 0;
        return (Math.PI / 180) * Math.exp((d - 2) * Math.log(s) - logB);
      };
    }
    // signos: aproximación normal cos θ ~ N(0, 1/d), llevada al ángulo
    return (deg: number) => {
      const th = (deg * Math.PI) / 180;
      const c = Math.cos(th);
      return (Math.PI / 180) * Math.sin(th) * Math.sqrt(d / (2 * Math.PI)) * Math.exp((-d * c * c) / 2);
    };
  }, [d, dist]);
  const rDensity = useMemo(() => {
    if (dist !== 'gauss') return null;
    // r = ‖x‖/√d con ‖x‖ ~ χ_d: f(r) = √d · s^{d-1} e^{-s²/2} / (2^{d/2-1} Γ(d/2)), s = √d r
    const c0 = 0.5 * Math.log(d) - (d / 2 - 1) * Math.log(2) - lgamma(d / 2);
    return (r: number) => (r <= 0 ? 0 : Math.exp(c0 + (d - 1) * Math.log(Math.sqrt(d) * r) - (d * r * r) / 2));
  }, [d, dist]);

  const [ref, w] = useElementWidth<HTMLDivElement>(820);
  const wide = w >= 624; // coincide con el corte de la rejilla CSS (2 × 300 px + 24 px)
  const colW = wide ? Math.floor((w - 24) / 2) : w;
  const predA = 180 / Math.PI / Math.sqrt(d);
  const reset = () => {
    setDi(D0);
    setDist('gauss');
    setSeed(1);
  };

  return (
    <Widget
      layout="bottom"
      locale={locale}
      hint={english ? 'Move $d$ and watch the histograms narrow. Each $d$ you visit adds a point to the log-log plot.' : 'Mueve $d$ y observa cómo se estrechan los histogramas. Cada $d$ que visitas deja un punto en la gráfica log-log.'}
      onReset={reset}
      controls={
        <>
          <Slider label={english ? 'Dimension $d$' : 'Dimensión $d$'} value={di} min={0} max={DS.length - 1} step={1} onChange={setDi} format={() => String(d)} color={C.x} />
          <Segmented
            label={english ? 'Components' : 'Componentes'}
            value={dist}
            onChange={setDist}
            options={[
              { value: 'gauss', label: english ? 'Gaussian' : 'Gaussianas' },
              { value: 'sign', label: english ? 'Signs ±1' : 'Signos ±1' },
            ]}
          />
          <div style={{ alignSelf: 'end' }}>
            <Button onClick={() => setSeed((s) => s + 1)}>{english ? 'New samples' : 'Nuevas muestras'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Simulated pairs' : 'Pares simulados'} value={`${n} / ${NPAIRS}`} />
          <Readout label={english ? 'Mean angle' : 'Ángulo medio'} value={`${fixU(meanA, 2)}°`} />
          <Readout label={english ? 'Angle standard deviation' : 'Desv. típica del ángulo'} value={`${fixU(sdA, 2)}°`} />
          <Readout label={english ? 'Prediction $\\tfrac{180°}{\\pi\\sqrt{d}}$' : 'Predicción $\\tfrac{180°}{\\pi\\sqrt{d}}$'} value={`${fixU(predA, 2)}°`} />
          <Readout label={english ? 'Standard deviation of $\\cos\\theta$' : 'Desv. típica de $\\cos\\theta$'} value={fixU(sdC, 4)} color={C.result} emphasis />
          <Readout label="$1/\sqrt{d}$" value={fixU(1 / Math.sqrt(d), 4)} />
          <Readout label={english ? '$\\norm{\\vb{x}}/\\sqrt{d}$: mean, SD' : '$\\norm{\\vb{x}}/\\sqrt{d}$: media, desv.'} value={`${fixU(meanR, 3)}, ${fixU(sdR, 3)}`} />
          <Readout label="$1/\sqrt{2d}$" value={fixU(1 / Math.sqrt(2 * d), 3)} />
          <Readout label={`${english ? 'Max.' : 'Máx.'} $\\abs{\\cos}$ ${english ? 'among' : 'entre'} ${K} ${english ? 'vectors' : 'vectores'}`} value={fixU(gram.maxOff, 3)} />
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '22px 24px' }}>
        <HistPanel
          english={english}
          title={english ? 'Angle between the two vectors in each pair (degrees)' : 'Ángulo entre los dos vectores de cada par (grados)'}
          bins={acc.ang}
          domain={[0, 180]}
          total={n}
          density={angDensity}
          densityName={dist === 'gauss' ? (english ? 'exact density $\\propto \\sin^{d-2}\\theta$' : 'densidad exacta $\\propto \\sin^{d-2}\\theta$') : (english ? 'normal approximation' : 'aproximación normal')}
          ticks={[0, 45, 90, 135, 180]}
          fmt={(v) => `${v}°`}
          refLine={90}
          width={colW}
        />
        <HistPanel
          english={english}
          title={english ? 'Norm divided by $\\sqrt{d}$' : 'Norma dividida por $\\sqrt{d}$'}
          bins={acc.rr}
          domain={[0, R_MAX]}
          total={2 * n}
          density={rDensity}
          densityName={english ? 'exact density (chi with $d$ degrees)' : 'densidad exacta (ji con $d$ grados)'}
          ticks={[0, 0.5, 1, 1.5, 2]}
          fmt={(v) => String(v)}
          refLine={1}
          width={colW}
          note={dist === 'sign' ? (english ? 'With signs ±1, ‖x‖ = √d exactly.' : 'Con signos ±1, ‖x‖ = √d exactamente.') : undefined}
        />
        <GramPanel G={gram.G} width={colW} english={english} />
        <LogLogPanel pts={pts[dist]} d={d} current={n >= NPAIRS ? sdC : NaN} width={colW} english={english} />
      </div>
    </Widget>
  );
}

/* ------------------------------------------------------------------ */
/* Paneles                                                             */
/* ------------------------------------------------------------------ */

const tickText: CSSProperties = { fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)', fontSize: 11 };

function HistPanel({
  english,
  title,
  bins,
  domain,
  total,
  density,
  densityName,
  ticks,
  fmt,
  refLine,
  width,
  note,
}: {
  english: boolean;
  title: string;
  bins: number[];
  domain: [number, number];
  total: number;
  density: ((x: number) => number) | null;
  densityName: string;
  ticks: number[];
  fmt: (v: number) => string;
  refLine: number;
  width: number;
  note?: string;
}) {
  const H = 190;
  const m = { l: 12, r: 12, t: 10, b: 24 };
  const bw = (domain[1] - domain[0]) / bins.length;
  const dens = bins.map((c) => (total > 0 ? c / (total * bw) : 0));
  const curve = useMemo(() => {
    if (!density) return [] as [number, number][];
    const N = 600;
    return Array.from({ length: N + 1 }, (_, i) => {
      const x = domain[0] + ((domain[1] - domain[0]) * i) / N;
      return [x, density(x)] as [number, number];
    });
  }, [density, domain[0], domain[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const top = Math.max(1e-9, ...dens, ...curve.map((p) => (Number.isFinite(p[1]) ? p[1] : 0))) * 1.08;
  const X = (v: number) => m.l + ((v - domain[0]) / (domain[1] - domain[0])) * (width - m.l - m.r);
  const Y = (v: number) => m.t + (1 - Math.min(v, top) / top) * (H - m.t - m.b);
  const path = curve.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(Number.isFinite(y) ? y : 0).toFixed(1)}`).join('');
  return (
    <div>
      <div style={panelTitle}>
        <RichText text={title} />
      </div>
      <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={title}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={X(t)} x2={X(t)} y1={m.t} y2={H - m.b} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={X(t)} y={H - 7} textAnchor="middle" style={tickText}>
              {fmt(t)}
            </text>
          </g>
        ))}
        {dens.map((v, i) => {
          if (v <= 0) return null;
          const x0 = X(domain[0] + i * bw);
          const x1 = X(domain[0] + (i + 1) * bw);
          const wpx = Math.max(1, x1 - x0 - (x1 - x0 > 4 ? 1 : 0));
          return <rect key={i} x={x0} y={Y(v)} width={wpx} height={Math.max(0, Y(0) - Y(v))} fill={C.x} opacity={0.55} />;
        })}
        <line x1={X(refLine)} x2={X(refLine)} y1={m.t} y2={H - m.b} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 4" />
        {path && <path d={path} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeLinejoin="round" />}
        <line x1={m.l} x2={width - m.r} y1={Y(0)} y2={Y(0)} stroke="var(--viz-axis)" strokeWidth={1.25} />
      </svg>
      <div style={{ marginTop: 6 }}>
        <Legend
          items={[
            { label: english ? 'simulation' : 'simulación', color: C.x, kind: 'area' },
            ...(density ? [{ label: densityName, color: 'var(--ink-2)', kind: 'line' as const }] : []),
          ]}
        />
      </div>
      {note && <div style={{ marginTop: 4, fontSize: 12, color: 'var(--ink-3)' }}>{note}</div>}
    </div>
  );
}

/** Color divergente para un coseno en [−1, 1] (azul negativo, gris en 0, rojo positivo). */
function divColor(c: number): string {
  const a = Math.round(Math.min(1, Math.abs(c)) * 100);
  return c >= 0 ? `color-mix(in srgb, var(--div-pos) ${a}%, var(--div-mid))` : `color-mix(in srgb, var(--div-neg) ${a}%, var(--div-mid))`;
}

function GramPanel({ G, width, english }: { G: number[][]; width: number; english: boolean }) {
  const side = Math.min(width - 70, 260);
  const cell = side / G.length;
  const barH = 10;
  return (
    <div>
      <div style={panelTitle}>
        <RichText text={`${english ? 'Cosines among' : 'Cosenos entre'} ${G.length} ${english ? 'random vectors' : 'vectores al azar'}, $\\cos\\theta_{ij}$`} />
      </div>
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
        <svg width={side} height={side} viewBox={`0 0 ${side} ${side}`} style={{ display: 'block', flex: '0 1 auto', maxWidth: 'calc(100% - 68px)', height: 'auto', borderRadius: 4 }} role="img" aria-label={english ? 'Cosine matrix of random vectors' : 'Matriz de cosenos entre vectores aleatorios'}>
          {G.map((row, i) => row.map((c, j) => <rect key={`${i}-${j}`} x={j * cell} y={i * cell} width={cell + 0.4} height={cell + 0.4} fill={divColor(c)} />))}
        </svg>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--ink-2)', minWidth: 0 }}>
          <svg width={54} height={side * 0.6} viewBox={`0 0 54 ${side * 0.6}`} aria-hidden="true">
            <defs>
              <linearGradient id="l07-div-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--div-pos)" />
                <stop offset="0.5" stopColor="var(--div-mid)" />
                <stop offset="1" stopColor="var(--div-neg)" />
              </linearGradient>
            </defs>
            <rect x={0} y={4} width={barH + 2} height={side * 0.6 - 8} rx={3} fill="url(#l07-div-grad)" stroke="var(--line)" />
            <text x={18} y={12} style={tickText}>
              1
            </text>
            <text x={18} y={side * 0.3 + 4} style={tickText}>
              0
            </text>
            <text x={18} y={side * 0.6 - 4} style={tickText}>
              −1
            </text>
          </svg>
        </div>
      </div>
      <div style={{ marginTop: 8, fontSize: 12, lineHeight: 1.45, color: 'var(--ink-3)', maxWidth: side + 70 }}>
        {english ? 'The diagonal is 1: each vector compared with itself. Off the diagonal, grayer means closer to orthogonal.' : 'La diagonal vale 1: cada vector consigo mismo. Fuera de ella, cuanto más gris, más cerca de la ortogonalidad.'}
      </div>
    </div>
  );
}

function LogLogPanel({ pts, d, current, width, english }: { pts: Record<number, number>; d: number; current: number; width: number; english: boolean }) {
  const H = 230;
  const m = { l: 46, r: 14, t: 10, b: 30 };
  const lx0 = 1;
  const lx1 = 12; // log2 d
  const ly0 = -2;
  const ly1 = 0; // log10 sd
  const X = (dd: number) => m.l + ((Math.log2(dd) - lx0) / (lx1 - lx0)) * (width - m.l - m.r);
  const Y = (s: number) => m.t + (1 - (Math.log10(s) - ly0) / (ly1 - ly0)) * (H - m.t - m.b);
  const entries = Object.entries(pts).map(([k, v]) => [Number(k), v] as [number, number]).filter(([, v]) => Number.isFinite(v) && v > 0);
  return (
    <div>
      <div style={panelTitle}>
        <RichText text={english ? 'Standard deviation of $\\cos\\theta$ versus $d$ (log-log scale)' : 'Desviación típica de $\\cos\\theta$ frente a $d$ (escala log-log)'} />
      </div>
      <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={english ? 'Cosine standard deviation versus dimension, with the 1 over square root of d line' : 'Desviación típica del coseno frente a la dimensión, con la recta 1 entre raíz de d'}>
        {[2, 8, 32, 128, 512, 2048].map((t) => (
          <g key={t}>
            <line x1={X(t)} x2={X(t)} y1={m.t} y2={H - m.b} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={X(t)} y={H - 12} textAnchor="middle" style={tickText}>
              {t}
            </text>
          </g>
        ))}
        {[0.01, 0.03, 0.1, 0.3, 1].map((s) => (
          <g key={s}>
            <line x1={m.l} x2={width - m.r} y1={Y(s)} y2={Y(s)} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={m.l - 6} y={Y(s) + 4} textAnchor="end" style={tickText}>
              {s}
            </text>
          </g>
        ))}
        <text x={(m.l + width - m.r) / 2} y={H - 0} textAnchor="middle" style={{ ...tickText, fontWeight: 600 }}>
          {english ? 'dimension' : 'dimensión'} <tspan style={{ fontStyle: 'italic', fontFamily: 'var(--font-serif)' }}>d</tspan>
        </text>
        <line x1={X(2)} y1={Y(1 / Math.sqrt(2))} x2={X(4096)} y2={Y(1 / 64)} stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="6 4" />
        <line x1={X(d)} x2={X(d)} y1={m.t} y2={H - m.b} stroke={C.result} strokeWidth={1.25} opacity={0.7} />
        {entries.map(([dd, s]) => (
          <circle key={dd} cx={X(dd)} cy={Y(s)} r={dd === d ? 0 : 4} fill={C.x} stroke="var(--viz-surface)" strokeWidth={1.5} />
        ))}
        {Number.isFinite(current) && <circle cx={X(d)} cy={Y(current)} r={6} fill={C.result} stroke="var(--viz-surface)" strokeWidth={2} />}
      </svg>
      <div style={{ marginTop: 6 }}>
        <Legend
          items={[
            { label: english ? 'prediction $1/\\sqrt{d}$' : 'predicción $1/\\sqrt{d}$', color: 'var(--ink-2)', kind: 'dash' },
            { label: english ? 'previous estimates' : 'estimaciones ya hechas', color: C.x, kind: 'dot' },
            { label: english ? 'current $d$' : '$d$ actual', color: C.result, kind: 'dot' },
          ]}
        />
      </div>
    </div>
  );
}
