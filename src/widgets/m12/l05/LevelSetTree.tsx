import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, scaleOf, linearTicks, panelTitle, TXT, CLUSTER_COLORS, NEUTRAL, p2 } from './lib';
import { SvgText } from './parts';
import { field1D, field2D, buildTree, type Field, type LevelTree } from './levelset';

/*
  Interactivo 3 de m12-l05: subir el nivel del agua.
  Pregunta: ¿cómo se parten y desaparecen las componentes conexas de {f >= lambda} al subir lambda, y qué árbol dibujan?
  Modelo explícito: densidad conocida (levelset.ts). 1D: mezcla de cuatro gaussianas con pesos 0.30, 0.22, 0.22, 0.26 y
  desviaciones 0.5, 0.42, 0.42 y 1.0. 2D: mezcla de cuatro gaussianas con ejes alineados. Se evalúa en una malla (420 celdas en 1D,
  64 x 44 en 2D) y, para 120 niveles lambda = j * max(f) / 120, se etiquetan las componentes conexas (vecindad de 4) de {f >= lambda}.
  El árbol de clusters sale de la inclusión entre niveles consecutivos. La lectura «radio equivalente» usa el estimador de k vecinos
  f_k(x) = k / (n V_d r^d) con n = 1000 y k = 10 (supuestos de la lectura, no de los datos).
*/

type Dim = '1d' | '2d';
const FIELDS: Record<Dim, { F: Field; T: LevelTree; max: number; color: Map<number, string>; peak: number }> = (() => {
  const mk = (F: Field) => {
    const T = buildTree(F);
    const ranked = [...T.branches].sort((a, b) => a.x - b.x || a.id - b.id);
    const color = new Map<number, string>();
    ranked.forEach((b, i) => color.set(b.id, CLUSTER_COLORS[i % CLUSTER_COLORS.length]));
    const counts = T.comp.map((c) => Math.max(-1, ...Array.from(c)) + 1);
    return { F, T, max: Math.max(...counts), color, peak: Math.max(...F.vals) };
  };
  return { '1d': mk(field1D()), '2d': mk(field2D()) };
})();

