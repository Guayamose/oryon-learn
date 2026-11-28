import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend, LiveTex } from '@/widgets/kit';
import { useNarrow, useWidth, num, panelTitle, scaleOf, linearTicks, diverging, corr, TXT, fitScales } from './lib';
import { diffusionFit, sqDists } from './core';
import { skewedArc } from './data';

/*
  Interactivo 4 de m12-l16: la densidad engaña.
  Pregunta: ¿qué hace la normalización α de los diffusion maps con un muestreo no uniforme?
  Modelo explícito: 150 puntos sobre un arco de 200° de radio 1 con abscisa normalizada s de densidad ∝ exp(−βs),
  tomados en los cuantiles (sin azar); núcleo gaussiano con ε = 0.05. Para α = 1 el límite es el Laplaciano del arco
  con condiciones de Neumann, cuya primera autofunción es cos(πs) sea cual sea la densidad. Se ajusta a·ψ₁ ≈ cos(πs)
  por mínimos cuadrados y se mide el error máximo.
*/

const N = 150;
const EPS = 0.05;

export default function AlphaDensity({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [alpha, setAlpha] = useState(0);
  const [beta, setBeta] = useState(3);

  const data = useMemo(() => {
    const A = skewedArc(N, beta);
    return { ...A, D2: sqDists(A.X) };
  }, [beta]);
  const res = useMemo(() => {
    const M = diffusionFit(data.X, EPS, alpha, 3, data.D2);
    const psi = M.psi.map((r) => r[1]);
    const c = data.s.map((v) => Math.cos(Math.PI * v));
    let num_ = 0;
    let den = 0;
    psi.forEach((v, i) => {
      num_ += v * c[i];
      den += v * v;
    });
    const a = num_ / den;
    const fitPsi = psi.map((v) => a * v);
    const err = Math.max(...fitPsi.map((v, i) => Math.abs(v - c[i])));
    return { fitPsi, err, rho: Math.abs(corr(psi, c)), lam: M.lam[1] };
  }, [data, alpha]);

  const W = Math.max(260, w);
  const gap = 12;
  const W1 = narrow ? W : Math.floor((W - gap) * 0.42);
  const W2 = narrow ? W : W - gap - W1;
  const H = narrow ? 200 : 240;
  const { sx, sy } = useMemo(() => fitScales(data.X.concat([[0, 1.08], [0, -0.45]]), W1, H, 16), [data, W1, H]);
  const mg = { l: 34, r: 10, t: 10, b: 30 };
  const cx = scaleOf(0, 1, mg.l, W2 - mg.r);
  const cy = scaleOf(-1.2, 1.2, H - mg.b, mg.t);
  const ref_ = Array.from({ length: 101 }, (_, i) => i / 100);
  const refPath = ref_.map((s, i) => `${i ? 'L' : 'M'}${cx(s)},${cy(Math.cos(Math.PI * s))}`).join('');
  const psiPath = data.s.map((s, i) => `${i ? 'L' : 'M'}${cx(s)},${cy(res.fitPsi[i])}`).join('');

  const msg =
    beta < 0.05
      ? (en ? 'With uniform sampling all α give the same eigenfunction: no density correction is needed.' : 'Con muestreo uniforme todas las α dan la misma autofunción: no hay densidad que corregir.')
      : alpha > 0.95
        ? (en ? `With $\\alpha = 1$ the first eigenfunction matches $\\cos(\\pi s)$ (maximum error ${num(res.err, 3)}) even though density varies by a factor of ${num(Math.exp(beta), 1)}: the limiting operator is Laplace–Beltrami and sees only geometry.` : `Con $\\alpha = 1$ la primera autofunción coincide con $\\cos(\\pi s)$ (error máximo ${num(res.err, 3)}) aunque la densidad varíe un factor ${num(Math.exp(beta), 1)}: el operador límite es el de Laplace-Beltrami y solo ve la geometría.`)
        : (en ? `With $\\alpha = ${num(alpha, 2)}$ the limiting operator has drift $2(1 - \\alpha)\\langle\\nabla\\log q, \\nabla f\\rangle$: la autofunción casi no varía en la zona densa y concentra su variación en la escasa (maximum error ${num(res.err, 3)} ). Increase $\\alpha$ to 1.` : `Con $\\alpha = ${num(alpha, 2)}$ el operador límite tiene una deriva $2(1 - \\alpha)\\langle\\nabla\\log q, \\nabla f\\rangle$: la autofunción casi no varía en la zona densa y concentra su variación en la escasa (error máximo ${num(res.err, 3)}). Sube $\\alpha$ hasta 1.`);

  return (
    <Widget
      onReset={() => {
        setAlpha(0);
        setBeta(3);
      }}
      hint={en ? "Increase α from 0 to 1 with biased density; then set β = 0." : "Sube α de 0 a 1 con la densidad sesgada; después pon β = 0."}
      controls={
        <>
          <Slider label={en ? "Normalization $\\alpha$" : "Normalización $\\alpha$"} value={alpha} min={0} max={1} step={0.05} onChange={setAlpha} format={(v) => num(v, 2)} color="var(--viz-2)" />
          <Slider label={en ? "Density bias $\\beta$" : "Sesgo de la densidad $\\beta$"} value={beta} min={0} max={4.5} step={0.1} onChange={setBeta} format={(v) => num(v, 1)} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={String.raw`\mathcal{L}_\alpha f = \Delta f + ${num(2 * (1 - alpha), 2)}\,\langle \nabla \log q, \nabla f \rangle`} />
          <Readout label={en ? "Maximum error versus $\\cos(\\pi s)$" : "Error máximo frente a $\\cos(\\pi s)$"} value={num(res.err, 3)} color="var(--viz-2)" emphasis />
          <Readout label="$|\rho(\psi_1, \cos \pi s)|$" value={num(res.rho, 4)} />
          <Readout label={en ? "Density at $s = 0$ versus $s = 1$" : "Densidad en $s = 0$ frente a $s = 1$"} value={`${num(Math.exp(beta), 1)} : 1`} />
          <Readout label="$\lambda_1$" value={num(res.lam, 4)} />
          <Callout tone={alpha > 0.95 || beta < 0.05 ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${W1}fr) minmax(0, ${W2}fr)`, gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Sample on the arc, colored by $\\psi_1$" : "Muestra sobre el arco, coloreada por $\\psi_1$"} />
          </div>
          <svg viewBox={`0 0 ${W1} ${H}`} width={W1} height={H} role="img" aria-label={en ? "Points on an arc with variable density" : "Puntos sobre un arco con densidad variable"} style={{ display: 'block', maxWidth: '100%' }}>
            {data.X.map((p, i) => (
              <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={3.2} fill={diverging(res.fitPsi[i], 1)} stroke="var(--ink-3)" strokeWidth={0.5} />
            ))}
            <text x={sx(data.X[0][0])} y={sy(data.X[0][1]) + 18} textAnchor="start" style={TXT}>
              s = 0
            </text>
            <text x={sx(data.X[N - 1][0])} y={sy(data.X[N - 1][1]) + 18} textAnchor="end" style={TXT}>
              s = 1
            </text>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "$a\\,\\psi_1(s)$ versus Laplace–Beltrami eigenfunction $\\cos(\\pi s)$" : "$a\\,\\psi_1(s)$ frente a la autofunción de Laplace-Beltrami $\\cos(\\pi s)$"} />
          </div>
          <svg viewBox={`0 0 ${W2} ${H}`} width={W2} height={H} role="img" aria-label={en ? "First diffusion coordinate versus arc position" : "Primera coordenada de difusión frente a la abscisa de arco"} style={{ display: 'block', maxWidth: '100%' }}>
            {linearTicks(-1, 1, 4).map((tk) => (
              <g key={tk.v}>
                <line x1={mg.l} x2={W2 - mg.r} y1={cy(tk.v)} y2={cy(tk.v)} stroke="var(--viz-grid)" />
                <text x={mg.l - 5} y={cy(tk.v) + 3.8} textAnchor="end" style={TXT}>
                  {tk.label}
                </text>
              </g>
            ))}
            {[0, 0.25, 0.5, 0.75, 1].map((v) => (
              <text key={v} x={cx(v)} y={H - mg.b + 14} textAnchor="middle" style={TXT}>
                {v}
              </text>
            ))}
            <text x={(mg.l + W2 - mg.r) / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
              abscisa de arco s
            </text>
            <path d={refPath} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="6 4" />
            <path d={psiPath} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} />
            {data.s.map((s, i) => (i % 3 === 0 ? <circle key={i} cx={cx(s)} cy={cy(res.fitPsi[i])} r={2} fill="var(--viz-2)" /> : null))}
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? 'computed $a\\,\\psi_1$ (one point in three)' : '$a\\,\\psi_1$ calculada (un punto de cada tres)'), color: 'var(--viz-2)', kind: 'line' },
          { label: (en ? '$\\cos(\\pi s)$, limit with $\\alpha = 1$' : '$\\cos(\\pi s)$, límite con $\\alpha = 1$'), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
