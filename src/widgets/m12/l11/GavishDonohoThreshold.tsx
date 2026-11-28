import type { Locale } from '@/lib/i18n';
import { useMemo, useRef, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, clamp, thinSvd, gaussMatrix, orthonormal, scaleOf, linearTicks, panelTitle, TXT, SvgText } from './lib';

/*
  Interactivo 2 de m12-l11: un umbral duro para los valores singulares.
  Modelo explícito: Y = X + sigma Z con Z de 100×100 normales estándar, sigma = 1 y X = A diag(x_k sqrt(n) sigma) B^T de
  rango 6, A y B con columnas ortonormales al azar y x = (4, 2.5, 1.9, 1.5, 1.2, 0.7). Todo se mide en unidades de
  sqrt(n) sigma, en las que el bulk del ruido ocupa [0, 2]. Se calcula la SVD de Y y, para cada umbral tau, el error
  relativo ||X_tau - X||_F^2 / ||X||_F^2 de la SVD truncada a los valores singulares mayores que tau.
  Umbral de Gavish-Donoho: (4/sqrt(3)) sqrt(n) sigma_supuesta. Borde: 2 sqrt(n) sigma_supuesta.
*/

const N = 100;
const XS = [4, 2.5, 1.9, 1.5, 1.2, 0.7];
const R = XS.length;
const GD = 4 / Math.sqrt(3);
const TMIN = 1.2;
const TMAX = 5;
const YMAX = 1.6;
const INIT = { tau: 2.0, sr: 1, seed: 1 };

function simulate(seed: number) {
  const r = rng(seed * 7919 + 13);
  const A = orthonormal(r, N, R);
  const Bm = orthonormal(r, N, R);
  const Zm = gaussMatrix(r, N, N);
  const sq = Math.sqrt(N);
  const Y = new Float64Array(N * N);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      let v = Zm[i * N + j];
      for (let k = 0; k < R; k++) v += A[i * R + k] * XS[k] * sq * Bm[j * R + k];
      Y[i * N + j] = v;
    }
  const { s, U, V } = thinSvd(Y, N, N);
  const nX2 = XS.reduce((a, x) => a + x * x * N, 0);
  // err[r] = ||X - sum_{i<r} s_i u_i v_i^T||^2 / ||X||^2
  const err = [1];
  let acc = nX2;
  for (let i = 0; i < 60; i++) {
    let cross = 0;
    for (let k = 0; k < R; k++) {
      let ua = 0;
      let vb = 0;
      for (let t = 0; t < N; t++) {
        ua += U[t * N + i] * A[t * R + k];
        vb += V[t * N + i] * Bm[t * R + k];
      }
      cross += ua * XS[k] * sq * vb;
    }
    acc += -2 * s[i] * cross + s[i] * s[i];
    err.push(acc / nX2);
  }
  const y = Array.from(s, (v) => v / sq);
  const sorted = [...y].sort((a, b) => a - b);
  const ymed = (sorted[N / 2 - 1] + sorted[N / 2]) / 2;
  return { y, err, ymed };
}

