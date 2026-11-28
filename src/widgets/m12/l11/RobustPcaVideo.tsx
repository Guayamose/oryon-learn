import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Player, useStepper, useThemeTokens, type ThemeTokens } from '@/widgets/kit';
import { useNarrow, useWidth, num, svt, soft, panelTitle } from './lib';

/*
  Interactivo 6 de m12-l11: fondo y objetos con PCA robusta.
  Modelo explícito (el mismo de la celda «Fondo y objetos» del laboratorio): 40 fotogramas de 24×18 píxeles. Fondo
  b(y, x) = 0.3 + 0.4 x/24 + 0.1 sin(y/3) con un bloque claro (0.85) y otro oscuro (0.15), multiplicado por una
  iluminación global 1 + 0.15 sin(2 pi t/39) (así el fondo tiene rango 1). Dos objetos lo cruzan: un rectángulo de
  valor 1 (4×3) y un cuadrado de valor 0 (3×3). M tiene un fotograma por columna (432×40).
  Se resuelve PCP, min ||L||_* + lambda ||S||_1 con L + S = M, por ADMM (Candès, Li, Ma y Wright, 2011): mu = n1 n2 /
  (4 ||M||_1), parada con ||M - L - S||_F <= 1e-7 ||M||_F o 300 iteraciones, y lambda = f / sqrt(432).
  Se dibuja en canvas: gris del tema (valor alto = claro) para M y L, divergente (tokens --div-*) para S.
*/

const H = 18;
const W = 24;
const T = 40;
const P = H * W;
const MAXIT = 300;
const PER_TICK = 6;

function makeVideo() {
  const bg = new Float64Array(P);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let v = 0.3 + (0.4 * x) / W + 0.1 * Math.sin(y / 3);
      if (y >= 3 && y < 9 && x >= 4 && x < 10) v = 0.85;
      if (y >= 11 && y < 16 && x >= 14 && x < 21) v = 0.15;
      bg[y * W + x] = v;
    }
  const M = new Float64Array(P * T);
  const L0 = new Float64Array(P * T);
  for (let t = 0; t < T; t++) {
    const il = 1 + 0.15 * Math.sin((2 * Math.PI * t) / (T - 1));
    for (let p = 0; p < P; p++) {
      L0[p * T + t] = bg[p] * il;
      M[p * T + t] = bg[p] * il;
    }
    const objs: [number, number, number, number, number][] = [
      [6, Math.floor((27 * t) / 40) - 3, 4, 3, 1.0],
      [13 - Math.floor(t / 6), W - 1 - Math.floor((3 * t) / 5), 3, 3, 0.0],
    ];
    for (const [y0, x0, hh, ww, val] of objs)
      for (let y = Math.max(0, y0); y < Math.min(H, y0 + hh); y++) for (let x = Math.max(0, x0); x < Math.min(W, x0 + ww); x++) M[(y * W + x) * T + t] = val;
  }
  let l1 = 0;
  let nM = 0;
  for (let i = 0; i < P * T; i++) {
    l1 += Math.abs(M[i]);
    nM += M[i] * M[i];
  }
  return { M, L0, mu: (P * T) / (4 * l1), nM: Math.sqrt(nM) };
}

