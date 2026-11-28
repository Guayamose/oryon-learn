import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Polygon, Curve, PointMark, Segmented, Select, Slider, Readout, Legend, RichText, clamp, useNarrow, type Vec2 } from '@/widgets/kit';
import { panelTitle, fx, twoCols, r2 } from './lib';

/*
  Interactivo 3 de m04-l10: rejillas deformadas y log-determinantes.
  Pregunta: si empujamos z ~ N(0, I) por una cadena de capas invertibles x = f_L(...f_1(z)), ¿cómo cambia la densidad?
  Izquierda: el espacio base, con una rejilla de celdas iguales (cada una con su masa). Derecha: las mismas celdas
  deformadas por la cadena; cada una conserva su masa, así que su densidad es masa / área = p_Z(z) / |det J_f(z)|.
  El log|det J| de cada capa en el punto sonda se suma; el círculo diminuto de la sonda se convierte en una elipse
  cuya área es exactamente exp(Σ log|det|) veces la suya.
*/

type Kind = 'affine' | 'planar' | 'radial';
interface Layer {
  kind: Kind;
  p: [number, number, number];
  /** ángulo del centro (solo capas radiales) */
  ang: number;
}

const KIND_LABEL: Record<Kind, string> = { affine: 'afín (giro y escala)', planar: 'planar (junto a una recta)', radial: 'radial (en torno a un centro)' };
const SLIDERS: Record<Kind, { label: string; min: number; max: number; step: number; fmt: (v: number) => string }[]> = {
  affine: [
    { label: 'Giro (grados)', min: -90, max: 90, step: 1, fmt: (v) => `${fx(v, 0)}°` },
    { label: 'Estiramiento del eje 1: $a$ en $e^{a}$', min: -1, max: 1, step: 0.05, fmt: (v) => fx(v, 2) },
    { label: 'Estiramiento del eje 2: $b$ en $e^{b}$', min: -1, max: 1, step: 0.05, fmt: (v) => fx(v, 2) },
  ],
  planar: [
    { label: 'Intensidad $s$ (con $s \\ge -0.6$ es invertible)', min: -0.6, max: 3, step: 0.05, fmt: (v) => fx(v, 2) },
    { label: 'Dirección $\\varphi$ de la recta (grados)', min: 0, max: 180, step: 1, fmt: (v) => `${fx(v, 0)}°` },
    { label: 'Posición $b$ de la recta', min: -2, max: 2, step: 0.05, fmt: (v) => fx(v, 2) },
  ],
  radial: [
    { label: 'Intensidad $\\beta$', min: -0.4, max: 3, step: 0.05, fmt: (v) => fx(v, 2) },
    { label: 'Radio de acción $\\alpha$', min: 0.5, max: 3, step: 0.05, fmt: (v) => fx(v, 2) },
    { label: 'Distancia del centro al origen', min: 0, max: 2.5, step: 0.05, fmt: (v) => fx(v, 2) },
  ],
};
const DEFAULT_P: Record<Kind, [number, number, number]> = { affine: [20, 0.2, -0.1], planar: [1.5, 40, 0.2], radial: [1.5, 1, 1.2] };

const START: Layer[] = [
  { kind: 'planar', p: [1.2, 30, 0.2], ang: 0 },
  { kind: 'radial', p: [-0.4, 0.8, 1.0], ang: 200 },
  { kind: 'affine', p: [25, 0.2, -0.3], ang: 0 },
  { kind: 'planar', p: [-0.55, 120, -0.3], ang: 0 },
  { kind: 'radial', p: [1.2, 1.0, 1.4], ang: 70 },
  { kind: 'affine', p: [-30, -0.15, 0.1], ang: 0 },
  { kind: 'planar', p: [1.5, 75, 0.0], ang: 0 },
  { kind: 'radial', p: [-0.3, 1.0, 0.8], ang: 300 },
];

const D2R = Math.PI / 180;
const K = 1.5; // norma de w en las capas planares