export default function GavishDonohoThreshold({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [tau, setTau] = useState(INIT.tau);
  const [sr, setSr] = useState(INIT.sr);
  const [seed, setSeed] = useState(INIT.seed);
  const r = useMemo(() => simulate(seed), [seed]);
  const svgA = useRef<SVGSVGElement | null>(null);

  const rankAt = (t: number) => r.y.filter((v) => v > t).length;
  const errAt = (t: number) => r.err[Math.min(rankAt(t), r.err.length - 1)];
  const gdT = GD * sr;
  const edgeT = 2 * sr;
  const rk = rankAt(tau);
  const e = errAt(tau);
  const eGD = errAt(gdT);
  let best = 0;
  for (let k = 1; k <= 30; k++) if (r.err[k] < r.err[best]) best = k;
  const eBest = r.err[best];
  const eOracle = r.err[R];
  const eEdge = errAt(edgeT);

  const gap = 12;
  const W0 = Math.max(260, w);
  const Wa = narrow ? W0 : Math.floor((W0 - gap) / 2);
  const Wb = narrow ? W0 : W0 - gap - Wa;
  const H = narrow ? 210 : 250;
  const mg = { l: 40, r: 10, t: 14, b: 32 };
  const XMAX = Math.max(4.6, r.y[0] + 0.2);
  const ax = scaleOf(0, XMAX, mg.l, Wa - mg.r);
  const BW = 0.1;
  const nb = Math.ceil(XMAX / BW);
  const counts = new Array<number>(nb).fill(0);
  r.y.forEach((v) => counts[Math.min(nb - 1, Math.floor(v / BW))]++);
  const cmax = Math.max(...counts);
  const ay = scaleOf(0, cmax * 1.1, H - mg.b, mg.t);

  const bx = scaleOf(TMIN, TMAX, mg.l, Wb - mg.r);
  const by = scaleOf(0, YMAX, H - mg.b, mg.t);
  const curve: string[] = [];
  const steps = 300;
  for (let i = 0; i <= steps; i++) {
    const t = TMIN + ((TMAX - TMIN) * i) / steps;
    curve.push(`${i === 0 ? 'M' : 'L'}${bx(t)},${by(Math.min(YMAX, errAt(t)))}`);
  }

  const setFromPointer = (ev: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgA.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((ev.clientX - rect.left) / rect.width) * Wa;
    const v = ((px - mg.l) / (Wa - mg.l - mg.r)) * XMAX;
    setTau(Math.round(clamp(v, TMIN, TMAX) * 100) / 100);
  };

  const reset = () => {
    setTau(INIT.tau);
    setSr(INIT.sr);
    setSeed(INIT.seed);
  };

  let msg: string;
  let tone: 'info' | 'good' | 'warn' = 'info';
  if (sr < 0.95 && rankAt(gdT) > best + 2) {
    msg = (en ? `When $\\hat\\sigma$ exceeds the true value, the threshold discards ${best - rankAt(gdT)} useful ${best - rankAt(gdT) === 1 ? "component" : "components"}. Error is ${num(eGD, 3)} versus a minimum of ${num(eBest, 3)}.` : `Con $\\hat\\sigma$ por debajo de la real, el umbral $(4/\\sqrt3)\\sqrt n\\,\\hat\\sigma$ cae dentro del bulk y deja pasar ${rankAt(gdT) - best} direcciones de puro ruido: el error sube a ${num(eGD, 3)}.`);
    tone = 'warn';
  } else if (sr > 1.05 && rankAt(gdT) < best) {
    msg = `Con $\\hat\\sigma$ por encima de la real, el umbral descarta ${best - rankAt(gdT)} componente${best - rankAt(gdT) > 1 ? 's' : ''} útil${best - rankAt(gdT) > 1 ? 'es' : ''}: error ${num(eGD, 3)} frente al mínimo ${num(eBest, 3)}.`;
    tone = 'warn';
  } else if (rk === best) {
    msg = (en ? `This threshold retains ${rk} components, giving the minimum error of ${num(eBest, 3)}. The weak signals ($x = 1.5$ and $1.2$, below $\\sqrt 3$) cling to the bulk edge. Keeping them worsens error because their singular vectors are poorly aligned.` : `Este umbral conserva ${rk} componentes, las del mínimo (${num(eBest, 3)}). Las señales débiles ($x = 1.5$ y $1.2$, por debajo de $\\sqrt 3$) quedan pegadas al borde del bulk y añadirlas empeora el error: sus vectores singulares están demasiado desalineados.`);
    tone = 'good';
  } else if (rk > best) {
    const extra = rk - best;
    msg = (en ? `You retain ${rk} components and the error is ${num(e, 3)}. ${extra === 1 ? "The extra component reaches" : `The ${extra} extra components reach`} the bulk edge or just beyond it, but add more noise than signal. The minimum is ${num(eBest, 3)} at ${best} components.` : `Conservas ${rk} componentes y el error es ${num(e, 3)}. ${extra === 1 ? 'La que sobra asoma' : `Las ${extra} que sobran asoman`} (o casi) sobre el bulk, pero ${extra === 1 ? 'aporta' : 'aportan'} más ruido que señal: el mínimo, ${num(eBest, 3)}, está en ${best}.`);
  } else {
    msg = (en ? `You retain only ${rk} and discard recoverable signal. The minimum error ${num(eBest, 3)} comes from retaining ${best} components.` : `Conservas solo ${rk}: tiras señal recuperable. El mínimo, ${num(eBest, 3)}, se alcanza con ${best} componentes.`);
  }

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Drag on the histogram or use the slider to move the threshold and find the minimum error. Then change $\\hat\\sigma/\\sigma$." : "Arrastra sobre el histograma (o usa el deslizador) para mover el umbral y busca el mínimo del error. Después cambia $\\hat\\sigma/\\sigma$."}
      controls={
        <>
          <Slider label={en ? "Threshold $\\tau$ (in units of $\\sqrt{n}\\,\\sigma$)" : "Umbral $\\tau$ (en unidades de $\\sqrt{n}\\,\\sigma$)"} value={tau} min={TMIN} max={TMAX} step={0.01} onChange={setTau} format={(v) => num(v, 2)} color="var(--viz-5)" />
          <Slider label={en ? "Assumed $\\hat\\sigma/\\sigma$" : "$\\hat\\sigma/\\sigma$ supuesta"} value={sr} min={0.5} max={2} step={0.05} onChange={setSr} format={(v) => num(v, 2)} color="var(--viz-3)" />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Resample noise' : 'Otra muestra de ruido'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Your threshold: components" : "Tu umbral: componentes"} value={String(rk)} color="var(--viz-5)" />
          <Readout label={en ? "Your threshold: relative error" : "Tu umbral: error relativo"} value={num(e, 3)} color="var(--viz-5)" emphasis />
          <Readout label="Gavish-Donoho" value={`${num(eGD, 3)} (${rankAt(gdT)} comp.)`} color="var(--viz-3)" />
          <Readout label={en ? "Bulk edge" : "Borde del bulk"} value={`${num(eEdge, 3)} (${rankAt(edgeT)} comp.)`} color="var(--viz-8)" />
          <Readout label={en ? "Minimum possible" : "Mínimo posible"} value={`${num(eBest, 3)} (${best} comp.)`} />
          <Readout label={en ? "Truncate to true rank" : "Truncar al rango verdadero"} value={`${num(eOracle, 3)} (6 comp.)`} />
          <Readout label={en ? "Threshold with unknown $\\sigma$: $2.858\\,y_{\\mathrm{med}}$" : "Umbral sin conocer $\\sigma$: $2.858\\,y_{\\mathrm{med}}$"} value={num(2.858 * r.ymed, 3)} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Singular values $y_i = s_i/(\\sqrt n\\,\\sigma)$ of $\\mat{Y}$" : "Valores singulares $y_i = s_i/(\\sqrt n\\,\\sigma)$ de $\\mat{Y}$"} />
          </div>
          <svg
            ref={svgA}
            viewBox={`0 0 ${Wa} ${H}`}
            width={Wa}
            height={H}
            role="img"
            aria-label={en ? "Singular value histogram with threshold" : "Histograma de valores singulares con el umbral"}
            style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'ew-resize' }}
            onPointerDown={(ev) => {
              (ev.currentTarget as SVGSVGElement).setPointerCapture(ev.pointerId);
              setFromPointer(ev);
            }}
            onPointerMove={(ev) => {
              if (ev.buttons) setFromPointer(ev);
            }}
          >
            <g aria-hidden="true">
              <line x1={mg.l} x2={Wa - mg.r} y1={H - mg.b} y2={H - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              {linearTicks(0, XMAX, 5).map((t) => (
                <text key={t.v} x={ax(t.v)} y={H - mg.b + 14} textAnchor="middle" style={TXT}>
                  {t.label}
                </text>
              ))}
              {linearTicks(0, cmax * 1.1, 3).map((t) => (
                <text key={`c${t.v}`} x={mg.l - 6} y={ay(t.v) + 3.8} textAnchor="end" style={TXT}>
                  {t.label}
                </text>
              ))}
              <text x={(mg.l + Wa - mg.r) / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
                y (unidades de √n σ)
              </text>
            </g>
            {counts.map((c, i) =>
              c > 0 ? <rect key={i} x={ax(i * BW) + 0.5} y={ay(c)} width={Math.max(1, ax(BW) - ax(0) - 1)} height={H - mg.b - ay(c)} fill={i * BW >= tau ? 'var(--viz-1)' : 'var(--ink-3)'} opacity={i * BW >= tau ? 0.95 : 0.55} /> : null,
            )}
            {r.y
              .filter((v) => v > 2.05)
              .map((v, i) => (
                <line key={i} x1={ax(v)} x2={ax(v)} y1={H - mg.b} y2={H - mg.b - 22} stroke={v > tau ? 'var(--viz-1)' : 'var(--ink-3)'} strokeWidth={2} />
              ))}
            <line x1={ax(edgeT)} x2={ax(edgeT)} y1={mg.t} y2={H - mg.b} stroke="var(--viz-8)" strokeWidth={1.5} strokeDasharray="5 4" />
            <line x1={ax(gdT)} x2={ax(gdT)} y1={mg.t} y2={H - mg.b} stroke="var(--viz-3)" strokeWidth={1.75} strokeDasharray="2 3" />
            <line x1={ax(tau)} x2={ax(tau)} y1={mg.t} y2={H - mg.b} stroke="var(--viz-5)" strokeWidth={2.5} />
            <SvgText x={ax(tau) + 5} y={mg.t + 10} color="var(--viz-5)">
              {`τ = ${num(tau, 2)}`}
            </SvgText>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Relative error $\\norm{\\hat{\\mat{X}}_\\tau - \\mat{X}}_F^2/\\norm{\\mat{X}}_F^2$ as a function of $\\tau$" : "Error relativo $\\norm{\\hat{\\mat{X}}_\\tau - \\mat{X}}_F^2/\\norm{\\mat{X}}_F^2$ según $\\tau$"} />
          </div>
          <svg viewBox={`0 0 ${Wb} ${H}`} width={Wb} height={H} role="img" aria-label={en ? "Reconstruction error versus threshold" : "Error de reconstrucción frente al umbral"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {linearTicks(0, YMAX, 4).map((t) => (
                <g key={t.v}>
                  <line x1={mg.l} x2={Wb - mg.r} y1={by(t.v)} y2={by(t.v)} stroke="var(--viz-grid)" />
                  <text x={mg.l - 6} y={by(t.v) + 3.8} textAnchor="end" style={TXT}>
                    {t.label}
                  </text>
                </g>
              ))}
              <line x1={mg.l} x2={Wb - mg.r} y1={H - mg.b} y2={H - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              {linearTicks(TMIN, TMAX, 5).map((t) => (
                <text key={t.v} x={bx(t.v)} y={H - mg.b + 14} textAnchor="middle" style={TXT}>
                  {t.label}
                </text>
              ))}
              <text x={(mg.l + Wb - mg.r) / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
                umbral τ (unidades de √n σ)
              </text>
            </g>
            <line x1={mg.l} x2={Wb - mg.r} y1={by(eBest)} y2={by(eBest)} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />
            <path d={curve.join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
            {edgeT >= TMIN && edgeT <= TMAX && <line x1={bx(edgeT)} x2={bx(edgeT)} y1={mg.t} y2={H - mg.b} stroke="var(--viz-8)" strokeWidth={1.5} strokeDasharray="5 4" />}
            {gdT >= TMIN && gdT <= TMAX && <line x1={bx(gdT)} x2={bx(gdT)} y1={mg.t} y2={H - mg.b} stroke="var(--viz-3)" strokeWidth={1.75} strokeDasharray="2 3" />}
            <circle cx={bx(tau)} cy={by(Math.min(YMAX, e))} r={5.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <SvgText x={Wb - mg.r - 4} y={by(eBest) - 5} anchor="end" color="var(--ink-2)">
              {(en ? `minimum ${num(eBest, 3)}` : `mínimo ${num(eBest, 3)}`)}
            </SvgText>
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "your threshold $\\tau$" : 'tu umbral $\\tau$'), color: 'var(--viz-5)', kind: 'line' },
          { label: 'Gavish-Donoho $(4/\\sqrt3)\\,\\hat\\sigma/\\sigma$', color: 'var(--viz-3)', kind: 'dash' },
          { label: (en ? "bulk edge $2\\,\\hat\\sigma/\\sigma$" : 'borde del bulk $2\\,\\hat\\sigma/\\sigma$'), color: 'var(--viz-8)', kind: 'dash' },
          { label: (en ? "retained singular values" : 'valores singulares conservados'), color: 'var(--viz-1)', kind: 'area' },
        ]}
      />
    </Widget>
  );
}