type RGB = [number, number, number];
function parseColor(c: string): RGB {
  const s = c.trim();
  if (s.startsWith('#')) {
    const hex = s.length === 4 ? s.slice(1).replace(/./g, (ch) => ch + ch) : s.slice(1, 7);
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [128, 128, 128];
}
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

type Pal = { lo: RGB; hi: RGB; neg: RGB; mid: RGB; pos: RGB };
function palette(tk: ThemeTokens): Pal {
  const ink = parseColor(tk.ink);
  const sur = parseColor(tk.surface);
  const dark = tk.theme === 'dark';
  return { lo: dark ? sur : ink, hi: dark ? ink : sur, neg: parseColor(tk.divNeg), mid: parseColor(tk.divMid), pos: parseColor(tk.divPos) };
}

/** Pinta una matriz rows×cols (get(r, c)) en el canvas, escalada sin suavizado. */
function paint(cv: HTMLCanvasElement | null, rows: number, cols: number, get: (r: number, c: number) => number, signed: boolean, scale: number, pal: Pal, mark?: number) {
  if (!cv) return;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  const off = document.createElement('canvas');
  off.width = cols;
  off.height = rows;
  const octx = off.getContext('2d');
  if (!octx) return;
  const img = octx.createImageData(cols, rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const v = get(r, c);
      const col = signed ? (v >= 0 ? mix(pal.mid, pal.pos, Math.min(1, v / scale)) : mix(pal.mid, pal.neg, Math.min(1, -v / scale))) : mix(pal.lo, pal.hi, Math.max(0, Math.min(1, v / scale)));
      const k = 4 * (r * cols + c);
      img.data[k] = col[0];
      img.data[k + 1] = col[1];
      img.data[k + 2] = col[2];
      img.data[k + 3] = 255;
    }
  octx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.drawImage(off, 0, 0, cv.width, cv.height);
  if (mark !== undefined) {
    const y = ((mark + 0.5) / rows) * cv.height;
    ctx.strokeStyle = `rgb(${pal.pos.join(',')})`;
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, Math.max(0.5, y - cv.height / rows / 2 - 1), cv.width - 1, cv.height / rows + 2);
  }
}

type State = { L: Float64Array; S: Float64Array; it: number; rank: number; res: number; done: boolean };

