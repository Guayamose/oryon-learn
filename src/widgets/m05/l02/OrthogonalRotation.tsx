import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, num, panelTitle, scaleOf, linePath, linearTicks, rng } from './lib';

/*
  Interactivo 2 de m05-l02: por qué X̄ y S² son independientes.
  Pregunta: ¿qué tiene de especial la normal para que la media y la varianza muestrales no se informen una a la otra?
  Con n = 3, cada muestra (X1, X2, X3) es un punto de R³. La proyección sobre la diagonal d = (1, 1, 1)/√3 da √3·X̄ y la
  distancia al eje da √(2S²). Una nube gaussiana estándar es esférica: mirada a lo largo de la diagonal es un disco redondo,
  y la altura sobre el eje y la distancia al eje son independientes. Con la exponencial la nube tiene forma de cometa
  y la franja de X̄ cambia la distribución de S². Se dibuja en SVG con proyección ortogonal propia, arrastrable.
*/

type PopKey = 'normal' | 'exp' | 'unif';
const N = 900;
const SQ12 = Math.sqrt(12);
const POP_LABEL: Record<PopKey, string> = { normal: 'Normal', exp: 'Exponencial', unif: 'Uniforme' };
const POP_DRAW: Record<PopKey, (r: { uniform: () => number; normal: () => number }) => number> = {
  normal: (r) => r.normal(),
  exp: (r) => -Math.log(1 - r.uniform()) - 1,
  unif: (r) => (r.uniform() - 0.5) * SQ12,
};
const OPTIONS = (Object.keys(POP_LABEL) as PopKey[]).map((k) => ({ value: k, label: POP_LABEL[k] }));
const HALF = 0.2;
const RAD = 2.6;
const R2D = Math.PI / 180;

const D = [1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)] as const;
const E1 = [1 / Math.SQRT2, -1 / Math.SQRT2, 0] as const;
const E2 = [1 / Math.sqrt(6), 1 / Math.sqrt(6), -2 / Math.sqrt(6)] as const;

const corr = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  const n = a.length;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return sab / Math.sqrt(saa * sbb);
};

function ks2(a: number[], b: number[]) {
  if (!a.length || !b.length) return NaN;
  const x = Float64Array.from(a).sort();
  const y = Float64Array.from(b).sort();
  let i = 0;
  let j = 0;
  let d = 0;
  while (i < x.length && j < y.length) {
    const v = Math.min(x[i], y[j]);
    while (i < x.length && x[i] <= v) i++;
    while (j < y.length && y[j] <= v) j++;
    d = Math.max(d, Math.abs(i / x.length - j / y.length));
  }
  return d;
}

const VIEWS = {
  free: { az: 38, el: 22 },
  along: { az: 45, el: 35.26 },
  side: { az: 45, el: -54.74 },
};

