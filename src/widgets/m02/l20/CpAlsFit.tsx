import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Callout, RichText, Legend, LineChart, Player, useStepper, rng, VIZ, type Series } from '@/widgets/kit';
import { useMounted, useElementWidth, solveRight, nf, r2, type Mat } from './lib';

/*
  Ajuste CP por mínimos cuadrados alternos y degeneración.
  Pregunta: ¿qué pasa al ajustar una CP con el rango correcto, con uno corto, con uno largo, y con un tensor que no tiene
  mejor aproximación de ese rango?
  Tensor sintético usuarios (12) × productos (10) × semanas (8). Con «rango 3 + ruido», ALS con R = 3 recupera los tres
  patrones (compra estable, tendencia creciente, ciclo de cuatro semanas) y el error baja hasta el nivel del ruido.
  Con el «tensor límite» (rango 3, rango frontera 2) y R = 2, el error baja sin tocar fondo mientras dos componentes
  crecen con signos opuestos (congruencia → −1): la mejor aproximación de rango 2 no existe.
*/

const I = 12, J = 10, K = 8;
const ITERS = 500;
type Data = 'rank3' | 'border';

const bump = (n: number, c: number, w: number, base: number) => Array.from({ length: n }, (_, t) => base + Math.exp(-(((t - c) / w) ** 2)));

const TRUE_A = [bump(I, 2, 2.2, 0.2), bump(I, 6, 2, 0.2), bump(I, 10, 2, 0.2)];
const TRUE_B = [bump(J, 1.5, 1.5, 0.1), bump(J, 4.5, 1.5, 0.1), bump(J, 7.5, 1.5, 0.1)];
const TRUE_C = [Array(K).fill(1), Array.from({ length: K }, (_, k) => 0.25 + 0.12 * k), Array.from({ length: K }, (_, k) => 0.7 + 0.5 * Math.cos((2 * Math.PI * k) / 4))];
const PATTERN = ['compra estable', 'tendencia creciente', 'ciclo de 4 semanas'];

function outerSum(As: number[][], Bs: number[][], Cs: number[][]): Float64Array {
  const X = new Float64Array(I * J * K);
  for (let r = 0; r < As.length; r++) for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) {
    const ab = As[r][i] * Bs[r][j];
    for (let k = 0; k < K; k++) X[(i * J + j) * K + k] += ab * Cs[r][k];
  }
  return X;
}
const fro = (X: Float64Array) => Math.sqrt(X.reduce((s, x) => s + x * x, 0));

function makeData(d: Data): { X: Float64Array; noise: number } {
  if (d === 'rank3') {
    const X = outerSum(TRUE_A, TRUE_B, TRUE_C);
    const g = rng(11);
    const N = new Float64Array(X.length).map(() => g.normal());
    const s = (0.05 * fro(X)) / fro(N);
    const Y = X.map((x, t) => x + s * N[t]);
    return { X: Y, noise: (s * fro(N)) / fro(Y) };
  }
  const a1 = bump(I, 2.5, 2, 0.1), a2 = bump(I, 8.5, 2, 0.1);
  const b1 = bump(J, 2, 1.5, 0.1), b2 = bump(J, 7, 1.5, 0.1);
  const c1 = Array(K).fill(1), c2 = Array.from({ length: K }, (_, k) => Math.cos((2 * Math.PI * k) / 4));
  return { X: outerSum([a1, a1, a2], [b1, b2, b1], [c2, c1, c1]), noise: 0 };
}

type Snap = { A: Mat; B: Mat; C: Mat };
type Hist = { err: number[]; lam: number[]; cong: number[]; snaps: Snap[] };

/** En ejes logarítmicos el kit etiqueta todas las subdivisiones: solo se rotulan 1, 2 y 5 de cada década. */
function logFmt(v: number) {
  const m = v / 10 ** Math.floor(Math.log10(v) + 1e-9);
  if (![1, 2, 5].some((k) => Math.abs(m - k) < 1e-6)) return '';
  return v >= 1 ? String(Math.round(v)) : String(Number(v.toPrecision(1)));
}

const col = (M: Mat, r: number) => M.map((row) => row[r]);
const nrm = (v: number[]) => Math.sqrt(v.reduce((s, x) => s + x * x, 0));
const dotv = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

