import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Legend, RichText, Callout, useThemeTokens } from '@/widgets/kit';
import { Frame, ReadRow, SvgText, useWidth, panelTitle, scaleOf, linearTicks, linePath, f2, ivl, normalSample, normalStats, gridNormal, gridQuantile, tInv, tPdf, chi2Inv, lgam, areaPath } from './lib';

/*
  Interactivo 4 de m05-l21: posterior por rejilla en 2D.
  Pregunta: ¿qué cuesta calcular el posterior de un modelo sin forma cerrada evaluándolo en una rejilla, y cuándo deja
  de ser viable?
  Modelo: datos normales con media μ y desviación σ desconocidas, prior plano en (μ, log σ). El lector elige cuántos
  datos hay (n), la resolución de la rejilla (m puntos por eje) y el número de parámetros d de un modelo hipotético. Ve el
  posterior conjunto (mapa de calor, con las celdas visibles si la rejilla es gruesa, o relieve oblicuo), la marginal de μ
  calculada sumando la rejilla frente a la t de Student exacta, y el coste m^d: evaluaciones, tiempo y memoria, que
  explotan con la dimensión. Lecturas: intervalo del 95 % por rejilla frente al exacto y número de evaluaciones.
  La normalización es en logaritmos con log-sum-exp, como pide la lección.
*/

const C_GRID = 'var(--viz-1)';
const C_EXACT = 'var(--ink)';
const NS = [5, 8, 12, 20, 30, 50];
const MS = [6, 10, 16, 24, 40, 64, 100, 160];
const RATE = 1e7; // evaluaciones por segundo que se supone

const SEQ_FALLBACK = ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95', '#0d366b'];