export default function OrthogonalRotation({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [pk, setPk] = useState<PopKey>('normal');
  const [az, setAz] = useState(VIEWS.free.az);
  const [el, setEl] = useState(VIEWS.free.el);
  const [cen, setCen] = useState(0.6);
  const [refL, wL] = useWidth<HTMLDivElement>(420, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(380, 240);
  const [refC, wC] = useWidth<HTMLDivElement>(380, 240);
  const drag = useRef<{ x: number; y: number; az: number; el: number } | null>(null);

  const data = useMemo(() => {
    const r = rng(2024 + (pk === 'normal' ? 0 : pk === 'exp' ? 1 : 2));
    const draw = POP_DRAW[pk];
    const p = new Float64Array(N * 3);
    const xbar = new Float64Array(N);
    const s2 = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const a = draw(r);
      const b = draw(r);
      const c = draw(r);
      p[3 * i] = a;
      p[3 * i + 1] = b;
      p[3 * i + 2] = c;
      const m = (a + b + c) / 3;
      xbar[i] = m;
      s2[i] = ((a - m) ** 2 + (b - m) ** 2 + (c - m) ** 2) / 2;
    }
    return { p, xbar, s2 };
  }, [pk]);

  /* cámara */
  const ca = Math.cos(el * R2D);
  const sa = Math.sin(el * R2D);
  const ct = Math.cos(az * R2D);
  const st = Math.sin(az * R2D);
  const cam = [ca * ct, ca * st, sa];
  const right = [-st, ct, 0];
  const up = [-sa * ct, -sa * st, ca];
  const dot = (v: ArrayLike<number>, w: ArrayLike<number>) => v[0] * w[0] + v[1] * w[1] + v[2] * w[2];

  const size = Math.max(250, Math.min(wL, 440));
  const sc = (size / 2 - 14) / 3.7;
  const X = (v: ArrayLike<number>) => Math.round((size / 2 + sc * dot(v, right)) * 100) / 100;
  const Y = (v: ArrayLike<number>) => Math.round((size / 2 - sc * dot(v, up)) * 100) / 100;

  const lo = cen - HALF;
  const hi = cen + HALF;
  const inSlab = (i: number) => data.xbar[i] >= lo && data.xbar[i] <= hi;

  const order = useMemo(() => {
    const idx = Array.from({ length: N }, (_, i) => i);
    const dep = (i: number) => data.p[3 * i] * cam[0] + data.p[3 * i + 1] * cam[1] + data.p[3 * i + 2] * cam[2];
    idx.sort((i, j) => dep(i) - dep(j));
    return idx;
  }, [data, cam[0], cam[1], cam[2]]); // eslint-disable-line react-hooks/exhaustive-deps

  const circle = (t: number) => {
    const out: string[] = [];
    for (let k = 0; k < 72; k++) {
      const a = (2 * Math.PI * k) / 72;
      const v = [0, 1, 2].map((q) => D[q] * t + RAD * (Math.cos(a) * E1[q] + Math.sin(a) * E2[q]));
      out.push(`${k ? 'L' : 'M'}${X(v)},${Y(v)}`);
    }
    return out.join('') + 'Z';
  };

  const ext = 4.2;
  const axisEnd = (k: number) => [k === 0 ? 3.2 : 0, k === 1 ? 3.2 : 0, k === 2 ? 3.2 : 0];
  const neg = (v: number[]) => v.map((q) => -q);

  /* estadísticos */
  const stats = useMemo(() => {
    const inS: number[] = [];
    const outS: number[] = [];
    for (let i = 0; i < N; i++) (data.xbar[i] >= lo && data.xbar[i] <= hi ? inS : outS).push(data.s2[i]);
    const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
    const sq = Float64Array.from(data.xbar, (v) => v * v);
    return {
      inS,
      outS,
      mIn: mean(inS),
      mOut: mean(outS),
      rho: corr(data.xbar, data.s2),
      rho2: corr(sq, data.s2),
      ks: ks2(inS, outS),
    };
  }, [data, lo, hi]);
  const nIn = stats.inS.length;
  const ksCrit = nIn > 0 ? 1.36 * Math.sqrt((nIn + stats.outS.length) / (nIn * stats.outS.length)) : NaN;

  /* panel B: dispersión (X̄, S²) */
  const hB = narrow ? 210 : 220;
  const mB = { l: 40, r: 10, t: 12, b: 32 };
  const sxB = scaleOf(-2, 2, mB.l, wB - mB.r);
  const yTop = 6;
  const syB = scaleOf(0, yTop, hB - mB.b, mB.t);

  /* panel C: histograma de S² en la franja y fuera */
  const hC = narrow ? 210 : 220;
  const mC = { l: 40, r: 10, t: 12, b: 32 };
  const NBIN = 20;
  const bw = yTop / NBIN;
  const hist = (v: number[]) => {
    const c = new Float64Array(NBIN);
    for (const s of v) if (s < yTop) c[Math.floor(s / bw)]++;
    return Array.from(c, (k) => (v.length ? k / (v.length * bw) : 0));
  };
  const hIn = hist(stats.inS);
  const hOut = hist(stats.outS);
  const sxC = scaleOf(0, yTop, mC.l, wC - mC.r);
  const yMaxC = Math.max(1.0, ...hIn, ...hOut) * 1.12;
  const syC = scaleOf(0, yMaxC, hC - mC.b, mC.t);
  const ex = Array.from({ length: 120 }, (_, i) => (yTop * i) / 119);
  const ey = ex.map((s) => Math.exp(-s));

  const setView = (v: { az: number; el: number }) => {
    setAz(v.az);
    setEl(v.el);
  };
  const reset = () => {
    setPk('normal');
    setView(VIEWS.free);
    setCen(0.6);
  };

  const onDown = (e: RPointerEvent<SVGRectElement>) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, az, el };
  };
  const onMove = (e: RPointerEvent<SVGRectElement>) => {
    const d = drag.current;
    if (!d) return;
    setAz(d.az - (e.clientX - d.x) * 0.45);
    setEl(Math.max(-89, Math.min(89, d.el + (e.clientY - d.y) * 0.45)));
  };
  const onUp = () => {
    drag.current = null;
  };

  const hlColor = 'var(--viz-2)';
  const baseColor = 'var(--viz-1)';

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Drag the cloud to rotate it: the normal is a ball, equal from every side; the exponential is not. Move the orange $\\bar X$ band and see whether the distribution of $S^2$ inside changes.' : 'Arrastra la nube para girarla: la normal es una bola, igual desde cualquier lado; la exponencial no. Mueve la franja de $\\bar X$ (naranja) y mira si la distribución de $S^2$ dentro de ella cambia.'}
      controls={
        <>
          <Segmented label={en ? 'Population of each $X_i$ (mean 0, variance 1)' : 'Población de cada $X_i$ (media 0, varianza 1)'} value={pk} options={en ? OPTIONS.map(({ value }) => ({ value, label: ({ normal: 'Normal', exp: 'Exponential', unif: 'Uniform' } as Record<PopKey, string>)[value] })) : OPTIONS} onChange={setPk} />
          <Slider label={en ? 'Center of $\\bar X$ band' : 'Centro de la franja de $\\bar X$'} value={cen} min={-1.2} max={1.2} step={0.02} onChange={setCen} format={(v) => num(v, 2)} />
          <Slider label={en ? 'Azimuth' : 'Azimut'} value={az} min={-180} max={180} step={1} onChange={setAz} format={(v) => `${Math.round(v)}°`} />
          <Slider label={en ? 'Elevation' : 'Elevación'} value={el} min={-89} max={89} step={1} onChange={setEl} format={(v) => `${Math.round(v)}°`} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setView(VIEWS.free)}>{en ? 'Free view' : 'Vista libre'}</Button>
            <Button onClick={() => setView(VIEWS.along)}>{en ? 'Along the diagonal' : 'A lo largo de la diagonal'}</Button>
            <Button onClick={() => setView(VIEWS.side)}>{en ? 'Vertical diagonal' : 'Diagonal vertical'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\mathrm{corr}(\bar X, S^2)$" value={num(stats.rho, 3)} />
          <Readout label="$\mathrm{corr}((\bar X-\mu)^2, S^2)$" value={num(stats.rho2, 3)} emphasis />
          <Readout label={en ? 'Mean $S^2$ inside / outside the band' : 'Media de $S^2$ dentro / fuera de la franja'} value={nIn ? `${num(stats.mIn, 2)} / ${num(stats.mOut, 2)}` : en ? 'n/a' : 'n/d'} />
          <Readout label={en ? 'Kolmogorov distance $D$ (inside versus outside)' : 'Distancia $D$ de Kolmogorov (dentro frente a fuera)'} value={nIn ? `${num(stats.ks, 3)} (${en ? '5 % threshold' : 'umbral 5 %'}: ${num(ksCrit, 3)})` : en ? 'n/a' : 'n/d'} />
          <Readout label={en ? 'Points in the band' : 'Puntos en la franja'} value={`${nIn} ${en ? 'of' : 'de'} ${N}`} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: '0.6rem 1.1rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `${N} samples $(X_1, X_2, X_3)$ as points in $\\R^3$` : `${N} muestras $(X_1, X_2, X_3)$ como puntos de $\\R^3$`} />
          </div>
          <div ref={refL} style={{ minWidth: 0 }}>
            <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={en ? 'Cloud of size-3 samples in space, with diagonal (1,1,1) and mean band' : 'Nube de muestras de tamaño 3 en el espacio, con la diagonal (1,1,1) y la franja de la media'} style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'grab', background: 'var(--viz-surface)', borderRadius: 6 }}>
              <rect x={0} y={0} width={size} height={size} fill="transparent" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
              <g style={{ pointerEvents: 'none' }}>
                {[0, 1, 2].map((k) => (
                  <g key={k}>
                    <line x1={X(neg(axisEnd(k)))} y1={Y(neg(axisEnd(k)))} x2={X(axisEnd(k))} y2={Y(axisEnd(k))} stroke="var(--viz-axis)" strokeWidth={1.2} />
                    <SvgText x={X(axisEnd(k).map((q) => q * 1.1)) + 4} y={Y(axisEnd(k).map((q) => q * 1.1)) + 4} size={11.5}>
                      {`x${'₁₂₃'[k]}`}
                    </SvgText>
                  </g>
                ))}
                <path d={circle(0)} fill="var(--ink-3)" fillOpacity={0.05} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 4" />
                <path d={circle(Math.sqrt(3) * lo)} fill="none" stroke={hlColor} strokeWidth={1.2} strokeDasharray="4 3" />
                <path d={circle(Math.sqrt(3) * hi)} fill="none" stroke={hlColor} strokeWidth={1.2} strokeDasharray="4 3" />
                <line x1={X(D.map((q) => -ext * q))} y1={Y(D.map((q) => -ext * q))} x2={X(D.map((q) => ext * q))} y2={Y(D.map((q) => ext * q))} stroke="var(--viz-7)" strokeWidth={2.4} />
                {order.map((i) => {
                  const v = [data.p[3 * i], data.p[3 * i + 1], data.p[3 * i + 2]];
                  const hl = inSlab(i);
                  const depth = dot(v, cam);
                  const op = Math.round((0.3 + 0.4 * Math.max(0, Math.min(1, (depth + 3) / 6))) * 20) / 20;
                  return <circle key={i} cx={X(v)} cy={Y(v)} r={hl ? 3 : 2.1} fill={hl ? hlColor : baseColor} fillOpacity={hl ? Math.min(1, op + 0.3) : op} />;
                })}
                <SvgText x={X(D.map((q) => ext * q)) + 6} y={Y(D.map((q) => ext * q)) - 6} color="var(--viz-7)" size={11.5}>
                  diagonal (1,1,1)
                </SvgText>
              </g>
            </svg>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'samples in the $\\bar X$ band' : 'muestras en la franja de $\\bar X$', color: hlColor, kind: 'dot' },
                { label: en ? 'remaining samples' : 'resto de muestras', color: baseColor, kind: 'dot' },
                { label: en ? 'diagonal: $\\bar X$ increases along it' : 'diagonal: $\\bar X$ crece a lo largo de ella', color: 'var(--viz-7)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Each sample: $\\bar X$ (horizontal) versus $S^2$ (vertical)' : 'Cada muestra: $\\bar X$ (horizontal) frente a $S^2$ (vertical)'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(-2, 2, 4)} yTicks={linearTicks(0, yTop, 3)} xLabel={en ? 'sample mean' : 'media muestral'} yLabel={en ? 'sample variance (axis cut at 6)' : 'varianza muestral (eje cortado en 6)'} ariaLabel={en ? 'Scatterplot of sample mean and variance' : 'Dispersión de la media y la varianza muestrales'}>
              <rect x={sxB(lo)} y={mB.t} width={Math.max(1, sxB(hi) - sxB(lo))} height={hB - mB.b - mB.t} fill={hlColor} fillOpacity={0.12} />
              {Array.from({ length: N }, (_, i) => (
                <circle key={i} cx={sxB(data.xbar[i])} cy={syB(Math.min(data.s2[i], yTop))} r={1.9} fill={inSlab(i) ? hlColor : baseColor} fillOpacity={inSlab(i) ? 0.85 : 0.35} />
              ))}
            </Frame>
          </div>
          <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
            <RichText text={en ? 'Distribution of $S^2$ inside and outside the band' : 'Distribución de $S^2$ dentro de la franja y fuera'} />
          </div>
          <div ref={refC} style={{ minWidth: 0 }}>
            <Frame width={wC} height={hC} m={mC} sx={sxC} sy={syC} xTicks={linearTicks(0, yTop, 6)} yTicks={linearTicks(0, yMaxC, 3)} xLabel={en ? 'sample variance S²' : 'varianza muestral S²'} yLabel={en ? 'density' : 'densidad'} ariaLabel={en ? 'Sample variance histograms inside and outside the band' : 'Histogramas de la varianza muestral dentro y fuera de la franja'}>
              {hIn.map((d, i) => (
                <rect key={i} x={sxC(i * bw)} y={syC(d)} width={Math.max(0.5, sxC((i + 1) * bw) - sxC(i * bw) - 0.8)} height={Math.max(0, syC(0) - syC(d))} fill={hlColor} fillOpacity={0.5} />
              ))}
              <path d={linePath(hOut.map((_, i) => (i + 0.5) * bw), hOut, sxC, syC)} fill="none" stroke={baseColor} strokeWidth={2.2} />
              {pk === 'normal' && <path d={linePath(ex, ey, sxC, syC)} fill="none" stroke="var(--ink)" strokeWidth={1.8} strokeDasharray="6 4" />}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? '$S^2$ inside the band' : '$S^2$ dentro de la franja', color: hlColor, kind: 'area' },
                { label: en ? '$S^2$ outside the band' : '$S^2$ fuera de la franja', color: baseColor, kind: 'line' },
                ...(pk === 'normal' ? [{ label: en ? 'theory: $S^2 \\sim \\mathrm{Exp}(1)$ (n = 3)' : 'teoría: $S^2 \\sim \\mathrm{Exp}(1)$ (n = 3)', color: 'var(--ink)', kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