function runAls(X: Float64Array, R: number, seed: number): Hist {
  const g = rng(1000 + seed * 7919 + R);
  const rnd = (n: number) => Array.from({ length: n }, () => Array.from({ length: R }, () => g.normal()));
  let A = rnd(I), B = rnd(J), C = rnd(K);
  const nX = fro(X);
  const hist: Hist = { err: [], lam: [], cong: [], snaps: [] };
  const gram = (M: Mat) => Array.from({ length: R }, (_, a) => Array.from({ length: R }, (_, b) => M.reduce((s, row) => s + row[a] * row[b], 0)));
  const had = (P: Mat, Q: Mat) => P.map((row, a) => row.map((x, b) => x * Q[a][b]));
  const record = () => {
    let e = 0;
    for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) for (let k = 0; k < K; k++) {
      let s = 0;
      for (let r = 0; r < R; r++) s += A[i][r] * B[j][r] * C[k][r];
      const d = X[(i * J + j) * K + k] - s;
      e += d * d;
    }
    const ca = Array.from({ length: R }, (_, r) => col(A, r)), cb = Array.from({ length: R }, (_, r) => col(B, r)), cc = Array.from({ length: R }, (_, r) => col(C, r));
    const lam = ca.map((a, r) => nrm(a) * nrm(cb[r]) * nrm(cc[r]));
    let cong = 1;
    for (let r = 0; r < R; r++) for (let s = r + 1; s < R; s++) {
      const v = (dotv(ca[r], ca[s]) / (nrm(ca[r]) * nrm(ca[s]) || 1)) * (dotv(cb[r], cb[s]) / (nrm(cb[r]) * nrm(cb[s]) || 1)) * (dotv(cc[r], cc[s]) / (nrm(cc[r]) * nrm(cc[s]) || 1));
      cong = Math.min(cong, v);
    }
    hist.err.push(Math.sqrt(e) / nX);
    hist.lam.push(Math.max(...lam));
    hist.cong.push(R > 1 ? cong : 1);
    hist.snaps.push({ A: A.map((r) => r.slice()), B: B.map((r) => r.slice()), C: C.map((r) => r.slice()) });
  };
  record();
  for (let it = 0; it < ITERS; it++) {
    // modo 1: A ← X₍₁₎ (C ⊙ B) [(BᵀB) * (CᵀC)]⁻¹, con el MTTKRP calculado sin formar Khatri-Rao
    const M1 = Array.from({ length: I }, () => new Array(R).fill(0));
    for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) for (let k = 0; k < K; k++) {
      const x = X[(i * J + j) * K + k];
      for (let r = 0; r < R; r++) M1[i][r] += x * B[j][r] * C[k][r];
    }
    A = solveRight(M1, had(gram(B), gram(C)));
    const M2 = Array.from({ length: J }, () => new Array(R).fill(0));
    for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) for (let k = 0; k < K; k++) {
      const x = X[(i * J + j) * K + k];
      for (let r = 0; r < R; r++) M2[j][r] += x * A[i][r] * C[k][r];
    }
    B = solveRight(M2, had(gram(A), gram(C)));
    const M3 = Array.from({ length: K }, () => new Array(R).fill(0));
    for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) for (let k = 0; k < K; k++) {
      const x = X[(i * J + j) * K + k];
      for (let r = 0; r < R; r++) M3[k][r] += x * A[i][r] * B[j][r];
    }
    C = solveRight(M3, had(gram(A), gram(B)));
    record();
  }
  return hist;
}

/** Interactivo de m02-l20: CP-ALS sobre un tensor usuarios × productos × semanas, con recuperación y degeneración. */
export default function CpAlsFit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner en={locale === 'en'} /> : <div style={{ minHeight: 720 }} aria-busy="true" />;
}

function MiniBars({ v, ref0, color, w, h }: { v: number[]; ref0?: number[] | null; color: string; w: number; h: number }) {
  const n = v.length;
  const bw = w / n;
  const mid = h / 2;
  const sc = (h / 2 - 2) / Math.max(1e-9, ...v.map(Math.abs), ...(ref0 ?? []).map(Math.abs));
  return (
    <svg width={w} height={h} aria-hidden="true" style={{ display: 'block' }}>
      <line x1={0} x2={w} y1={mid} y2={mid} stroke="var(--viz-axis)" strokeWidth={1} />
      {v.map((x, t) => {
        const hh = Math.abs(x) * sc;
        return <rect key={t} x={r2(t * bw + bw * 0.15)} y={r2(x >= 0 ? mid - hh : mid)} width={r2(bw * 0.7)} height={r2(Math.max(0.5, hh))} rx={1.5} fill={color} opacity={0.85} />;
      })}
      {ref0 && ref0.map((x, t) => <circle key={`r${t}`} cx={r2(t * bw + bw / 2)} cy={r2(mid - x * sc)} r={2} fill="var(--surface)" stroke="var(--ink-2)" strokeWidth={1.2} />)}
    </svg>
  );
}

