import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, pct, panelTitle, scaleOf, linearTicks, ellipsePath, SvgText, TXT, rng } from './lib';
import { meanCov, mahalaSq, fitMcd, chi2q2, type Pt } from './core';

/*
  Interactivo 3 de m12-l19: enmascaramiento.
  Pregunta: ¿por qué la distancia de Mahalanobis clásica no ve un grupo de atípicos y la de MCD sí, y hasta cuándo?
  Modelo explícito: 100 puntos normales N(0, [[1, 0.6], [0.6, 1]]) (rng(5)) y un grupo de m atípicos N(c, 0.35² I) con
  c = δ(cos φ, sin φ) (rng(6)). Clásica: media y covarianza de los n = 100 + m puntos. MCD: FastMCD (core.ts) con
  soporte ⌈(h/n) n⌉, corrección de consistencia y un paso de reponderación (puntos con d² ≤ χ²_{2, 0.975}). Umbral: χ²_{2, 0.975} = 7.378 en ambos.
*/

const N0 = 100;
const MMAX = 70;
const CUT = chi2q2(0.975);

const NORMAL: Pt[] = (() => {
  const r = rng(5);
  return Array.from({ length: N0 }, () => {
    const a = r.normal();
    const b = r.normal();
    return [a, 0.6 * a + 0.8 * b] as Pt;
  });
})();
const UNIT: Pt[] = (() => {
  const r = rng(6);
  return Array.from({ length: MMAX }, () => [r.normal(), r.normal()] as Pt);
})();

const INIT = { m: 25, dist: 6, phi: -45, h: 0.75 };