export default function RobustPcaVideo({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const tokens = useThemeTokens();
  const pal = useMemo(() => palette(tokens), [tokens]);
  const vid = useMemo(makeVideo, []);
  const [lf, setLf] = useState(0); // log2 del factor sobre 1/sqrt(432)
  const lam = 2 ** lf / Math.sqrt(P);
  const [st, setSt] = useState<State | null>(null);
  const stepper = useStepper(T, { interval: 180, loop: true });
  const t = stepper.step;
  const job = useRef(0);
  const cM = useRef<HTMLCanvasElement | null>(null);
  const cL = useRef<HTMLCanvasElement | null>(null);
  const cS = useRef<HTMLCanvasElement | null>(null);
  const sM = useRef<HTMLCanvasElement | null>(null);
  const sL = useRef<HTMLCanvasElement | null>(null);
  const sS = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const id = ++job.current;
    let S = new Float64Array(P * T);
    let Y = new Float64Array(P * T);
    let L: Float64Array = new Float64Array(P * T);
    let it = 0;
    let rank = 0;
    let res = Infinity;
    const { M, mu, nM } = vid;
    const tmp = new Float64Array(P * T);
    let handle = 0;
    const run = () => {
      if (id !== job.current) return;
      for (let k = 0; k < PER_TICK && it < MAXIT; k++) {
        for (let i = 0; i < P * T; i++) tmp[i] = M[i] - S[i] + Y[i] / mu;
        const o = svt(tmp, P, T, 1 / mu);
        L = o.L;
        rank = o.rank;
        const thr = lam / mu;
        const S2 = new Float64Array(P * T);
        const Y2 = new Float64Array(P * T);
        let r2 = 0;
        for (let i = 0; i < P * T; i++) {
          S2[i] = soft(M[i] - L[i] + Y[i] / mu, thr);
          const rr = M[i] - L[i] - S2[i];
          r2 += rr * rr;
          Y2[i] = Y[i] + mu * rr;
        }
        S = S2;
        Y = Y2;
        it++;
        res = Math.sqrt(r2) / nM;
        if (res <= 1e-7) break;
      }
      const done = res <= 1e-7 || it >= MAXIT;
      setSt({ L, S, it, rank, res, done });
      if (!done) handle = window.setTimeout(run, 0);
    };
    handle = window.setTimeout(run, 20);
    return () => window.clearTimeout(handle);
  }, [lam, vid]);

  const stats = useMemo(() => {
    if (!st) return null;
    let e2 = 0;
    let n2 = 0;
    let tp = 0;
    let fp = 0;
    let fn = 0;
    let nz = 0;
    let nt = 0;
    for (let i = 0; i < P * T; i++) {
      const d = st.L[i] - vid.L0[i];
      e2 += d * d;
      n2 += vid.L0[i] * vid.L0[i];
      const truth = Math.abs(vid.M[i] - vid.L0[i]) > 0.02;
      const det = Math.abs(st.S[i]) > 0.02;
      if (st.S[i] !== 0) nz++;
      if (truth) nt++;
      if (det && truth) tp++;
      else if (det) fp++;
      else if (truth) fn++;
    }
    return { err: Math.sqrt(e2 / n2), prec: tp / Math.max(1, tp + fp), rec: tp / Math.max(1, tp + fn), nz: nz / (P * T), truth: nt / (P * T) };
  }, [st, vid]);

  const gap = 10;
  const W0 = Math.max(260, w);
  const panelW = Math.floor((W0 - 2 * gap) / 3);
  const panelH = Math.round((panelW * H) / W);
  const stripH = narrow ? 56 : 64;

  useEffect(() => {
    const L = st?.L;
    const S = st?.S;
    paint(cM.current, H, W, (r, c) => vid.M[(r * W + c) * T + t], false, 1.15, pal);
    paint(cL.current, H, W, (r, c) => (L ? L[(r * W + c) * T + t] : 0), false, 1.15, pal);
    paint(cS.current, H, W, (r, c) => (S ? S[(r * W + c) * T + t] : 0), true, 0.8, pal);
    paint(sM.current, T, P, (r, c) => vid.M[c * T + r], false, 1.15, pal, t);
    paint(sL.current, T, P, (r, c) => (L ? L[c * T + r] : 0), false, 1.15, pal, t);
    paint(sS.current, T, P, (r, c) => (S ? S[c * T + r] : 0), true, 0.8, pal, t);
  }, [st, t, pal, vid, panelW, W0]);

  const f = 2 ** lf;
  let msg = (en ? "Solving…" : 'Resolviendo…');
  let tone: 'info' | 'good' | 'warn' = 'info';
  if (st && stats) {
    if (stats.err < 0.01 && stats.prec > 0.95) {
      msg = (en ? `Exact separation. $\\mat{L}$ has rank ${st.rank} and contains the background and its lighting. $\\mat{S}$ contains only moving objects. Relative background error is ${stats.err.toExponential(1).replace("-", "−")} after ${st.it} iterations.` : `Separación exacta: $\\mat{L}$ tiene rango ${st.rank} (el fondo con su iluminación) y $\\mat{S}$ contiene solo los objetos. Error relativo del fondo ${stats.err.toExponential(1).replace('-', '−')} tras ${st.it} iteraciones.`);
      tone = 'good';
    } else if (f < 1) {
      msg = (en ? `Small $\\lambda$ makes $\\norm{\\mat{S}}_1$ cheap. ${num(100 * stats.nz, 1)}% of entries move into $\\mat{S}$, including some background, giving precision ${num(stats.prec, 2)}.` : `$\\lambda$ pequeño abarata $\\norm{\\mat{S}}_1$: ${num(100 * stats.nz, 1)} % de las entradas pasan a $\\mat{S}$ y el fondo se filtra a la parte dispersa (precisión ${num(stats.prec, 2)}).`);
      tone = 'warn';
    } else {
      msg = (en ? `Large $\\lambda$ penalizes $\\mat{S}$ heavily. Moving objects remain in $\\mat{L}$, which needs rank ${st.rank} to explain them as streaks (background error ${num(stats.err, 3)}, recall ${num(stats.rec, 2)}).${st.done && st.res > 1e-7 ? " ADMM did not converge in 300 iterations." : ""}` : `$\\lambda$ grande encarece $\\mat{S}$: los objetos se quedan en $\\mat{L}$, que necesita rango ${st.rank} para explicarlos como estelas (error del fondo ${num(stats.err, 3)}, recall ${num(stats.rec, 2)}).${st.done && st.res > 1e-7 ? ' ADMM no ha convergido en 300 iteraciones.' : ''}`);
      tone = 'warn';
    }
  }

  const canvasStyle = { display: 'block', width: '100%', maxWidth: '100%', imageRendering: 'pixelated' as const, border: '1px solid var(--viz-axis)', borderRadius: 2 };

  return (
    <Widget locale={locale}
      onReset={() => {
        setLf(0);
        stepper.reset();
      }}
      hint={en ? "Play the video and compare the three columns. Move $\\lambda$ to either extreme and see what breaks." : "Reproduce el vídeo y mira las tres columnas. Después mueve $\\lambda$ hacia los extremos: ¿qué se rompe por cada lado?"}
      controls={
        <>
          <Slider label={en ? "Factor $f$ in $\\lambda = f/\\sqrt{432}$" : "Factor $f$ en $\\lambda = f/\\sqrt{432}$"} value={lf} min={-3} max={3} step={0.25} onChange={setLf} format={(v) => `× ${num(2 ** v, v < 0 ? 3 : 2)}`} color="var(--viz-5)" />
          <Player locale={locale} stepper={stepper} label={(s) => (en ? `frame ${s + 1} of ${T}` : `fotograma ${s + 1} de ${T}`)} />
        </>
      }
      readouts={
        <>
          <Readout label="$\lambda$" value={num(lam, 4)} />
          <Readout label={en ? "ADMM iterations" : "Iteraciones de ADMM"} value={st ? String(st.it) : '…'} />
          <Readout label={en ? "Relative residual" : "Residuo relativo"} value={st ? st.res.toExponential(1).replace('-', '−') : '…'} />
          <Readout label={en ? "Rank of $\\mat{L}$" : "Rango de $\\mat{L}$"} value={st ? String(st.rank) : '…'} emphasis />
          <Readout label={en ? "Nonzero entries in $\\mat{S}$" : "Entradas no nulas de $\\mat{S}$"} value={stats ? `${num(100 * stats.nz, 1)} %` : '…'} />
          <Readout label={en ? "Object entries" : "Entradas de los objetos"} value={stats ? `${num(100 * stats.truth, 1)} %` : '…'} />
          <Readout label={en ? "Relative background error" : "Error relativo del fondo"} value={stats ? num(stats.err, 4) : '…'} />
          <Readout label={en ? "Precision and recall" : "Precisión y recall"} value={stats ? (en ? `${num(stats.prec, 2)} and ${num(stats.rec, 2)}` : `${num(stats.prec, 2)} y ${num(stats.rec, 2)}`) : '…'} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap, alignItems: 'end' }}>
          {[
            { r: cM, title: narrow ? `$\\mat{M}$, $t = ${t + 1}$` : (en ? `Frame $t = ${t + 1}$ of $\\mat{M}$` : `Fotograma $t = ${t + 1}$ de $\\mat{M}$`) },
            { r: cL, title: narrow ? (en ? "$\\mat{L}$ (background)" : '$\\mat{L}$ (fondo)') : (en ? "Low-rank $\\mat{L}$ (background)" : 'Rango bajo $\\mat{L}$ (fondo)') },
            { r: cS, title: narrow ? '$\\mat{S}$' : (en ? "Sparse $\\mat{S}$ (red +, blue −)" : 'Dispersa $\\mat{S}$ (rojo +, azul −)') },
          ].map((p, i) => (
            <div key={i} style={{ minWidth: 0 }}>
              <div style={panelTitle}>
                <RichText text={p.title} />
              </div>
              <canvas ref={p.r} width={panelW} height={panelH} style={canvasStyle} aria-label={p.title.replace(/\$/g, '')} role="img" />
            </div>
          ))}
        </div>
        <div style={{ ...panelTitle, marginTop: 14 }}>
          <RichText text={en ? "Full transposed matrices $\\mat{M} = \\mat{L} + \\mat{S}$. Each row is one frame (432 pixels). The outline marks the current frame." : "$\\mat{M} = \\mat{L} + \\mat{S}$ enteras y traspuestas: cada fila es un fotograma (432 píxeles); el marco señala el actual"} />
        </div>
        {[
          { r: sM, label: '$\\mat{M}$' },
          { r: sL, label: '$\\mat{L}$' },
          { r: sS, label: '$\\mat{S}$' },
        ].map((p, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '2.6rem minmax(0, 1fr)', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <div style={{ ...panelTitle, margin: 0, textAlign: 'right' }}>
              <RichText text={p.label} />
            </div>
            <canvas ref={p.r} width={Math.max(200, W0 - 50)} height={stripH} style={{ ...canvasStyle, height: stripH }} aria-label={en ? "Full matrix" : "Matriz completa"} role="img" />
          </div>
        ))}
      </div>
    </Widget>
  );
}
