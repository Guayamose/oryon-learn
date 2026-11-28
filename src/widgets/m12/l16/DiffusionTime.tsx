import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend, useThemeTokens } from '@/widgets/kit';
import { useNarrow, useWidth, num, pct, panelTitle, scaleOf, fitScales, GROUP_COLORS, SvgText, TXT } from './lib';
import { diffusionFit } from './core';
import { multiscale } from './data';

/*
  Interactivo 5 de m12-l16: el tiempo de difusión como lupa.
  Pregunta: ¿qué estructura distingue la distancia de difusión a cada escala de tiempo t?
  Modelo explícito: 90 puntos, 3 grupos (triángulo de lado 5) de 3 subgrupos (triángulo de lado 2.2) con 10 puntos
  gaussianos de desviación 0.3 (rng(7)); núcleo gaussiano con ε = 1 y α = 1. Se diagonaliza P una vez y todo sale de
  la descomposición espectral: p_t(x₀, z) = Σ_l λ_l^t ψ_l(x₀) π_z ψ_l(z), D_t(x, y)² = Σ_{l≥1} λ_l^{2t} (ψ_l(x) − ψ_l(y))²,
  las distancias medias entre pares del mismo subgrupo, de subgrupos distintos del mismo grupo y de grupos distintos, y la
  dimensión de difusión q(t) = #{l ≥ 1 : λ_l^t > δ λ_1^t} con δ = 0.1.
*/

const DATA = multiscale();
const n = DATA.X.length;
const MODEL = diffusionFit(DATA.X, 1, 1, n);
const LAM = MODEL.lam.map((v) => Math.max(0, v));
const TS = [1, 2, 3, 5, 10, 20, 30, 50, 100, 200, 300, 500, 1000, 2000, 3000, 5000, 10000, 20000, 50000, 100000];
const DELTA = 0.1;
const NB = 12;

function atTime(t: number) {
  const lt = LAM.map((v) => Math.pow(v, t));
  // coordenadas completas de difusión (l = 1..n−1)
  const Y = MODEL.psi.map((row) => row.slice(1).map((v, c) => lt[c + 1] * v));
  const D = new Float64Array(n * n);
  let dmax = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      let s = 0;
      for (let c = 0; c < n - 1; c++) s += (Y[i][c] - Y[j][c]) ** 2;
      const d = Math.sqrt(s);
      D[i * n + j] = d;
      D[j * n + i] = d;
      if (d > dmax) dmax = d;
    }
  // distancias medias por tipo de par: mismo subgrupo, subgrupos distintos del mismo grupo, grupos distintos
  const sum = [0, 0, 0];
  const cnt = [0, 0, 0];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const k = DATA.sub[i] === DATA.sub[j] ? 0 : DATA.group[i] === DATA.group[j] ? 1 : 2;
      sum[k] += D[i * n + j];
      cnt[k]++;
    }
  const m = sum.map((v, k) => v / cnt[k]);
  const q = lt.slice(1).filter((v) => v > DELTA * lt[1]).length;
  return { lt, D, dmax, rSame: m[0] / m[2], rSub: m[1] / m[2], q };
}

// curvas de los cocientes para todos los tiempos del deslizador
const CURVES = TS.map((t) => {
  const r = atTime(t);
  return { rSame: r.rSame, rSub: r.rSub };
});

function heat(t: number, src: number): Float64Array {
  const p = new Float64Array(n);
  const lt = LAM.map((v) => Math.pow(v, t));
  for (let z = 0; z < n; z++) {
    let s = 0;
    for (let l = 0; l < n; l++) s += lt[l] * MODEL.psi[src][l] * MODEL.psi[z][l];
    p[z] = Math.max(0, s * MODEL.pi[z]);
  }
  return p;
}

const tint = (g: number, s: number) => `color-mix(in oklab, ${GROUP_COLORS[g]} ${[100, 72, 48][s % 3]}%, var(--ink))`;
const T0 = 3;