function parseRgb(c: string): [number, number, number] {
  const s = c.trim();
  if (s.startsWith('#')) {
    const h = s.length === 4 ? s.slice(1).split('').map((x) => x + x).join('') : s.slice(1);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [128, 128, 128];
}

function ramp(colors: string[], t: number): string {
  const k = colors.length - 1;
  const u = Math.min(1, Math.max(0, t)) * k;
  const i = Math.min(k - 1, Math.floor(u));
  const a = parseRgb(colors[i]);
  const b = parseRgb(colors[i + 1]);
  const f = u - i;
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`;
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (e: number) => String(e).split('').map((c) => SUP[Number(c)]).join('');

function sci(x: number): string {
  if (x < 1e4) return String(Math.round(x));
  const e = Math.floor(Math.log10(x));
  return `${(x / 10 ** e).toFixed(1)}×10${sup(e)}`;
}

function timeOf(evals: number, en = false): string {
  const s = evals / RATE;
  if (s < 1e-3) return en ? 'less than 1 ms' : 'menos de 1 ms';
  if (s < 1) return `${(s * 1000).toFixed(0)} ms`;
  if (s < 60) return `${s.toFixed(1)} s`;
  if (s < 3600) return `${(s / 60).toFixed(1)} min`;
  if (s < 86400) return `${(s / 3600).toFixed(1)} h`;
  if (s < 3.15e7) return `${(s / 86400).toFixed(1)} ${en ? 'days' : 'días'}`;
  if (s < 3.15e10) return `${(s / 3.15e7).toFixed(1)} ${en ? 'years' : 'años'}`;
  return en ? 'longer than the age of the universe' : 'más que la edad del universo';
}

function memOf(evals: number, en = false): string {
  const b = evals * 8;
  if (b < 1e3) return `${b.toFixed(0)} B`;
  if (b < 1e6) return `${(b / 1e3).toFixed(1)} kB`;
  if (b < 1e9) return `${(b / 1e6).toFixed(1)} MB`;
  if (b < 1e12) return `${(b / 1e9).toFixed(1)} GB`;
  if (b < 1e15) return `${(b / 1e12).toFixed(1)} TB`;
  return en ? 'impossible' : 'imposible';
}

type View = 'map' | 'relief';

export default function GridPosterior2D({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [nI, setNI] = useState(2);
  const [mI, setMI] = useState(4);
  const [dim, setDim] = useState(2);
  const [view, setView] = useState<View>('map');
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);
  const tok = useThemeTokens();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const n = NS[nI];
  const m = MS[mI];

  const data = useMemo(() => normalSample(50, 7, 3, 1.5), []);
  const st = useMemo(() => normalStats(data.slice(0, n)), [data, n]);
  const se = Math.sqrt(st.s2 / n);

  // ventana de la rejilla: cubre casi toda la masa
  const win = useMemo(() => {
    const tq = tInv(0.9995, n - 1);
    const muR: [number, number] = [st.mean - tq * se, st.mean + tq * se];
    const sLo = Math.sqrt(st.ss / chi2Inv(0.9995, n - 1)) * 0.95;
    const sHi = Math.sqrt(st.ss / chi2Inv(0.0005, n - 1)) * 1.02;
    return { muR, sigR: [sLo, sHi] as [number, number] };
  }, [st, n, se]);

  const grid = useMemo(() => gridNormal(st, m, m, win.muR, win.sigR), [st, m, win]);

  // lecturas: rejilla frente a exacto
  const tq975 = tInv(0.975, n - 1);
  const exact: [number, number] = [st.mean - tq975 * se, st.mean + tq975 * se];
  const gq: [number, number] = [gridQuantile(grid.margMu, grid.mus, grid.dMu, 0.025), gridQuantile(grid.margMu, grid.mus, grid.dMu, 0.975)];
  let gMeanSig = 0;
  for (let j = 0; j < m; j++) gMeanSig += grid.margSig[j] * grid.sigs[j];
  const eMeanSig = Math.sqrt(st.ss / 2) * Math.exp(lgam((n - 2) / 2) - lgam((n - 1) / 2));
  const errLen = Math.abs(gq[1] - gq[0] - (exact[1] - exact[0])) / (exact[1] - exact[0]);

  const evals = m ** dim;
  const evals2 = m * m;

  // geometría
  const h1 = w < 420 ? 250 : 290;
  const m1 = { l: 44, r: 14, t: 12, b: 36 };
  const iw = Math.max(40, w - m1.l - m1.r);
  const ih = h1 - m1.t - m1.b;
  const sxMu = scaleOf(win.muR[0], win.muR[1], m1.l, w - m1.r);
  // en el relieve, la fila delantera ocupa [m1.l, m1.l + iw − skew]: las marcas de μ se alinean con ella
  const skewR = Math.min(70, iw * 0.14);
  const sxMuFront = view === 'relief' ? scaleOf(win.muR[0], win.muR[1], m1.l, m1.l + iw - skewR) : sxMu;
  const sySig = scaleOf(win.sigR[0], win.sigR[1], h1 - m1.b, m1.t);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || view !== 'map') return;
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    c.width = Math.round(iw * dpr);
    c.height = Math.round(ih * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, iw, ih);
    const colors = [tok.surface, ...(tok.seq && tok.seq.length > 1 ? tok.seq : SEQ_FALLBACK)];
    const cw = iw / grid.mG;
    const ch = ih / grid.sG;
    for (let j = 0; j < grid.sG; j++) {
      for (let i = 0; i < grid.mG; i++) {
        const v = grid.rel[j * grid.mG + i];
        ctx.fillStyle = ramp(colors, Math.pow(v, 0.7));
        ctx.fillRect(i * cw, ih - (j + 1) * ch, cw + 0.5, ch + 0.5);
      }
    }
    if (grid.mG <= 24) {
      ctx.strokeStyle = tok.surface;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 0.8;
      for (let i = 0; i <= grid.mG; i++) {
        ctx.beginPath();
        ctx.moveTo(i * cw, 0);
        ctx.lineTo(i * cw, ih);
        ctx.stroke();
      }
      for (let j = 0; j <= grid.sG; j++) {
        ctx.beginPath();
        ctx.moveTo(0, j * ch);
        ctx.lineTo(iw, j * ch);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }, [grid, tok, iw, ih, view]);

  // relieve oblicuo: filas de σ de atrás (σ grande) hacia delante
  const relief = useMemo(() => {
    if (view !== 'relief') return null;
    const rows = Math.min(grid.sG, 36);
    const step = grid.sG / rows;
    const skew = skewR;
    const depth = ih * 0.4;
    const hMax = ih * 0.62;
    const x0 = m1.l;
    const xw = iw - skew;
    const paths: { d: string; key: number }[] = [];
    for (let r = rows - 1; r >= 0; r--) {
      const j = Math.min(grid.sG - 1, Math.round(r * step));
      const frac = r / Math.max(1, rows - 1);
      const baseY = m1.t + ih - 4 - (1 - frac) * 0 - frac * depth;
      const offX = frac * skew;
      let d = `M${Math.round((x0 + offX) * 100) / 100},${Math.round(baseY * 100) / 100}`;
      for (let i = 0; i < grid.mG; i++) {
        const v = grid.rel[j * grid.mG + i];
        const px = x0 + offX + ((i + 0.5) / grid.mG) * xw;
        d += `L${Math.round(px * 100) / 100},${Math.round((baseY - v * hMax) * 100) / 100}`;
      }
      d += `L${Math.round((x0 + offX + xw) * 100) / 100},${Math.round(baseY * 100) / 100}Z`;
      paths.push({ d, key: r });
    }
    return paths;
  }, [grid, view, iw, ih, skewR, m1.l, m1.t]);

  // marginal de μ
  const h2 = 150;
  const m2 = { l: 44, r: 14, t: 12, b: 32 };
  const sx2 = scaleOf(win.muR[0], win.muR[1], m2.l, w - m2.r);
  const dens = Array.from(grid.margMu, (v) => v / grid.dMu);
  const cx = Array.from({ length: 241 }, (_, i) => win.muR[0] + ((win.muR[1] - win.muR[0]) * i) / 240);
  const cy = cx.map((x) => tPdf(x, n - 1, st.mean, se));
  const dmax = Math.max(...dens, ...cy) * 1.1;
  const sy2 = scaleOf(0, dmax, h2 - m2.b, m2.t);
  const bw = Math.max(1, (sx2(win.muR[1]) - sx2(win.muR[0])) / grid.mG - (grid.mG > 40 ? 0 : 1.2));

  // coste frente a d
  const h3 = 190;
  const m3 = { l: 44, r: 14, t: 12, b: 32 };
  const sx3 = scaleOf(0.5, 10.5, m3.l, w - m3.r);
  const LMAX = 24;
  const sy3 = scaleOf(0, LMAX, h3 - m3.b, m3.t);
  const bw3 = Math.max(6, (sx3(2) - sx3(1)) * 0.62);
  const ref3 = [
    { l: Math.log10(RATE), label: '1 segundo' },
    { l: Math.log10(RATE * 86400), label: '1 día' },
    { l: Math.log10(RATE * 3.15e7), label: '1 año' },
  ];

  const reset = () => {
    setNI(2);
    setMI(4);
    setDim(2);
    setView('map');
  };

  const status =
    evals2 < 400
      ? { tone: 'warn' as const, text: `Con ${m} puntos por eje el pico queda mal resuelto: el intervalo de $\\mu$ por rejilla mide ${f2(gq[1] - gq[0], 2)} frente a ${f2(exact[1] - exact[0], 2)} exacto.` }
      : evals > 1e12
        ? { tone: 'warn' as const, text: `Con $d = ${dim}$ parámetros harían falta ${sci(evals)} evaluaciones (${timeOf(evals)} y ${memOf(evals)}): la rejilla ya no es una opción, y de ahí MCMC.` }
        : { tone: 'good' as const, text: `En 2D la rejilla de ${m}×${m} (${sci(evals2)} evaluaciones) reproduce el resultado exacto: el intervalo de $\\mu$ difiere un ${f2(100 * errLen, 2)} % en longitud.` };
  const statusEn = evals2 < 400
    ? `With ${m} points per axis the peak is poorly resolved: the grid interval for $\\mu$ has length ${f2(gq[1] - gq[0], 2)} versus ${f2(exact[1] - exact[0], 2)} exactly.`
    : evals > 1e12
      ? `With $d = ${dim}$ parameters, ${sci(evals)} evaluations would be needed (${timeOf(evals, true)} and ${memOf(evals, true)}): the grid is no longer an option, hence MCMC.`
      : `In 2D, the ${m}×${m} grid (${sci(evals2)} evaluations) reproduces the exact result: the interval for $\\mu$ differs in length by ${f2(100 * errLen, 2)}%.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Lower resolution to 6 or 10: the peak hides between cells. Then increase it and watch the $\\mu$ bars approach the exact $t$ curve. Finally, increase the number of parameters $d$ and watch the cost bars cross “1 year”.' : 'Baja la resolución a 6 o 10: el pico se esconde entre celdas. Después súbela y mira la barra de $\\mu$ acercarse a la curva $t$ exacta. Por último, sube el número de parámetros $d$ y mira las barras de coste cruzar «1 año».'}
      controls={
        <>
          <Slider label={en ? 'Number of observations $n$' : 'Número de datos $n$'} value={nI} min={0} max={NS.length - 1} step={1} onChange={(v) => setNI(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Slider label={en ? 'Grid points per axis $m$' : 'Puntos por eje de la rejilla $m$'} value={mI} min={0} max={MS.length - 1} step={1} onChange={(v) => setMI(Math.round(v))} format={(v) => String(MS[Math.round(v)])} />
          <Slider label={en ? 'Parameters $d$ of a hypothetical model (cost $m^d$)' : 'Parámetros $d$ de un modelo hipotético (coste $m^d$)'} value={dim} min={1} max={10} step={1} onChange={(v) => setDim(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Segmented<View> label={en ? 'Joint posterior view' : 'Vista del posterior conjunto'} value={view} options={[{ value: 'map', label: en ? 'Heat map' : 'Mapa de calor' }, { value: 'relief', label: en ? 'Relief' : 'Relieve' }]} onChange={setView} />
        </>
      }
      readouts={
        <>
          <ReadRow label={en ? 'Evaluations on this 2D grid ($m^2$) · with $d$ parameters ($m^d$)' : 'Evaluaciones en esta rejilla 2D ($m^2$) · con $d$ parámetros ($m^d$)'} value={`${sci(evals2)} · ${sci(evals)}`} color={C_GRID} emphasis />
          <ReadRow label={en ? 'Time at 10⁷ evaluations/s · memory (8 B per point)' : 'Tiempo a 10⁷ evaluaciones/s · memoria (8 B por punto)'} value={`${timeOf(evals, en)} · ${memOf(evals, en)}`} />
          <ReadRow label={en ? '95% interval for $\\mu$: grid · exact ($t_{n-1}$)' : 'Intervalo del 95 % para $\\mu$: rejilla · exacto ($t_{n-1}$)'} value={`${ivl(gq[0], gq[1], 3)} · ${ivl(exact[0], exact[1], 3)}`} />
          <ReadRow label={en ? 'Posterior mean of $\\sigma$: grid · exact' : 'Media posterior de $\\sigma$: rejilla · exacta'} value={`${f2(gMeanSig, 3)} · ${f2(eMeanSig, 3)}`} />
          <Callout tone={status.tone}>
            <RichText text={en ? statusEn : status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Joint posterior of $(\\mu, \\sigma)$ with $n = ${n}$ normal observations and a flat prior on $(\\mu, \\log\\sigma)$; ${m} × ${m} grid` : `Posterior conjunto de $(\\mu, \\sigma)$ con $n = ${n}$ datos normales y prior plano en $(\\mu, \\log\\sigma)$; rejilla de ${m} × ${m}`} />
      </div>
      <div ref={ref} style={{ minWidth: 0, position: 'relative', height: h1 }}>
        {view === 'map' && <canvas ref={canvasRef} style={{ position: 'absolute', left: m1.l, top: m1.t, width: iw, height: ih, borderRadius: 2 }} aria-hidden="true" />}
        <svg viewBox={`0 0 ${w} ${h1}`} width={w} height={h1} role="img" aria-label={en ? 'Joint posterior of the mean and standard deviation calculated on a grid' : 'Posterior conjunto de la media y la desviación típica calculado por rejilla'} style={{ position: 'absolute', left: 0, top: 0, maxWidth: '100%' }}>
          <line x1={m1.l} x2={w - m1.r} y1={h1 - m1.b} y2={h1 - m1.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
          <line x1={m1.l} x2={m1.l} y1={m1.t} y2={h1 - m1.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
          {linearTicks(win.muR[0], win.muR[1], w < 420 ? 4 : 6).map((t, i) => (
            <text key={i} x={sxMuFront(t.v)} y={h1 - m1.b + 15} textAnchor="middle" style={{ fontSize: 11, fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)' }}>{t.label}</text>
          ))}
          {view === 'map' &&
            linearTicks(win.sigR[0], win.sigR[1], 4).map((t, i) => (
              <text key={i} x={m1.l - 6} y={sySig(t.v) + 4} textAnchor="end" style={{ fontSize: 11, fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)' }}>{t.label}</text>
            ))}
          <text x={(m1.l + w - m1.r) / 2} y={h1 - 5} textAnchor="middle" style={{ fontSize: 11.5, fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)' }}>μ</text>
          <text x={m1.l + 4} y={m1.t - 2} style={{ fontSize: 11.5, fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)' }}>{view === 'map' ? 'σ' : en ? 'σ increases toward the back; height is density' : 'σ crece hacia el fondo; la altura es la densidad'}</text>
          {view === 'map' && (
            <g>
              <circle cx={sxMu(st.mean)} cy={sySig(Math.sqrt(st.ss / n))} r={4.5} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={1.6} />
              <SvgText x={sxMu(st.mean) + 8} y={sySig(Math.sqrt(st.ss / n)) - 6} color="var(--ink)" size={10.5}>{en ? 'MLE' : 'EMV'}</SvgText>
            </g>
          )}
          {view === 'relief' && relief && (
            <g>
              {relief.map((p) => (
                <path key={p.key} d={p.d} fill="var(--viz-surface)" stroke={C_GRID} strokeWidth={1} strokeLinejoin="round" />
              ))}
            </g>
          )}
        </svg>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.3rem' }}>
        <RichText text={en ? 'Marginal of $\\mu$: bars sum the grid over $\\sigma$; curve is the exact Student $t$' : 'Marginal de $\\mu$: barras sumando la rejilla en $\\sigma$; curva, la $t$ de Student exacta'} />
      </div>
      <Frame width={w} height={h2} m={m2} sx={sx2} sy={sy2} xTicks={linearTicks(win.muR[0], win.muR[1], w < 420 ? 4 : 6)} yTicks={linearTicks(0, dmax, 3).map((t) => ({ ...t, label: f2(t.v, 1) }))} xLabel="μ" ariaLabel={en ? 'Grid marginal of mu versus exact Student t' : 'Marginal de mu por rejilla frente a la t de Student exacta'}>
        {dens.map((v, i) => (
          <rect key={i} x={sx2(grid.mus[i]) - bw / 2} y={sy2(v)} width={bw} height={Math.max(0, sy2(0) - sy2(v))} fill={C_GRID} opacity={0.45} />
        ))}
        <path d={linePath(cx, cy, sx2, sy2)} fill="none" stroke={C_EXACT} strokeWidth={2} />
        <line x1={sx2(gq[0])} x2={sx2(gq[0])} y1={m2.t} y2={h2 - m2.b} stroke={C_GRID} strokeDasharray="3 3" />
        <line x1={sx2(gq[1])} x2={sx2(gq[1])} y1={m2.t} y2={h2 - m2.b} stroke={C_GRID} strokeDasharray="3 3" />
      </Frame>
      <div style={{ ...panelTitle, marginTop: '0.3rem' }}>
        <RichText text={en ? `Grid cost with $m = ${m}$ points per axis: $\\log_{10}(m^d)$ evaluations versus number of parameters $d$` : `Coste de la rejilla con $m = ${m}$ puntos por eje: $\\log_{10}(m^d)$ evaluaciones frente al número de parámetros $d$`} />
      </div>
      <Frame width={w} height={h3} m={m3} sx={sx3} sy={sy3} xTicks={Array.from({ length: 10 }, (_, i) => ({ v: i + 1, label: String(i + 1) }))} yTicks={[0, 6, 12, 18, 24].map((v) => ({ v, label: v === 0 ? '1' : `10${sup(v)}` }))} xLabel={en ? 'd (number of parameters)' : 'd (número de parámetros)'} ariaLabel={en ? 'Log number of grid evaluations versus number of parameters' : 'Logaritmo del número de evaluaciones de la rejilla frente al número de parámetros'}
        overlay={
          <g>
            {ref3.map((r) => (
              <SvgText key={r.label} x={m3.l + 4} y={r.label === '1 día' ? sy3(r.l) + 10 : sy3(r.l) - 3} color="var(--ink-3)" size={9.5}>{en ? `${r.label === '1 segundo' ? '1 second' : r.label === '1 día' ? '1 day' : '1 year'} at 10⁷/s` : `${r.label} a 10⁷/s`}</SvgText>
            ))}
          </g>
        }
      >
        {Array.from({ length: 10 }, (_, i) => {
          const l = Math.min(LMAX, (i + 1) * Math.log10(m));
          const cur = i + 1 === dim;
          return <rect key={i} x={sx3(i + 1) - bw3 / 2} y={sy3(l)} width={bw3} height={Math.max(0, sy3(0) - sy3(l))} fill={cur ? 'var(--viz-5)' : C_GRID} opacity={cur ? 0.9 : 0.4} />;
        })}
        {ref3.map((r) => (
          <line key={r.label} x1={m3.l} x2={w - m3.r} y1={sy3(r.l)} y2={sy3(r.l)} stroke="var(--ink-3)" strokeDasharray="4 4" strokeWidth={1} />
        ))}
      </Frame>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'grid posterior' : 'posterior por rejilla', color: C_GRID, kind: 'area' },
            { label: en ? 'exact $t$ (reference)' : '$t$ exacta (referencia)', color: C_EXACT, kind: 'line' },
            { label: en ? 'chosen $d$' : '$d$ elegido', color: 'var(--viz-5)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