export default function MaskingSwamping() {
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [m, setM] = useState(INIT.m);
  const [dist, setDist] = useState(INIT.dist);
  const [phi, setPhi] = useState(INIT.phi);
  const [h, setH] = useState(INIT.h);

  const res = useMemo(() => {
    const ph = (phi * Math.PI) / 180;
    const c: Pt = [dist * Math.cos(ph), dist * Math.sin(ph)];
    const out: Pt[] = UNIT.slice(0, m).map((u) => [c[0] + 0.35 * u[0], c[1] + 0.35 * u[1]]);
    const X = NORMAL.concat(out);
    const cl = meanCov(X);
    const mcd = fitMcd(X, h, rng(21));
    const dc = X.map((p) => mahalaSq(p, cl.mu, cl.S));
    const dr = X.map((p) => mahalaSq(p, mcd.mu, mcd.S));
    const count = (d: number[], from: number, to: number) => d.slice(from, to).filter((v) => v > CUT).length;
    return {
      X,
      cl,
      mcd,
      dc,
      dr,
      clOut: count(dc, N0, N0 + m),
      clNorm: count(dc, 0, N0),
      rbOut: count(dr, N0, N0 + m),
      rbNorm: count(dr, 0, N0),
      frac: m / (N0 + m),
    };
  }, [m, dist, phi, h]);

  const W = Math.max(260, w);
  const gap = 12;
  const W1 = narrow ? W : Math.floor((W - gap) * 0.56);
  const W2 = narrow ? W : W - gap - W1;
  const H1 = narrow ? 280 : Math.round(W1 * 0.86);
  const H2 = narrow ? 240 : H1;
  const R = 9;
  const sx = scaleOf(-R, R, 8, W1 - 8);
  const sy = scaleOf(-R, R, H1 - 8, 8);
  const dmax = Math.max(6, Math.ceil(Math.sqrt(Math.max(...res.dc, ...res.dr))));
  const m2 = { l: 34, r: 10, t: 10, b: 32 };
  const ax = scaleOf(0, dmax, m2.l, W2 - m2.r);
  const ay = scaleOf(0, dmax, H2 - m2.b, m2.t);
  const cut = Math.sqrt(CUT);

  const masked = m > 0 && res.clOut < 0.5 * m && res.rbOut >= 0.8 * m;
  const brokenAll = m > 0 && res.rbOut < 0.5 * m;
  const msg = m === 0
    ? 'Sin atípicos, las dos elipses casi coinciden y marcan unos pocos normales: con un umbral del 97.5 % se esperan unos 2 o 3 de cada 100.'
    : brokenAll
      ? `El MCD también falla: con $h/n = ${num(h, 2)}$ solo garantiza resistir una contaminación menor que $1 - h/n = ${pct(1 - h, 0)}$ y aquí es del ${pct(res.frac, 0)}. El subconjunto de menor determinante se ha ido con los atípicos, y la elipse deja fuera ${res.rbNorm} normales: anegamiento.`
      : masked
        ? `Enmascaramiento: los atípicos arrastran la media y ensanchan la covarianza clásica hasta que la elipse los incluye (${res.clOut}/${m} detectados). El MCD los deja fuera (${res.rbOut}/${m}).`
        : `La elipse clásica detecta ${res.clOut}/${m} y la robusta ${res.rbOut}/${m}.`;

  return (
    <Widget
      onReset={() => {
        setM(INIT.m);
        setDist(INIT.dist);
        setPhi(INIT.phi);
        setH(INIT.h);
      }}
      hint="Sube el número de atípicos; luego sube la contaminación por encima de $1 - h/n$."
      controls={
        <>
          <Slider label="Atípicos $m$" value={m} min={0} max={MMAX} step={1} onChange={setM} format={(v) => String(v)} color="var(--viz-8)" />
          <Slider label="Distancia del grupo al centro" value={dist} min={2} max={8} step={0.1} onChange={setDist} format={(v) => num(v, 1)} />
          <Slider label="Dirección del grupo (grados)" value={phi} min={-180} max={180} step={5} onChange={setPhi} format={(v) => `${v}°`} />
          <Slider label="Soporte del MCD $h/n$" value={h} min={0.5} max={0.95} step={0.05} onChange={setH} format={(v) => num(v, 2)} color="var(--viz-2)" />
        </>
      }
      readouts={
        <>
          <Readout label="Contaminación $m/n$" value={pct(res.frac, 0)} />
          <Readout label="Atípicos detectados: clásica" value={`${res.clOut} / ${m}`} color="var(--viz-1)" emphasis />
          <Readout label="Atípicos detectados: MCD" value={`${res.rbOut} / ${m}`} color="var(--viz-2)" emphasis />
          <Readout label="Normales marcados: clásica · MCD" value={`${res.clNorm} · ${res.rbNorm} de ${N0}`} />
          <Callout tone={masked ? 'warn' : brokenAll ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${W1}fr) minmax(0, ${W2}fr)`, gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text="Datos y elipses del 97.5 %" />
          </div>
          <svg viewBox={`0 0 ${W1} ${H1}`} width={W1} height={H1} role="img" aria-label="Puntos normales, grupo de atípicos y elipses de Mahalanobis clásica y robusta" style={{ display: 'block', maxWidth: '100%' }}>
            <rect x={0} y={0} width={W1} height={H1} fill="var(--viz-surface)" stroke="var(--viz-grid)" />
            <line x1={sx(0)} x2={sx(0)} y1={8} y2={H1 - 8} stroke="var(--viz-grid)" />
            <line x1={8} x2={W1 - 8} y1={sy(0)} y2={sy(0)} stroke="var(--viz-grid)" />
            <path d={ellipsePath(res.cl.mu, res.cl.S, CUT, sx, sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
            <path d={ellipsePath(res.mcd.mu, res.mcd.S, CUT, sx, sy)} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} strokeDasharray="7 4" />
            {res.X.map((p, i) => (
              <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={i < N0 ? 2.8 : 3.6} fill={i < N0 ? 'var(--ink-3)' : 'var(--viz-8)'} fillOpacity={i < N0 ? 0.8 : 1} stroke="var(--viz-surface)" strokeWidth={0.6} />
            ))}
            <circle cx={sx(res.cl.mu[0])} cy={sy(res.cl.mu[1])} r={4.2} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.2} />
            <circle cx={sx(res.mcd.mu[0])} cy={sy(res.mcd.mu[1])} r={4.2} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.2} />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text="Gráfico de diagnóstico: $\sqrt{d^2}$ robusta frente a clásica" />
          </div>
          <svg viewBox={`0 0 ${W2} ${H2}`} width={W2} height={H2} role="img" aria-label="Distancia robusta frente a distancia clásica de cada punto" style={{ display: 'block', maxWidth: '100%' }}>
            {linearTicks(0, dmax, 4).map((tk) => (
              <g key={tk.v}>
                <line x1={m2.l} x2={W2 - m2.r} y1={ay(tk.v)} y2={ay(tk.v)} stroke="var(--viz-grid)" />
                <line y1={m2.t} y2={H2 - m2.b} x1={ax(tk.v)} x2={ax(tk.v)} stroke="var(--viz-grid)" />
                <text x={m2.l - 5} y={ay(tk.v) + 3.8} textAnchor="end" style={TXT}>
                  {tk.label}
                </text>
                <text x={ax(tk.v)} y={H2 - m2.b + 14} textAnchor="middle" style={TXT}>
                  {tk.label}
                </text>
              </g>
            ))}
            {/* región de enmascaramiento: la clásica no lo marca y la robusta sí */}
            <rect x={m2.l} y={m2.t} width={Math.max(0, ax(cut) - m2.l)} height={Math.max(0, ay(cut) - m2.t)} fill="var(--viz-8)" fillOpacity={0.1} />
            <SvgText x={m2.l + 5} y={m2.t + 12} size={10} color="var(--viz-8)">
              enmascarados
            </SvgText>            <line x1={ax(cut)} x2={ax(cut)} y1={m2.t} y2={H2 - m2.b} stroke="var(--viz-1)" strokeWidth={1.4} strokeDasharray="5 3" />
            <line x1={m2.l} x2={W2 - m2.r} y1={ay(cut)} y2={ay(cut)} stroke="var(--viz-2)" strokeWidth={1.4} strokeDasharray="5 3" />
            {res.X.map((p, i) => (
              <circle key={i} cx={ax(Math.sqrt(res.dc[i]))} cy={ay(Math.sqrt(res.dr[i]))} r={i < N0 ? 2.6 : 3.4} fill={i < N0 ? 'var(--ink-3)' : 'var(--viz-8)'} fillOpacity={i < N0 ? 0.8 : 1} />
            ))}
            <SvgText x={(m2.l + W2 - m2.r) / 2} y={H2 - 3} anchor="middle" color="var(--viz-1)">
              distancia clásica
            </SvgText>
            <SvgText x={W2 - m2.r - 4} y={m2.t + 10} anchor="end" color="var(--viz-2)">
              distancia robusta
            </SvgText>
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: 'normales', color: 'var(--ink-3)', kind: 'dot' },
          { label: 'atípicos', color: 'var(--viz-8)', kind: 'dot' },
          { label: 'media y elipse clásicas', color: 'var(--viz-1)', kind: 'line' },
          { label: 'media y elipse MCD', color: 'var(--viz-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