export default function DiffusionTime({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [ti, setTi] = useState(T0);
  const [src, setSrc] = useState(0);
  const t = TS[ti];
  const st = useMemo(() => atTime(t), [t]);
  const p = useMemo(() => heat(t, src), [t, src]);
  const pmax = Math.max(...Array.from(p));
  const ownSub = DATA.sub[src];
  const ownGrp = DATA.group[src];
  let mSub = 0;
  let mGrp = 0;
  p.forEach((v, i) => {
    if (DATA.sub[i] === ownSub) mSub += v;
    if (DATA.group[i] === ownGrp) mGrp += v;
  });

  const W = Math.max(260, w);
  const gap = 12;
  const Wc = narrow ? W : Math.floor((W - gap) / 2);
  const H = narrow ? 210 : 230;
  const { sx, sy } = useMemo(() => fitScales(DATA.X, Wc, H, 14), [Wc, H]);
  const cm = { l: 34, r: 10, t: 10, b: 28 };
  const lx = (v: number) => Math.log10(v);
  const ccx = scaleOf(0, 5, cm.l, Wc - cm.r);
  const ccy = scaleOf(0, 1.05, H - cm.b, cm.t);
  const pathOf = (key: 'rSame' | 'rSub') => CURVES.map((c, i) => `${i ? 'L' : 'M'}${ccx(lx(TS[i]))},${ccy(c[key])}`).join('');

  // matriz de distancias en un lienzo
  const tok = useThemeTokens();
  const cv = useRef<HTMLCanvasElement | null>(null);
  const side = Math.min(Wc, H);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    // fondo de la superficie y azul con opacidad creciente con la cercanía: se lee igual en claro y en oscuro
    const cell = side / n;
    ctx.globalAlpha = 1;
    ctx.fillStyle = tok.surface || '#ffffff';
    ctx.fillRect(0, 0, side, side);
    ctx.fillStyle = tok.viz[0] || '#1478d5';
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const u = 1 - st.D[i * n + j] / (st.dmax || 1);
        ctx.globalAlpha = Math.max(0, Math.min(1, u * u));
        ctx.fillRect(j * cell, i * cell, cell + 0.5, cell + 0.5);
      }
    ctx.globalAlpha = 1;
  }, [st, side, tok]);

  const mg = { l: 34, r: 8, t: 10, b: 28 };
  const bx = scaleOf(0, NB, mg.l, Wc - mg.r);
  const by = scaleOf(0, 1, H - mg.b, mg.t);
  const bw = Math.max(4, (Wc - mg.l - mg.r) / NB - 4);

  const pick = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * Wc;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    let best = 0;
    let bd = Infinity;
    DATA.X.forEach((q, i) => {
      const d = (sx(q[0]) - x) ** 2 + (sy(q[1]) - y) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    setSrc(best);
  };

  const msg =
    st.q >= 8
      ? `Con $t = ${t}$ siguen vivas ${st.q} coordenadas: la distancia de difusión separa los nueve subgrupos y el calor apenas ha salido del subgrupo de partida (${pct(mSub, 0)} sigue en él).`
      : st.q >= 3
        ? `Con $t = ${t}$ quedan ${st.q} coordenadas: las de los subgrupos se están apagando y la curva violeta cae. Es la transición entre las dos escalas.`
        : st.q === 2
        ? `Con $t = ${t}$ solo quedan ${st.q} coordenadas por encima de $\\delta\\lambda_1^t$: los subgrupos de cada grupo se han fundido (el calor se reparte por el grupo, ${pct(mGrp, 0)} en él) y la distancia ya solo ve tres grupos.`
        : `Con $t = ${t}$ queda ${st.q === 1 ? 'una coordenada' : 'ninguna coordenada'}: el paseo casi ha olvidado de dónde salió y todas las distancias de difusión tienden a cero.`;

  const msgEn = st.q >= 8 ? 'At t = ' + t + ', ' + st.q + ' coordinates remain: diffusion distance separates nine subgroups and heat barely leaves the starting subgroup (' + pct(mSub, 0) + ' remains).' : st.q >= 3 ? 'At t = ' + t + ', ' + st.q + ' coordinates remain: subgroup coordinates fade and the purple curve falls, transitioning between scales.' : st.q === 2 ? 'At t = ' + t + ', only ' + st.q + ' coordinates remain above δλ₁ᵗ: subgroups within each group have merged (heat spreads through the group, ' + pct(mGrp, 0) + ' within it) and distance sees only three groups.' : 'At t = ' + t + ', ' + (st.q === 1 ? 'one coordinate remains' : 'no coordinates remain') + ': the walk has almost forgotten its start and all diffusion distances tend to zero.';

  const matrix = (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={en ? "$D_t(x_i, x_j)$ matrix, ordered by group and subgroup (intense: close)" : "Matriz $D_t(x_i, x_j)$, ordenada por grupo y subgrupo (intenso: cerca)"} />
      </div>
      <div style={{ width: side, height: side, maxWidth: '100%', margin: narrow ? '0 auto' : undefined }}>
        <canvas ref={cv} width={Math.round(side)} height={Math.round(side)} style={{ width: '100%', height: '100%', display: 'block', border: '1px solid var(--viz-grid)' }} aria-label={en ? "Diffusion-distance matrix" : "Matriz de distancias de difusión"} role="img" />
      </div>
    </div>
  );

  return (
    <Widget
      onReset={() => {
        setTi(T0);
        setSrc(0);
      }}
      hint={en ? "Move t from 1 to 10⁵ and click a data point to release heat there." : "Mueve t de 1 a 10⁵ y pulsa un punto de los datos para soltar ahí el calor."}
      controls={<Slider label={en ? "Diffusion time $t$" : "Tiempo de difusión $t$"} value={ti} min={0} max={TS.length - 1} step={1} onChange={setTi} format={(v) => String(TS[v])} color="var(--viz-5)" />}
      readouts={
        <>
          <Readout label={en ? "Diffusion dimension $q(t)$, $\\delta = 0.1$" : "Dimensión de difusión $q(t)$, $\\delta = 0.1$"} value={String(st.q)} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Mean $D_t$ between subgroups within a group / between groups" : "$D_t$ medio entre subgrupos de un grupo / entre grupos"} value={num(st.rSub, 3)} color="var(--viz-7)" />
          <Readout label={en ? "Mean $D_t$ within a subgroup / between groups" : "$D_t$ medio dentro de un subgrupo / entre grupos"} value={num(st.rSame, 3)} />
          <Readout label={en ? "Heat in starting subgroup" : "Calor en el subgrupo de partida"} value={pct(mSub, 1)} />
          <Readout label={en ? "Heat in starting group" : "Calor en el grupo de partida"} value={pct(mGrp, 1)} />
          <Callout tone="info">
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Heat $p_t(x_0, \\cdot)$ after $t = ${t}$ steps (size and opacity)` : `Calor $p_t(x_0, \\cdot)$ tras $t = ${t}$ pasos (tamaño y opacidad)`} />
          </div>
          <svg viewBox={`0 0 ${Wc} ${H}`} width={Wc} height={H} role="img" aria-label={en ? "Random-walk distribution" : "Distribución del paseo aleatorio"} style={{ display: 'block', maxWidth: '100%', cursor: 'crosshair' }} onClick={pick}>
            {DATA.X.map((q, i) => {
              const a = pmax > 0 ? p[i] / pmax : 0;
              return <circle key={i} cx={sx(q[0])} cy={sy(q[1])} r={Math.round((2.2 + 5 * Math.sqrt(a)) * 100) / 100} fill={tint(DATA.group[i], DATA.sub[i])} fillOpacity={Math.round((0.15 + 0.85 * a) * 100) / 100} />;
            })}
            <circle cx={sx(DATA.X[src][0])} cy={sy(DATA.X[src][1])} r={9} fill="none" stroke="var(--viz-5)" strokeWidth={2.2} />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Mean diffusion distance relative to the between-group mean" : "Distancia de difusión media, relativa a la media entre grupos"} />
          </div>
          <svg viewBox={`0 0 ${Wc} ${H}`} width={Wc} height={H} role="img" aria-label={en ? "Diffusion-distance ratios versus time" : "Cocientes de distancias de difusión frente al tiempo"} style={{ display: 'block', maxWidth: '100%' }}>
            {[0, 0.25, 0.5, 0.75, 1].map((v) => (
              <g key={v}>
                <line x1={cm.l} x2={Wc - cm.r} y1={ccy(v)} y2={ccy(v)} stroke="var(--viz-grid)" />
                <text x={cm.l - 5} y={ccy(v) + 3.8} textAnchor="end" style={TXT}>
                  {v}
                </text>
              </g>
            ))}
            {[0, 1, 2, 3, 4, 5].map((e) => (
              <text key={e} x={ccx(e)} y={H - cm.b + 14} textAnchor="middle" style={TXT}>
                {e === 0 ? '1' : `10${'⁰¹²³⁴⁵'[e]}`}
              </text>
            ))}
            <text x={(cm.l + Wc - cm.r) / 2} y={H - 2} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
              tiempo t (escala logarítmica)
            </text>
            <line x1={ccx(lx(t))} x2={ccx(lx(t))} y1={cm.t} y2={H - cm.b} stroke="var(--viz-5)" strokeDasharray="4 3" />
            <path d={pathOf('rSub')} fill="none" stroke="var(--viz-7)" strokeWidth={2.4} />
            <path d={pathOf('rSame')} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="6 4" />
            <circle cx={ccx(lx(t))} cy={ccy(st.rSub)} r={4.5} fill="var(--viz-7)" />
            <circle cx={ccx(lx(t))} cy={ccy(st.rSame)} r={3.5} fill="var(--ink-2)" />
          </svg>
        </div>
        {matrix}
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Weights $\\lambda_l^t$ of coordinates $l = 1, \\dots, ${NB}$` : `Pesos $\\lambda_l^t$ de las coordenadas $l = 1, \\dots, ${NB}$`} />
          </div>
          <svg viewBox={`0 0 ${Wc} ${H}`} width={Wc} height={H} role="img" aria-label={en ? "Eigenvalues raised to t" : "Autovalores elevados a t"} style={{ display: 'block', maxWidth: '100%' }}>
            {[0, 0.25, 0.5, 0.75, 1].map((v) => (
              <g key={v}>
                <line x1={mg.l} x2={Wc - mg.r} y1={by(v)} y2={by(v)} stroke="var(--viz-grid)" />
                <text x={mg.l - 5} y={by(v) + 3.8} textAnchor="end" style={TXT}>
                  {v}
                </text>
              </g>
            ))}
            {st.lt.slice(1, NB + 1).map((v, l) => (
              <g key={l}>
                <rect x={bx(l) + 2} y={by(v)} width={bw} height={Math.max(0, by(0) - by(v))} fill={v > DELTA * st.lt[1] ? 'var(--viz-5)' : 'var(--ink-3)'} opacity={0.85} />
                <text x={bx(l) + 2 + bw / 2} y={H - mg.b + 13} textAnchor="middle" style={TXT}>
                  {l + 1}
                </text>
              </g>
            ))}
            <line x1={mg.l} x2={Wc - mg.r} y1={by(DELTA * st.lt[1])} y2={by(DELTA * st.lt[1])} stroke="var(--ink-2)" strokeDasharray="5 4" />
            <SvgText x={Wc - mg.r - 2} y={by(DELTA * st.lt[1]) - 5} anchor="end">
              δ·λ₁ᵗ
            </SvgText>
            <text x={(mg.l + Wc - mg.r) / 2} y={H - 2} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
              coordenada l
            </text>
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? 'group 1' : 'grupo 1'), color: GROUP_COLORS[0], kind: 'dot' },
          { label: (en ? 'group 2' : 'grupo 2'), color: GROUP_COLORS[1], kind: 'dot' },
          { label: (en ? 'group 3' : 'grupo 3'), color: GROUP_COLORS[2], kind: 'dot' },
          { label: (en ? 'subgroups: shades of group color' : 'subgrupos: tonos del color del grupo'), color: 'var(--ink-3)', kind: 'dot' },
          { label: (en ? 'heat source' : 'origen del calor'), color: 'var(--viz-5)', kind: 'dot' },
          { label: (en ? 'different subgroups of same group' : 'subgrupos distintos del mismo grupo'), color: 'var(--viz-7)', kind: 'line' },
          { label: (en ? 'same subgroup' : 'mismo subgrupo'), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