/** Aplica una capa a un punto: devuelve la imagen y log|det J| (analítico). */
function applyLayer(l: Layer, z: Vec2): { out: Vec2; ld: number } {
  const [p0, p1, p2] = l.p;
  if (l.kind === 'affine') {
    const c = Math.cos(p0 * D2R);
    const s = Math.sin(p0 * D2R);
    const u = Math.exp(p1) * z[0];
    const v = Math.exp(p2) * z[1];
    return { out: [c * u - s * v, s * u + c * v], ld: p1 + p2 };
  }
  if (l.kind === 'planar') {
    const wx = K * Math.cos(p1 * D2R);
    const wy = K * Math.sin(p1 * D2R);
    const t = Math.tanh(wx * z[0] + wy * z[1] + p2);
    const ux = p0 * Math.cos(p1 * D2R);
    const uy = p0 * Math.sin(p1 * D2R);
    const hp = 1 - t * t;
    return { out: [z[0] + ux * t, z[1] + uy * t], ld: Math.log(Math.abs(1 + (wx * ux + wy * uy) * hp)) };
  }
  const cx = p2 * Math.cos(l.ang * D2R);
  const cy = p2 * Math.sin(l.ang * D2R);
  const dx = z[0] - cx;
  const dy = z[1] - cy;
  const r = Math.hypot(dx, dy);
  const h = 1 / (p1 + r);
  const det = (1 + p0 * h) * (1 + (p0 * p1) / ((p1 + r) * (p1 + r)));
  return { out: [z[0] + p0 * h * dx, z[1] + p0 * h * dy], ld: Math.log(Math.abs(det)) };
}

function forward(layers: Layer[], z: Vec2): { out: Vec2; ld: number; trace: Vec2[]; lds: number[] } {
  let cur = z;
  let ld = 0;
  const trace: Vec2[] = [z];
  const lds: number[] = [];
  for (const l of layers) {
    const r = applyLayer(l, cur);
    cur = r.out;
    ld += r.ld;
    lds.push(r.ld);
    trace.push(cur);
  }
  return { out: cur, ld, trace, lds };
}

const area = (pts: Vec2[]) => {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
};

const M = 26; // celdas por lado
const EXT = 3; // la rejilla base cubre [−3, 3]²
const H = (2 * EXT) / M;
const WIN_Z = 3.5;
const WIN_X = 6;
const logPz = (z: Vec2) => -0.5 * (z[0] * z[0] + z[1] * z[1]) - Math.log(2 * Math.PI);
const LN_LO = -7;
const LN_SPAN = 7.2;