export default function LevelSetTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [dim, setDim] = useState<Dim>('1d');
  const [j, setJ] = useState(30);
  const { F, T, max, color, peak } = FIELDS[dim];
  const m = T.levels.length;
  const lam = T.levels[Math.min(j, m - 1)];
  const lab = T.comp[Math.min(j, m - 1)];
  const nComp = Math.max(-1, ...Array.from(lab)) + 1;
  const leaves = T.branches.filter((b) => !b.children.length).length;
  const colOf = (c: number) => color.get(T.branchOf[Math.min(j, m - 1)][c]) ?? NEUTRAL;

  const gap = 12;
  const Wp = narrow ? Math.max(240, w) : Math.floor(((Math.max(240, w) - gap) * 3) / 5);
  const Wq = narrow ? Math.max(240, w) : Math.max(170, Math.max(240, w) - gap - Wp);
  const Hp = dim === '1d' ? (narrow ? 220 : 270) : Math.round(Math.min(330, Math.max(180, (Wp * (F.y1 - F.y0)) / (F.x1 - F.x0))));
  const Hq = narrow ? 250 : Math.max(Hp, 270);

  // ---- panel izquierdo ----
  const left = useMemo(() => {
    if (dim === '1d') {
      const mg = { l: 8, r: 8, t: 12, b: 24 };
      const sx = scaleOf(F.x0, F.x1, mg.l, Wp - mg.r);
      const sy = scaleOf(0, peak * 1.1, Hp - mg.b, mg.t);
      const xi = (i: number) => F.x0 + ((F.x1 - F.x0) * (i + 0.5)) / F.nx;
      const full = `M${sx(xi(0))},${sy(0)}` + Array.from(F.vals, (v, i) => `L${sx(xi(i))},${sy(v)}`).join('') + `L${sx(xi(F.nx - 1))},${sy(0)}Z`;
      const curve = Array.from(F.vals, (v, i) => `${i ? 'L' : 'M'}${sx(xi(i))},${sy(v)}`).join('');
      const polys: { d: string; c: number }[] = [];
      for (let c = 0; c < nComp; c++) {
        let i0 = -1;
        let i1 = -1;
        for (let i = 0; i < F.nx; i++) if (lab[i] === c) {
          if (i0 < 0) i0 = i;
          i1 = i;
        }
        let d = `M${sx(xi(i0))},${sy(lam)}`;
        for (let i = i0; i <= i1; i++) d += `L${sx(xi(i))},${sy(F.vals[i])}`;
        d += `L${sx(xi(i1))},${sy(lam)}Z`;
        polys.push({ d, c });
      }
      return { kind: '1d' as const, mg, sx, sy, full, curve, polys };
    }
    const cw = Wp / F.nx;
    const ch = Hp / F.ny;
    const rects: { x: number; y: number; w: number; h: number; fill: string; op: number }[] = [];
    for (let jj = 0; jj < F.ny; jj++) {
      let run: { x0: number; x1: number; fill: string; op: number } | null = null;
      const flush = () => {
        if (run) rects.push({ x: p2(run.x0 * cw), y: p2((F.ny - 1 - jj) * ch), w: p2((run.x1 - run.x0 + 1) * cw + 0.4), h: p2(ch + 0.4), fill: run.fill, op: run.op });
        run = null;
      };
      for (let i = 0; i < F.nx; i++) {
        const k = jj * F.nx + i;
        const above = lab[k] >= 0;
        const fill = above ? colOf(lab[k]) : NEUTRAL;
        const op = above ? 0.85 : Math.round((0.05 + 0.4 * Math.min(1, F.vals[k] / peak)) * 8) / 8 * 0.5;
        if (run && run.fill === fill && run.op === op && run.x1 === i - 1) run.x1 = i;
        else {
          flush();
          run = { x0: i, x1: i, fill, op };
        }
      }
      flush();
    }
    return { kind: '2d' as const, rects };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dim, F, lab, lam, Wp, Hp, peak]);

  // ---- panel derecho: el árbol ----
  const mgT = { l: 34, r: 10, t: 12, b: 26 };
  const tx = (x: number) => p2(mgT.l + x * (Wq - mgT.l - mgT.r));
  const ty = scaleOf(0, peak * 1.08, Hq - mgT.b, mgT.t);
  const active = new Set<number>();
  for (let c = 0; c < nComp; c++) active.add(T.branchOf[Math.min(j, m - 1)][c]);
  const eqEps = lam <= 0 ? Infinity : dim === '1d' ? 10 / (2 * 1000 * lam) : Math.sqrt(10 / (Math.PI * 1000 * lam));

  const msg =
    nComp === 1
      ? (en ? 'At this level there is one component: everything is connected.' : 'Con este nivel hay una sola componente: todo está conectado.')
      : (en ? `At this level there are ${nComp} components. Each is a cluster; points below the level belong to none.` : `Con este nivel hay ${nComp} componentes. Cada una será un cluster; lo que queda por debajo del nivel no pertenece a ninguno.`);

  return (
    <Widget
      onReset={() => {
        setDim('1d');
        setJ(30);
      }}
      hint={en ? "Increase λ: the components of {f ≥ λ} split, shrink and disappear. On the right, each branch of the cluster tree exists while its component does, and the horizontal line is your level." : "Sube λ: las componentes de {f ≥ λ} se parten, se encogen y desaparecen. A la derecha, el árbol de clusters: cada rama vive mientras su componente existe y la línea horizontal es tu nivel."}
      controls={
        <>
          <Segmented<Dim>
            label={en ? "Density" : "Densidad"}
            value={dim}
            onChange={(v) => {
              setDim(v);
              setJ(v === '1d' ? 30 : 12);
            }}
            options={[
              { value: '1d', label: (en ? 'One dimension' : 'En una dimensión') },
              { value: '2d', label: (en ? 'In the plane' : 'En el plano') },
            ]}
          />
          <Slider label={en ? "Level $\\lambda$" : "Nivel $\\lambda$"} value={j} min={0} max={m - 1} step={1} onChange={setJ} format={() => num(lam, 3)} color="var(--viz-5)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Components of $\\{f \\ge \\lambda\\}$ (clusters)" : "Componentes de $\\{f \\ge \\lambda\\}$ (clusters)"} value={String(nComp)} emphasis />
          <Readout label={en ? "Mass inside $\\{f \\ge \\lambda\\}$" : "Masa dentro de $\\{f \\ge \\lambda\\}$"} value={`${num(100 * T.mass[Math.min(j, m - 1)], 1)} %`} color="var(--viz-1)" />
          <Readout label={en ? "Tree leaves (modes)" : "Hojas del árbol (modas)"} value={String(leaves)} />
          <Readout label={en ? "Maximum components at one level" : "Máximo de componentes en un único nivel"} value={String(max)} color="var(--viz-8)" />
          <Readout label={en ? "Equivalent radius $\\varepsilon$ ($n = 1000$, $k = 10$)" : "Radio $\\varepsilon$ equivalente ($n = 1000$, $k = 10$)"} value={Number.isFinite(eqEps) ? num(eqEps, 3) : '∞'} />
          <Callout tone={max < leaves ? 'warn' : 'info'}>
            <RichText text={max < leaves ? (en ? `${msg} No single level shows all ${leaves} modes at once: the maximum is ${max}.` : `${msg} Ningún nivel único muestra las ${leaves} modas a la vez: el máximo es ${max}.`) : msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 3fr) minmax(0, 2fr)', gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={dim === '1d' ? (en ? 'Density $f$ and colored set $\\{f \\ge \\lambda\\}$' : 'Densidad $f$ y conjunto $\\{f \\ge \\lambda\\}$ coloreado') : (en ? 'Density in the plane (gray) and components of $\\{f \\ge \\lambda\\}$' : 'Densidad en el plano (gris) y componentes de $\\{f \\ge \\lambda\\}$')} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "Density and level-set components" : "Densidad y componentes del conjunto de nivel"} style={{ display: 'block', maxWidth: '100%' }}>
            {left.kind === '1d' ? (
              <g>
                <path d={left.full} fill={NEUTRAL} opacity={0.14} />
                {left.polys.map((p) => (
                  <path key={p.c} d={p.d} fill={colOf(p.c)} opacity={0.8} />
                ))}
                <path d={left.curve} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} />
                <line x1={left.mg.l} x2={Wp - left.mg.r} y1={left.sy(lam)} y2={left.sy(lam)} stroke="var(--viz-5)" strokeWidth={2} strokeDasharray="6 3" />
                <line x1={left.mg.l} x2={Wp - left.mg.r} y1={Hp - left.mg.b} y2={Hp - left.mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
                {linearTicks(F.x0, F.x1, 6).map((tk) => (
                  <text key={tk.v} x={left.sx(tk.v)} y={Hp - 8} textAnchor="middle" style={TXT}>
                    {tk.label}
                  </text>
                ))}
                <SvgText x={Wp - left.mg.r - 4} y={left.sy(lam) - 6} anchor="end" color="var(--viz-5)">
                  {`λ = ${num(lam, 3)}`}
                </SvgText>
              </g>
            ) : (
              <g shapeRendering="crispEdges">
                {left.rects.map((r, i) => (
                  <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} opacity={r.op} />
                ))}
              </g>
            )}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Cluster tree: height = level $\\lambda$" : "Árbol de clusters: altura = nivel $\\lambda$"} />
          </div>
          <svg viewBox={`0 0 ${Wq} ${Hq}`} width={Wq} height={Hq} role="img" aria-label={en ? "Hartigan cluster tree" : "Árbol de clusters de Hartigan"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {linearTicks(0, peak * 1.08, 5).map((tk) => (
                <g key={tk.v}>
                  <line x1={mgT.l} x2={Wq - mgT.r} y1={ty(tk.v)} y2={ty(tk.v)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={mgT.l - 5} y={ty(tk.v) + 3.8} textAnchor="end" style={TXT}>
                    {tk.label}
                  </text>
                </g>
              ))}
            </g>
            {T.branches.map((b) => {
              const on = active.has(b.id);
              const c = color.get(b.id) ?? NEUTRAL;
              return (
                <g key={b.id}>
                  <line x1={tx(b.x)} x2={tx(b.x)} y1={ty(b.lamBottom)} y2={ty(b.lamTop)} stroke={c} strokeWidth={on ? 4.5 : 3} strokeLinecap="round" opacity={on ? 1 : 0.4} />
                  {b.children.length > 1 && <line x1={tx(Math.min(...b.children.map((q) => T.branches[q].x)))} x2={tx(Math.max(...b.children.map((q) => T.branches[q].x)))} y1={ty(b.lamTop)} y2={ty(b.lamTop)} stroke="var(--ink-3)" strokeWidth={1.6} />}
                </g>
              );
            })}
            <line x1={mgT.l} x2={Wq - mgT.r} y1={ty(lam)} y2={ty(lam)} stroke="var(--viz-5)" strokeWidth={2} strokeDasharray="6 3" />
            {T.branches
              .filter((b) => active.has(b.id))
              .map((b) => (
                <circle key={b.id} cx={tx(b.x)} cy={ty(lam)} r={5} fill={color.get(b.id)} stroke="var(--viz-surface)" strokeWidth={1.5} />
              ))}
            <text x={mgT.l + (Wq - mgT.l - mgT.r) / 2} y={Hq - 6} textAnchor="middle" style={{ ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' }}>
              ramas ordenadas por la posición de su moda
            </text>
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? 'component of $\\{f \\ge \\lambda\\}$ (color = tree branch)' : 'componente de $\\{f \\ge \\lambda\\}$ (color = rama del árbol)'), color: 'var(--viz-1)', kind: 'area' },
          { label: (en ? 'below the level (not in any cluster)' : 'por debajo del nivel (no es de ningún cluster)'), color: NEUTRAL, kind: 'area' },
          { label: (en ? 'level $\\lambda$' : 'nivel $\\lambda$'), color: 'var(--viz-5)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
