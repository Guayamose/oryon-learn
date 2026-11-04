import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, makeRng, num, pct, r2, SvgText, scaleOf, panelTitle } from './lib';
import { makeHosts, gowerHosts, kMedoids, adjustedRand, classicalMds2, FAMILY_NAMES, ROLE_NAMES, type GowerWeights as Weights } from './core';

/*
  Interactivo 2 de m12-l01: pesos y tipos en una disimilitud de Gower.
  Pregunta: ¿qué variables mandan en la disimilitud entre hosts y qué pasa con la partición en k-medoides?
  Modelo explícito (60 hosts, tres papeles de 20: web, puesto, base de datos; ver makeHosts en core.ts): dos variables
  numéricas (CPU y tráfico, escaladas por su rango), el sistema operativo (3 niveles), una «sede» de L niveles independiente del
  papel y diez puertos abiertos (binarias raras, 0.55 en los tres que caracterizan al papel y 0.03 en el resto).
  El lector da un peso por variable de cada familia y elige si las binarias son simétricas o asimétricas (0-0 no cuenta).
  Se recalcula la matriz de Gower, la partición en 3 medoides, su acuerdo con los papeles reales (índice de Rand ajustado) y
  el reparto exacto de la varianza de la disimilitud entre familias: Var(d) = sum_f Cov(c_f, d), con c_f la parte de d que
  aporta la familia f. La proyección es MDS clásico de la matriz de disimilitudes.
*/

const HOSTS = makeHosts(makeRng(12));
const N = HOSTS.n;
const CLUSTER_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];
const W_INIT: Weights = [1, 1, 1, 1];

function Marker({ role, x, y, r, fill, stroke, sw }: { role: number; x: number; y: number; r: number; fill: string; stroke: string; sw: number }) {
  if (role === 0) return <circle cx={r2(x)} cy={r2(y)} r={r} fill={fill} stroke={stroke} strokeWidth={sw} />;
  if (role === 1) return <rect x={r2(x - r)} y={r2(y - r)} width={r2(2 * r)} height={r2(2 * r)} fill={fill} stroke={stroke} strokeWidth={sw} />;
  const t = r * 1.25;
  return <polygon points={`${r2(x)},${r2(y - t)} ${r2(x + t)},${r2(y + t * 0.8)} ${r2(x - t)},${r2(y + t * 0.8)}`} fill={fill} stroke={stroke} strokeWidth={sw} />;
}