function MiniLine({ v, ref0, color, w, h }: { v: number[]; ref0?: number[] | null; color: string; w: number; h: number }) {
  const n = v.length;
  const mid = h / 2;
  const sc = (h / 2 - 3) / Math.max(1e-9, ...v.map(Math.abs), ...(ref0 ?? []).map(Math.abs));
  const px = (t: number) => r2(4 + (t * (w - 8)) / (n - 1));
  const path = (u: number[]) => u.map((x, t) => `${t ? 'L' : 'M'}${px(t)},${r2(mid - x * sc)}`).join('');
  return (
    <svg width={w} height={h} aria-hidden="true" style={{ display: 'block' }}>
      <line x1={0} x2={w} y1={mid} y2={mid} stroke="var(--viz-axis)" strokeWidth={1} />
      {ref0 && <path d={path(ref0)} fill="none" stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="3 3" />}
      <path d={path(v)} fill="none" stroke={color} strokeWidth={2} />
      {v.map((x, t) => (
        <circle key={t} cx={px(t)} cy={r2(mid - x * sc)} r={2.4} fill={color} />
      ))}
    </svg>
  );
}

function Inner({ en }: { en: boolean }) {
  const [data, setData] = useState<Data>('rank3');
  const [R, setR] = useState(3);
  const [seed, setSeed] = useState(0);
  const stepper = useStepper(ITERS + 1, { interval: 30, startAtEnd: true });
  const [ref, width] = useElementWidth<HTMLDivElement>(560);

  const { X, noise } = useMemo(() => makeData(data), [data]);
  const hist = useMemo(() => runAls(X, R, seed), [X, R, seed]);
  const t = Math.min(stepper.step, ITERS);
  const nX = fro(X);

  const restart = (fn: () => void) => {
    fn();
    stepper.setStep(0);
    stepper.setPlaying(true);
  };

  // factores normalizados del paso actual, con signos convenidos (b y c suman positivo; el signo pasa a a)
  const snap = hist.snaps[t];
  const comps = Array.from({ length: R }, (_, r) => {
    let a = col(snap.A, r), b = col(snap.B, r), c = col(snap.C, r);
    const lam = nrm(a) * nrm(b) * nrm(c);
    a = a.map((x) => x / (nrm(a) || 1));
    b = b.map((x) => x / (nrm(b) || 1));
    c = c.map((x) => x / (nrm(c) || 1));
    const sb = Math.sign(b.reduce((s, x) => s + x, 0)) || 1, sc = Math.sign(c.reduce((s, x) => s + x, 0)) || 1;
    b = b.map((x) => x * sb);
    c = c.map((x) => x * sc);
    a = a.map((x) => x * sb * sc);
    // emparejamiento con los patrones verdaderos (solo en el tensor de rango 3)
    let best = -1, bestC = 0;
    if (data === 'rank3')
      for (let s = 0; s < 3; s++) {
        const cg = Math.abs((dotv(a, TRUE_A[s]) / nrm(TRUE_A[s])) * (dotv(b, TRUE_B[s]) / nrm(TRUE_B[s])) * (dotv(c, TRUE_C[s]) / nrm(TRUE_C[s])));
        if (cg > bestC) {
          bestC = cg;
          best = s;
        }
      }
    return { a, b, c, lam, best, bestC };
  });

  const err = hist.err[t], lam = hist.lam[t], cong = hist.cong[t];
  const degenerate = R > 1 && cong < -0.8;
  const cols = width >= 520 ? 2 : 1;
  // la iteración 0 es el inicio aleatorio: las curvas empiezan tras el primer barrido
  const errSeries: Series[] = [{ name: en ? 'relative error' : 'error relativo', points: hist.err.slice(1, t + 1).map((e, k) => [k + 1, Math.min(1, Math.max(e, 1e-6))] as [number, number]), color: 'var(--viz-1)' }];
  if (data === 'rank3') errSeries.push({ name: en ? 'noise level' : 'nivel del ruido', points: [[0, noise], [ITERS, noise]], color: 'var(--ink-2)', dashed: true });
  const lamSeries: Series[] = [{ name: en ? 'largest weight' : 'mayor peso', points: hist.lam.slice(1, t + 1).map((e, k) => [k + 1, Math.min(100, Math.max(1, e))] as [number, number]), color: 'var(--viz-8)' }];

  const panelW = Math.max(60, Math.floor((width - 92) / 3) - 8);

  const msg = (() => {
    if (data === 'border' && R === 2)
      return { tone: 'warn' as const, text: en ? 'Degeneracy: error falls ever more slowly and never reaches a minimum, while two nearly equal components of opposite signs grow (congruence near $-1$). The best rank-2 approximation **does not exist**.' : 'Degeneración: el error baja cada vez más despacio y nunca llega a un mínimo, mientras dos componentes casi iguales con signos opuestos crecen (congruencia cerca de $-1$). La mejor aproximación de rango 2 **no existe**.' };
    if (degenerate) return { tone: 'warn' as const, text: en ? 'Two nearly opposite components (congruence $< -0.8$) cancel each other. This signals excessive rank or a problem without a minimum.' : 'Dos componentes casi opuestos (congruencia $< -0.8$): se cancelan entre sí. Es la firma de un rango demasiado alto o de un problema sin mínimo.' };
    if (data === 'rank3' && R < 3) return { tone: 'info' as const, text: en ? `Insufficient rank: error stalls at ${nf(err, 3)}, well above noise (${nf(noise, 3)}).` : `Rango insuficiente: el error se estanca en ${nf(err, 3)}, muy por encima del ruido (${nf(noise, 3)}).` };
    if (data === 'rank3' && R === 3) return { tone: 'good' as const, text: en ? 'With the true rank, error falls to the noise level and each component matches a real pattern (gray dots and lines).' : 'Con el rango verdadero, el error baja hasta el nivel del ruido y cada componente coincide con un patrón real (puntos y trazos grises).' };
    if (data === 'rank3') return { tone: 'info' as const, text: en ? 'Extra components fit noise: error barely falls below the noise level and factors cease to be interpretable.' : 'Sobran componentes: el error apenas baja del ruido (se ajusta ruido) y los factores dejan de ser interpretables.' };
    return { tone: 'info' as const, text: en ? 'With $R = 3$ the decomposition is exact (the tensor has rank 3). Try $R = 2$.' : 'Con $R = 3$ la descomposición es exacta (el tensor tiene rango 3). Prueba $R = 2$.' };
  })();

  return (
    <Widget
      layout="bottom"
      hint={en ? "Choose tensor and rank $R$; ALS starts from a random initialization. Observe curves and factors." : "Elige el tensor y el rango $R$; ALS arranca desde un inicio aleatorio. Observa las curvas y los factores."}
      onReset={() =>
        restart(() => {
          setData('rank3');
          setR(3);
          setSeed(0);
        })
      }
      controls={
        <div style={{ display: 'grid', gridTemplateColumns: width < 520 ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '12px 20px', alignItems: 'end', minWidth: 0, width: '100%', gridColumn: '1 / -1' }}>
          {/* envuelto: el kit da grid-column: span 2 al Segmented en layout bottom y crearía una columna fantasma en móvil */}
          <div style={{ minWidth: 0 }}>
          <Segmented
            label="Tensor"
            value={data}
            onChange={(v) =>
              restart(() => {
                setData(v);
                setR(v === 'border' ? 2 : 3);
              })
            }
            options={[
              { value: 'rank3', label: en ? 'Rank 3 + noise' : 'Rango 3 + ruido' },
              { value: 'border', label: en ? 'Border tensor' : 'Tensor límite' },
            ]}
          />
          </div>
          <Slider label={en ? "Fit rank $R$" : "Rango del ajuste $R$"} value={R} min={1} max={5} step={1} onChange={(v) => restart(() => setR(v))} format={(v) => String(v)} />
          <div style={{ whiteSpace: 'nowrap' }}>
            <Button onClick={() => restart(() => setSeed((s) => s + 1))}>{en ? 'Another random start' : 'Otro inicio aleatorio'}</Button>
          </div>
          <Player stepper={stepper} label={(s) => `${en ? 'iteration' : 'iteración'} ${Math.min(s, ITERS)}`} />
        </div>
      }
      readouts={
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 12rem), 1fr))', gap: '4px 16px', flex: '1 1 100%', minWidth: 0 }}>
          <Readout label={en ? "iteration" : "iteración"} value={`${t}`} />
          <Readout label={en ? "relative error" : "error relativo"} value={nf(err, 4)} emphasis />
          <Readout label={en ? "largest weight $\\lambda_r$ (and $\\norm{\\mat{\\mathcal{X}}}_F$)" : "mayor peso $\\lambda_r$ (y $\\norm{\\mat{\\mathcal{X}}}_F$)"} value={`${nf(lam, 1)} (${nf(nX, 1)})`} />
          <Readout label={en ? "minimum congruence between components" : "congruencia mínima entre componentes"} value={R > 1 ? nf(cong, 3) : '·'} />
          <div style={{ gridColumn: '1 / -1' }}>
            <Callout tone={msg.tone}>
              <RichText text={msg.text} />
            </Callout>
          </div>
        </div>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 16 }}>
          <div style={{ minWidth: 0 }}>
            <LineChart series={errSeries} x={{ label: en ? 'iteration' : 'iteración', domain: [0, ITERS] }} y={{ label: en ? 'relative error' : 'error relativo', log: true, domain: [data === 'rank3' ? 0.02 : 0.003, 1], format: logFmt }} height={190} marker={t} hover={false} />
          </div>
          <div style={{ minWidth: 0 }}>
            <LineChart series={lamSeries} x={{ label: en ? 'iteration' : 'iteración', domain: [0, ITERS] }} y={{ label: en ? 'largest weight λ' : 'mayor peso λ', log: true, domain: [1, 100], format: logFmt }} height={190} marker={t} hover={false} />
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          <Legend
            items={[
              ...comps.map((_, r) => ({ label: `${en ? 'component' : 'componente'} ${r + 1}`, color: VIZ(r + 1), kind: 'area' as const })),
              ...(data === 'rank3' ? [{ label: en ? 'true pattern' : 'patrón verdadero', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
            ]}
          />
          <div style={{ display: 'grid', gridTemplateColumns: `84px repeat(3, minmax(0, 1fr))`, gap: '6px 8px', alignItems: 'center', marginTop: 8, fontFamily: 'var(--font-sans)' }}>
            <span />
            <span style={{ fontSize: '0.74rem', color: 'var(--ink-3)' }}>{en ? 'users' : 'usuarios'}</span>
            <span style={{ fontSize: '0.74rem', color: 'var(--ink-3)' }}>{en ? 'products' : 'productos'}</span>
            <span style={{ fontSize: '0.74rem', color: 'var(--ink-3)' }}>{en ? 'weeks' : 'semanas'}</span>
            {comps.map((cp, r) => {
              const showRef = data === 'rank3' && cp.bestC > 0.6;
              const tr = (v: number[][]) => (showRef ? v[cp.best].map((x) => x / nrm(v[cp.best])) : null);
              return [
                <div key={`l${r}`} style={{ fontSize: '0.74rem', color: 'var(--ink-2)', lineHeight: 1.25, borderLeft: `4px solid ${VIZ(r + 1)}`, paddingLeft: 6 }}>
                  <div>
                    <RichText text={`$\\lambda_${r + 1} = ${nf(cp.lam, 1).replace('−', '-')}$`} />
                  </div>
                  {data === 'rank3' && <div style={{ color: 'var(--ink-3)' }}>{cp.bestC > 0.6 ? `${en ? ['steady purchasing', 'rising trend', '4-week cycle'][cp.best] : PATTERN[cp.best]} (${nf(cp.bestC, 2)})` : (en ? 'no pattern' : 'sin patrón')}</div>}
                </div>,
                <MiniBars key={`a${r}`} v={cp.a} ref0={tr(TRUE_A)} color={VIZ(r + 1)} w={panelW} h={44} />,
                <MiniBars key={`b${r}`} v={cp.b} ref0={tr(TRUE_B)} color={VIZ(r + 1)} w={panelW} h={44} />,
                <MiniLine key={`c${r}`} v={cp.c} ref0={tr(TRUE_C)} color={VIZ(r + 1)} w={panelW} h={44} />,
              ];
            })}
          </div>
        </div>
      </div>
    </Widget>
  );
}