export default function JacobianGridWarp({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const kindLabel = (kind: Kind) => en ? ({ affine: "affine (rotation and scale)", planar: "planar (near a line)", radial: "radial (around a center)" } as Record<Kind, string>)[kind] : KIND_LABEL[kind];
  const sliderLabels: Record<Kind, string[]> = { affine: ["Rotation (degrees)", "Axis 1 stretch: $a$ in $e^{a}$", "Axis 2 stretch: $b$ in $e^{b}$"], planar: ["Strength $s$ (invertible for $s \\ge -0.6$)", "Line direction $\\varphi$ (degrees)", "Line position $b$"], radial: ["Strength $\\beta$", "Radius of action $\\alpha$", "Distance from center to origin"] };
  const [layers, setLayers] = useState<Layer[]>(START);
  const [count, setCount] = useState(3);
  const [sel, setSel] = useState(0);
  const [mode, setMode] = useState<'dens' | 'ldet'>('dens');
  const [probe, setProbe] = useState<Vec2>([-0.8, 0.9]);
  const narrow = useNarrow();

  const used = layers.slice(0, count);
  const selIdx = Math.min(sel, count - 1);

  const cells = useMemo(() => {
    const verts: Vec2[][] = [];
    for (let i = 0; i <= M; i++) {
      const row: Vec2[] = [];
      for (let j = 0; j <= M; j++) row.push(forward(used, [-EXT + i * H, -EXT + j * H]).out);
      verts.push(row);
    }
    const out: { base: Vec2[]; img: Vec2[]; lp: number; ld: number; ar: number }[] = [];
    let massBase = 0;
    let massImg = 0;
    for (let i = 0; i < M; i++) {
      for (let j = 0; j < M; j++) {
        const c: Vec2 = [-EXT + (i + 0.5) * H, -EXT + (j + 0.5) * H];
        const f = forward(used, c);
        const img: Vec2[] = [verts[i][j], verts[i + 1][j], verts[i + 1][j + 1], verts[i][j + 1]];
        const base: Vec2[] = [[-EXT + i * H, -EXT + j * H], [-EXT + (i + 1) * H, -EXT + j * H], [-EXT + (i + 1) * H, -EXT + (j + 1) * H], [-EXT + i * H, -EXT + (j + 1) * H]];
        const lp = logPz(c) - f.ld;
        const ar = area(img);
        massBase += Math.exp(logPz(c)) * H * H;
        massImg += Math.exp(lp) * ar;
        out.push({ base, img, lp, ld: f.ld, ar });
      }
    }
    return { out, massBase, massImg };
  }, [layers, count]); // eslint-disable-line react-hooks/exhaustive-deps

  // sonda: trayectoria, log-determinantes por capa y elipse imagen de un círculo diminuto
  const pr = useMemo(() => {
    const f = forward(used, probe);
    const rho = 0.25;
    const circ: Vec2[] = Array.from({ length: 36 }, (_, k) => [probe[0] + rho * Math.cos((2 * Math.PI * k) / 36), probe[1] + rho * Math.sin((2 * Math.PI * k) / 36)]);
    const ell = circ.map((c) => forward(used, c).out);
    return { f, circ, ell, ratio: area(ell) / area(circ) };
  }, [layers, count, probe]); // eslint-disable-line react-hooks/exhaustive-deps

  const setLayer = (i: number, patch: Partial<Layer>) => setLayers((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const setParam = (i: number, k: 0 | 1 | 2, v: number) =>
    setLayers((ls) =>
      ls.map((l, idx) => {
        if (idx !== i) return l;
        const p: [number, number, number] = [...l.p];
        p[k] = v;
        if (l.kind === 'radial' && p[0] < -p[1] + 0.1) p[0] = -p[1] + 0.1; // β ≥ −α: la capa radial sigue siendo invertible
        return { ...l, p };
      }),
    );
  const cur = layers[selIdx];
  const sl = SLIDERS[cur.kind];

  const fillFor = (c: { lp: number; ld: number }) => {
    // la opacidad se redondea: Node y el navegador difieren en el último dígito de exp y log (aviso de hidratación)
    const q = (v: number) => Math.round(v * 200) / 200;
    if (mode === 'dens') return { fill: 'var(--viz-1)', op: q(clamp((c.lp - LN_LO) / LN_SPAN, 0, 1) * 0.92) };
    return { fill: c.ld >= 0 ? 'var(--viz-8)' : 'var(--viz-1)', op: q(clamp(Math.abs(c.ld) / 2.2, 0, 1) * 0.9) };
  };

  // gráfico de barras de las contribuciones por capa en la sonda
  const lds = pr.f.lds;
  const cum: number[] = [];
  lds.reduce((s, v, i) => (cum[i] = s + v), 0);
  const bw = narrow ? 340 : 620; // en móvil, un lienzo más estrecho para que los rótulos no encojan
  const bh = 130;
  const ymax = Math.max(1.5, ...lds.map(Math.abs), ...cum.map(Math.abs)) * 1.1;
  const yy = (v: number) => r2(bh / 2 - (v / ymax) * (bh / 2 - 10));
  const xx = (i: number) => r2(26 + ((i + 0.5) * (bw - 34)) / count);
  const barW = Math.min(44, ((bw - 34) / count) * 0.6);

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setLayers(START);
        setCount(3);
        setSel(0);
        setMode('dens');
        setProbe([-0.8, 0.9]);
      }}
      hint={en ? "Drag the probe point in base space. Change the number of layers and edit one: each cell's density is its mass divided by its area, and the bars add $\\log\\abs{\\det}$ layer by layer." : "Arrastra el punto de la sonda en el espacio base. Cambia el número de capas y edita una: la densidad de cada celda es su masa entre su área, y las barras suman $\\log\\abs{\\det}$ capa a capa."}
      controls={
        <>
          <Segmented label={en ? "Stacked layers" : "Capas apiladas"} value={String(count)} options={Array.from({ length: 8 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} onChange={(v) => setCount(Number(v))} />
          <Segmented label={en ? "Color cells by" : "Colorear celdas por"} value={mode} options={[{ value: 'dens', label: (en ? "density $p_X$" : 'densidad $p_X$') }, { value: 'ldet', label: '$\\log\\abs{\\det J}$' }]} onChange={(v) => setMode(v)} />
          <Select label={en ? "Layer to edit" : "Capa que editas"} value={String(selIdx)} options={used.map((l, i) => ({ value: String(i), label: `${i + 1}. ${kindLabel(l.kind)}` }))} onChange={(v) => setSel(Number(v))} />
          <Select label={en ? "Layer type" : "Tipo de esa capa"} value={cur.kind} options={(Object.keys(KIND_LABEL) as Kind[]).map((k) => ({ value: k, label: kindLabel(k) }))} onChange={(k) => setLayer(selIdx, { kind: k, p: [...DEFAULT_P[k]] as [number, number, number], ang: cur.ang || 200 })} />
          {sl.map((s, k) => (
            <Slider key={`${selIdx}-${cur.kind}-${k}`} label={en ? sliderLabels[cur.kind][k] : s.label} value={cur.p[k]} min={s.min} max={s.max} step={s.step} format={s.fmt} onChange={(v) => setParam(selIdx, k as 0 | 1 | 2, v)} />
          ))}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\log p_Z(\\vb{z})$ at the probe" : "$\\log p_Z(\\vb{z})$ en la sonda"} value={fx(logPz(probe), 3)} />
          <Readout label="$\sum_k \log\abs{\det J_k}$" value={fx(pr.f.ld, 3)} />
          <Readout label="$\log p_X(\vb{x}) = \log p_Z(\vb{z}) - \sum_k \log\abs{\det J_k}$" value={fx(logPz(probe) - pr.f.ld, 3)} emphasis />
          <Readout label={en ? "Ellipse area / circle area" : "Área de la elipse / área del círculo"} value={`${fx(pr.ratio, 3)}  (e^Σ = ${fx(Math.exp(pr.f.ld), 3)})`} />
          <Readout label={en ? "Cell mass: base → image" : "Masa de las celdas: base → imagen"} value={`${fx(cells.massBase, 4)} → ${fx(cells.massImg, 4)}`} />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Base space: $\\vb{z} \\sim \\Normal(\\vb{0}, \\mat{I})$, equal cells" : "Espacio base: $\\vb{z} \\sim \\Normal(\\vb{0}, \\mat{I})$, celdas iguales"} />
          </div>
          <Plot x={[-WIN_Z, WIN_Z]} y={[-WIN_Z, WIN_Z]} height={narrow ? 320 : 340} grid={false} axes ticks={false} margin={{ left: 6, right: 6, top: 6, bottom: 6 }} ariaLabel={en ? "Base space with probe" : "Espacio base con la sonda"}>
            {cells.out.map((c, i) => {
              const f = fillFor({ lp: logPz([(c.base[0][0] + c.base[2][0]) / 2, (c.base[0][1] + c.base[2][1]) / 2]), ld: 0 });
              return <Polygon key={i} points={c.base} fill={f.fill} fillOpacity={f.op} stroke="var(--viz-surface)" width={0.5} />;
            })}
            <Polygon points={pr.circ} fill="var(--viz-5)" fillOpacity={0.35} stroke="var(--ink)" width={1.75} />
            <Draggable value={probe} onChange={(p) => setProbe([clamp(p[0], -EXT, EXT), clamp(p[1], -EXT, EXT)])} color="var(--viz-5)" r={5} name={en ? "probe in base space" : "sonda en el espacio base"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Data space after ${count} ${count === 1 ? 'layer' : 'layers'}: the same cells, warped` : `Espacio de datos tras ${count} ${count === 1 ? 'capa' : 'capas'}: las mismas celdas, deformadas`} />
          </div>
          <Plot x={[-WIN_X, WIN_X]} y={[-WIN_X, WIN_X]} height={narrow ? 320 : 340} grid={false} axes ticks={false} margin={{ left: 6, right: 6, top: 6, bottom: 6 }} ariaLabel={en ? "Data space with warped cells" : "Espacio de datos con las celdas deformadas"}>
            {cells.out.map((c, i) => {
              const f = fillFor(c);
              return <Polygon key={i} points={c.img} fill={f.fill} fillOpacity={f.op} stroke="var(--viz-surface)" width={0.5} />;
            })}
            <Curve points={pr.f.trace} color="var(--ink-2)" width={1.25} dashed />
            {pr.f.trace.slice(0, -1).map((t, i) => (
              <PointMark key={i} at={t} color="var(--ink-2)" r={2.8} />
            ))}
            <Polygon points={pr.ell} fill="var(--viz-5)" fillOpacity={0.35} stroke="var(--ink)" width={1.75} />
            <PointMark at={pr.f.out} color="var(--viz-5)" r={3} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <div style={panelTitle}>
          <RichText text={en ? "Each layer's contribution to log-determinant at the probe (bars) and cumulative sum (line)" : "Contribución de cada capa al log-determinante en la sonda (barras) y suma acumulada (línea)"} />
        </div>
        <svg viewBox={`0 0 ${bw} ${bh}`} width="100%" style={{ maxHeight: 150, display: 'block' }} role="img" aria-label={en ? "Log-determinant per layer at the probe point" : "Log-determinante por capa en el punto sonda"}>
          <line x1={22} x2={bw - 6} y1={yy(0)} y2={yy(0)} stroke="var(--viz-axis)" strokeWidth={1} />
          {[-1, 1].map((s) => (
            <text key={s} x={18} y={yy(s) + 3} textAnchor="end" style={{ fill: 'var(--ink-3)', fontSize: 9 }}>{s > 0 ? '1' : '−1'}</text>
          ))}
          {lds.map((v, i) => (
            <g key={i}>
              <rect x={r2(xx(i) - barW / 2)} y={Math.min(yy(0), yy(v))} width={r2(barW)} height={r2(Math.max(1, Math.abs(yy(v) - yy(0))))} fill={v >= 0 ? 'var(--viz-8)' : 'var(--viz-1)'} fillOpacity={0.85} />
              <text x={xx(i)} y={bh - 2} textAnchor="middle" style={{ fill: 'var(--ink-2)', fontSize: 9.5 }}>{i + 1}</text>
            </g>
          ))}
          <polyline points={cum.map((v, i) => `${xx(i)},${yy(v)}`).join(' ')} fill="none" stroke="var(--ink)" strokeWidth={1.75} strokeLinejoin="round" />
          {cum.map((v, i) => (
            <circle key={i} cx={xx(i)} cy={yy(v)} r={3} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          ))}
        </svg>
        <Legend
          items={[
            ...(mode === 'dens' ? [{ label: (en ? "cells: stronger color means higher density" : 'celdas: más intensas cuanto más densas'), color: 'var(--viz-1)', kind: 'area' as const }] : []),
            { label: mode === 'dens' ? (en ? "bar: layer expands ($\\log\\abs{\\det}>0$)" : 'barra: la capa expande ($\\log\\abs{\\det}>0$)') : (en ? "cell or bar expands ($\\log\\abs{\\det}>0$)" : 'celda o barra que expande ($\\log\\abs{\\det}>0$)'), color: 'var(--viz-8)', kind: 'area' },
            { label: mode === 'dens' ? (en ? "bar: layer contracts ($\\log\\abs{\\det}<0$)" : 'barra: la capa contrae ($\\log\\abs{\\det}<0$)') : (en ? "cell or bar contracts ($\\log\\abs{\\det}<0$)" : 'celda o barra que contrae ($\\log\\abs{\\det}<0$)'), color: 'var(--viz-1)', kind: 'area' },
            { label: (en ? "probe and its image" : 'sonda y su imagen'), color: 'var(--viz-5)', kind: 'dot' },
            { label: (en ? "path through layers" : 'trayectoria por las capas'), color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