export default function GowerWeights() {
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const [wt, setWt] = useState<Weights>(W_INIT);
  const [L, setL] = useState(12);
  const [asym, setAsym] = useState(false);

  const setW = (i: number, v: number) => setWt((p) => p.map((x, j) => (j === i ? v : x)) as Weights);

  const res = useMemo(() => {
    const g = gowerHosts(HOSTS, L, wt, asym);
    const km = kMedoids(g.D, N, 3);
    // MDS de sqrt(d): sin binarias asimétricas, sqrt(2 d) es una distancia euclídea (propiedad 3 del texto)
    const xy = classicalMds2(g.D.map(Math.sqrt), N);
    return { g, km, xy, ari: adjustedRand(HOSTS.role, km.labels) };
  }, [wt, L, asym]);

  const W = Math.max(240, w);
  const H = narrow ? 260 : 320;
  const mg = { l: 12, r: 12, t: 10, b: 10 };
  let xlo = Infinity;
  let xhi = -Infinity;
  let ylo = Infinity;
  let yhi = -Infinity;
  for (let i = 0; i < N; i++) {
    xlo = Math.min(xlo, res.xy[2 * i]);
    xhi = Math.max(xhi, res.xy[2 * i]);
    ylo = Math.min(ylo, res.xy[2 * i + 1]);
    yhi = Math.max(yhi, res.xy[2 * i + 1]);
  }
  const span = Math.max(xhi - xlo, yhi - ylo, 1e-9) * 1.08;
  const cx = (xlo + xhi) / 2;
  const cy = (ylo + yhi) / 2;
  const sx = scaleOf(cx - span / 2, cx + span / 2, mg.l, W - mg.r);
  const sy = scaleOf(cy - span / 2, cy + span / 2, H - mg.b, mg.t);

  // barras de reparto de la varianza
  const HB = 4 * 26 + 28;
  const mgb = { l: 118, r: 52, t: 6, b: 22 };
  const sxb = scaleOf(0, 1, mgb.l, W - mgb.r);
  const top = res.g.share.indexOf(Math.max(...res.g.share));

  const reset = () => {
    setWt(W_INIT);
    setL(12);
    setAsym(false);
  };

  return (
    <Widget
      onReset={reset}
      hint="Con todos los pesos a 1 y los puertos simétricos manda una familia. Pasa los puertos a asimétricos, baja el peso de lo que no informa y observa el ARI."
      controls={
        <>
          <Segmented
            label="Puertos (binarias raras)"
            value={asym ? 'asym' : 'sym'}
            onChange={(v) => setAsym(v === 'asym')}
            options={[
              { value: 'sym', label: 'Simétricas' },
              { value: 'asym', label: 'Asimétricas' },
            ]}
          />
          <Slider label="Peso de cada numérica" value={wt[0]} min={0} max={3} step={0.25} onChange={(v) => setW(0, v)} color="var(--viz-4)" format={(v) => num(v, 2)} />
          <Slider label="Peso del sistema operativo" value={wt[1]} min={0} max={3} step={0.25} onChange={(v) => setW(1, v)} color="var(--viz-6)" format={(v) => num(v, 2)} />
          <Slider label="Peso de la sede" value={wt[2]} min={0} max={3} step={0.25} onChange={(v) => setW(2, v)} color="var(--viz-8)" format={(v) => num(v, 2)} />
          <Slider label="Peso de cada puerto" value={wt[3]} min={0} max={3} step={0.25} onChange={(v) => setW(3, v)} color="var(--viz-7)" format={(v) => num(v, 2)} />
          <Slider label="Niveles de la sede $L$" value={L} min={2} max={30} step={1} onChange={setL} />
        </>
      }
      readouts={
        <>
          <Readout label="Acuerdo con los papeles reales (ARI)" value={num(res.ari, 2)} emphasis color="var(--viz-5)" />
          <Readout label="Familia dominante" value={`${FAMILY_NAMES[top]}: ${pct(res.g.share[top], 0)}`} />
          <Readout label="Hosts por grupo" value={[0, 1, 2].map((c) => res.km.labels.filter((l) => l === c).length).join(', ')} />
          <Callout tone={res.ari > 0.75 ? 'good' : res.ari < 0.55 ? 'warn' : 'info'}>
            <RichText
              text={
                res.ari > 0.75
                  ? 'La partición recupera casi todos los papeles: cada familia pesa en la disimilitud en proporción a lo que informa.'
                  : res.ari < 0.55
                    ? `La disimilitud la manda «${FAMILY_NAMES[top]}» (${pct(res.g.share[top], 0)} de la varianza) y la partición se aleja de los papeles reales.`
                    : 'Mejora a medias: mira qué familia sigue aportando más varianza de la que informa.'
              }
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text="Proyección MDS de la matriz de Gower: color = grupo hallado por k-medoides ($k = 3$), forma = papel real" />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Proyección de los hosts coloreada por el grupo de k-medoides" style={{ display: 'block', maxWidth: '100%' }}>
          <rect x={0.5} y={0.5} width={W - 1} height={H - 1} fill="none" stroke="var(--viz-grid)" />
          {Array.from({ length: N }, (_, i) => (
            <Marker key={i} role={HOSTS.role[i]} x={sx(res.xy[2 * i])} y={sy(res.xy[2 * i + 1])} r={4.4} fill={CLUSTER_COLORS[res.km.labels[i]]} stroke="var(--viz-surface)" sw={1} />
          ))}
          {res.km.medoids.map((mi, c) => (
            <circle key={c} cx={sx(res.xy[2 * mi])} cy={sy(res.xy[2 * mi + 1])} r={10} fill="none" stroke={CLUSTER_COLORS[c]} strokeWidth={2.2} />
          ))}
        </svg>
      </div>
      <Legend
        items={[
          { label: 'grupo 1', color: CLUSTER_COLORS[0], kind: 'dot' },
          { label: 'grupo 2', color: CLUSTER_COLORS[1], kind: 'dot' },
          { label: 'grupo 3', color: CLUSTER_COLORS[2], kind: 'dot' },
          { label: 'círculo grande: medoide', color: 'var(--ink-2)', kind: 'line' },
        ]}
      />
      <div style={{ font: 'inherit', fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0.15rem 0 0 0.25rem' }}>
        Forma del marcador: círculo = {ROLE_NAMES[0]}, cuadrado = {ROLE_NAMES[1]}, triángulo = {ROLE_NAMES[2]}.
      </div>
      <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
        <RichText text="Parte de la varianza de $d_{ij}$ que aporta cada familia de variables (suma 1)" />
      </div>
      <svg viewBox={`0 0 ${W} ${HB}`} width={W} height={HB} role="img" aria-label="Reparto de la varianza de la disimilitud por familia" style={{ display: 'block', maxWidth: '100%' }}>
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line x1={sxb(v)} x2={sxb(v)} y1={mgb.t} y2={HB - mgb.b} stroke="var(--viz-grid)" />
            <text x={sxb(v)} y={HB - 6} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)' }}>
              {Math.round(v * 100)} %
            </text>
          </g>
        ))}
        {res.g.share.map((s, f) => {
          const y = mgb.t + f * 26;
          const col = ['var(--viz-4)', 'var(--viz-6)', 'var(--viz-8)', 'var(--viz-7)'][f];
          const wbar = Math.max(0, sxb(Math.max(0, s)) - mgb.l);
          return (
            <g key={f}>
              <text x={mgb.l - 8} y={y + 15} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, fill: 'var(--ink-2)' }}>
                {FAMILY_NAMES[f]}
              </text>
              <rect x={mgb.l} y={y + 3} width={r2(wbar)} height={17} fill={col} opacity={0.85} />
              <SvgText x={Math.min(W - mgb.r + 4, mgb.l + wbar + 5)} y={y + 16} size={11}>
                {pct(s, 0)}
              </SvgText>
            </g>
          );
        })}
      </svg>
    </Widget>
  );
}
