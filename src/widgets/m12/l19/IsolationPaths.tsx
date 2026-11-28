import { useMemo, useState, type PointerEvent } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { useNarrow, useWidth, num, panelTitle, scaleOf, linearTicks, heat, SvgText, TXT, rng } from './lib';
import { fitIForest, routeTree, cFn, type Pt } from './core';

/*
  Interactivo 1 de m12-l19: aislar cuesta menos a los raros.
  Pregunta: ¿por qué un atípico se aísla con pocos cortes aleatorios y cómo se convierte eso en una puntuación?
  Modelo explícito: 120 puntos normales N(0, 0.8² I) y 6 atípicos (rng(31)), los 126 forman el conjunto; un bosque de
  100 árboles (core.ts, contrastado con scikit-learn) con submuestras de ψ puntos. El panel izquierdo muestra el
  camino real del punto elegido por el árbol t del bosque; el central, la longitud de camino h(x) de los 100
  árboles; el derecho, la puntuación s(x) = 2^(−E[h]/c(ψ)) en cada punto del plano.
*/

const T = 100;
const R0 = 5;
const NX = 40;
const NY = 40;

const DATA: { X: Pt[]; anom: number } = (() => {
  const r = rng(31);
  const X: Pt[] = Array.from({ length: 120 }, () => [r.normal(0, 0.8), r.normal(0, 0.8)] as Pt);
  const A: Pt[] = [
    [3.1, 2.3],
    [-3.4, 1.6],
    [-2.2, -3.3],
    [2.6, -2.9],
    [0.4, 3.9],
    [-4.1, -0.6],
  ];
  const anom = X.length; // índice del primer atípico: (3.1, 2.3)
  return { X: X.concat(A), anom };
})();
const CENTRAL = DATA.X.slice(0, 120).reduce((b, p, i) => (Math.hypot(p[0], p[1]) < Math.hypot(DATA.X[b][0], DATA.X[b][1]) ? i : b), 0);

const INIT = { psi: 64, tree: 8, sel: DATA.anom };

export default function IsolationPaths({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(700, 260);
  const [psi, setPsi] = useState(INIT.psi);
  const [tree, setTree] = useState(INIT.tree);
  const [sel, setSel] = useState(INIT.sel);

  const forest = useMemo(() => fitIForest(DATA.X, T, psi, rng(41)), [psi]);
  const cmp = sel === CENTRAL ? DATA.anom : CENTRAL;
  const hs = useMemo(() => forest.hOf(DATA.X[sel]), [forest, sel]);
  const hc = useMemo(() => forest.hOf(DATA.X[cmp]), [forest, cmp]);
  const meanH = hs.reduce((a, b) => a + b, 0) / T;
  const meanC = hc.reduce((a, b) => a + b, 0) / T;
  const grid = useMemo(() => {
    const g = new Float64Array(NX * NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) g[j * NX + i] = forest.score([-R0 + ((2 * R0) * (i + 0.5)) / NX, -R0 + ((2 * R0) * (j + 0.5)) / NY]);
    return g;
  }, [forest]);
  const gmin = Math.min(...grid);
  const gmax = Math.max(...grid);

  const route = useMemo(() => routeTree(forest.trees[tree - 1], DATA.X[sel]), [forest, tree, sel]);
  const stepper = useStepper(route.cuts.length + 1, { interval: 900, startAtEnd: true });
  const step = Math.min(stepper.step, route.cuts.length);
  const toEnd = () => {
    stepper.setPlaying(false);
    stepper.setStep(99);
  };
  const inSub = useMemo(() => new Set(forest.subsamples[tree - 1]), [forest, tree]);

  // región superviviente tras `step` cortes
  const reg = useMemo(() => {
    let lo: Pt = [-R0, -R0];
    let hi: Pt = [R0, R0];
    for (let i = 0; i < step; i++) {
      const c = route.cuts[i];
      if (c.left) hi = c.axis === 0 ? [c.val, hi[1]] : [hi[0], c.val];
      else lo = c.axis === 0 ? [c.val, lo[1]] : [lo[0], c.val];
    }
    return { lo, hi };
  }, [route, step]);
  const alive = (p: Pt) => p[0] >= reg.lo[0] && p[0] < reg.hi[0] && p[1] >= reg.lo[1] && p[1] < reg.hi[1];
  const nAlive = DATA.X.reduce((a, p, i) => a + (inSub.has(i) && alive(p) ? 1 : 0), 0);
  const done = step === route.cuts.length;

  const W = Math.max(260, w);
  const gap = 12;
  const Wp = narrow ? W : Math.floor((W - 2 * gap) / 3);
  const Hp = narrow ? Math.min(Wp, 330) : Wp;
  const sx = scaleOf(-R0, R0, 6, Wp - 6);
  const sy = scaleOf(-R0, R0, Hp - 6, 6);
  const cw = (Wp - 12) / NX;
  const ch = (Hp - 12) / NY;

  const click = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - b.left) / b.width) * Wp;
    const py = ((e.clientY - b.top) / b.height) * Hp;
    let best = sel;
    let bd = 400;
    DATA.X.forEach((p, i) => {
      const dd = (sx(p[0]) - px) ** 2 + (sy(p[1]) - py) ** 2;
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    });
    if (best !== sel) {
      setSel(best);
      toEnd();
    }
  };

  // histograma de h
  const hm = { l: 30, r: 8, t: 12, b: 34 };
  const HMAX = 14;
  const bins = (v: number[]) => {
    const c = new Array(HMAX).fill(0);
    v.forEach((a) => (c[Math.min(HMAX - 1, Math.floor(a))] += 1));
    return c;
  };
  const b1 = bins(hs);
  const b2 = bins(hc);
  const ymax = Math.max(10, ...b1, ...b2);
  const hx = scaleOf(0, HMAX, hm.l, Wp - hm.r);
  const hy = scaleOf(0, ymax, Hp - hm.b, hm.t);
  const s1 = forest.sOf(meanH);
  const s2 = forest.sOf(meanC);
  const selTxt = sel === DATA.anom || sel >= 120 ? (en ? 'outlier' : 'atípico') : sel === CENTRAL ? (en ? 'central normal' : 'normal central') : 'normal';

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setPsi(INIT.psi);
        setTree(INIT.tree);
        setSel(INIT.sel);
        toEnd();
      }}
      hint={en ? "Step through the cuts of a tree; change the tree and point (click it in the left panel)." : "Avanza los cortes de un árbol; cambia de árbol y de punto (púlsalo en el panel izquierdo)."}
      controls={
        <>
          <Slider label={en ? "Tree displayed $t$" : "Árbol mostrado $t$"} value={tree} min={1} max={T} step={1} onChange={(v) => { setTree(v); toEnd(); }} format={(v) => `${v} ${en ? 'of' : 'de'} ${T}`} />
          <Slider label={en ? "Subsample $\\psi$" : "Submuestra $\\psi$"} value={psi} min={8} max={126} step={2} onChange={(v) => { setPsi(v); toEnd(); }} format={(v) => String(v)} color="var(--viz-2)" />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button onClick={() => { setSel(DATA.anom); toEnd(); }}>{en ? 'Outlier' : 'Atípico'}</Button>
            <Button onClick={() => { setSel(CENTRAL); toEnd(); }}>{en ? 'Central normal' : 'Normal central'}</Button>
          </div>
          <Player stepper={stepper} label={(s) => `${en ? 'cut' : 'corte'} ${s} ${en ? 'of' : 'de'} ${route.cuts.length}`} />
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? 'Tree' : 'Árbol'} ${tree}: ${en ? 'depth · leaf' : 'profundidad · hoja'} · $h(x)$`} value={`${route.cuts.length} · ${route.leafSize} · ${num(route.h, 2)}`} />
          <Readout label={en ? `$E[h]$ for this point (${selTxt}) across ${T} trees` : `$E[h]$ de este punto (${selTxt}) en ${T} árboles`} value={num(meanH, 2)} color="var(--viz-2)" emphasis />
          <Readout label="$c(\psi)$" value={num(cFn(forest.psi), 2)} />
          <Readout label={en ? "Score $s(x)$ for this point" : "Puntuación $s(x)$ de este punto"} value={num(s1, 3)} color="var(--viz-2)" emphasis />
          <Readout label={en ? "Comparison point score" : "Puntuación del punto de comparación"} value={`${num(s2, 3)} (E[h] = ${num(meanC, 2)})`} />
          <Callout tone={s1 > 0.6 ? 'warn' : 'info'}>
            <RichText text={s1 > s2 + 0.08 ? (en ? "Random cuts isolate the unusual point sooner: small $E[h]$, large $s$." : 'Los cortes aleatorios aíslan antes al punto raro: $E[h]$ pequeña, $s$ grande.') : s1 < s2 - 0.08 ? (en ? "This point lies in the dense region: it needs many cuts and its $s$ is lower than the outlier’s." : 'Este punto está en la zona densa: necesita muchos cortes y su $s$ es menor que la del atípico.') : (en ? "The two points are isolated with similar path lengths." : 'Los dos puntos se aíslan con una longitud de camino parecida.')} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Tree ${tree}: ${step} cuts; ${nAlive} subsample ${nAlive === 1 ? 'point remains' : 'points remain'} in the region` : `Árbol ${tree}: ${step} cortes; ${nAlive === 1 ? 'queda 1 punto' : `quedan ${nAlive} puntos`} de la submuestra en la región`} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "Random cuts isolating the selected point" : "Cortes aleatorios que aíslan el punto elegido"} style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'pointer' }} onPointerDown={click}>
            <rect x={0} y={0} width={Wp} height={Hp} fill="var(--viz-surface)" stroke="var(--viz-grid)" />
            <rect x={sx(reg.lo[0])} y={sy(reg.hi[1])} width={sx(reg.hi[0]) - sx(reg.lo[0])} height={sy(reg.lo[1]) - sy(reg.hi[1])} fill="var(--viz-2)" fillOpacity={0.16} />
            {route.cuts.slice(0, step).map((c, i) => {
              // el segmento del corte i recorre la región que había antes de él
              let lo: Pt = [-R0, -R0];
              let hi: Pt = [R0, R0];
              for (let q = 0; q < i; q++) {
                const cc = route.cuts[q];
                if (cc.left) hi = cc.axis === 0 ? [cc.val, hi[1]] : [hi[0], cc.val];
                else lo = cc.axis === 0 ? [cc.val, lo[1]] : [lo[0], cc.val];
              }
              return c.axis === 0 ? <line key={i} x1={sx(c.val)} x2={sx(c.val)} y1={sy(lo[1])} y2={sy(hi[1])} stroke="var(--viz-2)" strokeWidth={1.8} /> : <line key={i} y1={sy(c.val)} y2={sy(c.val)} x1={sx(lo[0])} x2={sx(hi[0])} stroke="var(--viz-2)" strokeWidth={1.8} />;
            })}
            {DATA.X.map((p, i) => {
              const member = inSub.has(i);
              const a = alive(p);
              return <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={member ? 3 : 2} fill={member ? (a ? 'var(--viz-1)' : 'var(--ink-3)') : 'none'} fillOpacity={a ? 1 : 0.5} stroke={member ? 'var(--viz-surface)' : 'var(--ink-3)'} strokeWidth={member ? 0.6 : 0.8} strokeOpacity={0.7} />;
            })}
            <circle cx={sx(DATA.X[sel][0])} cy={sy(DATA.X[sel][1])} r={6.5} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} />
            {done && <SvgText x={Wp - 8} y={Hp - 10} anchor="end" color="var(--viz-2)">{en ? `leaf: ${route.leafSize} ${route.leafSize === 1 ? 'point' : 'points'}, h = ${num(route.h, 2)}` : `hoja: ${route.leafSize} ${route.leafSize === 1 ? 'punto' : 'puntos'}, h = ${num(route.h, 2)}`}</SvgText>}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Path length $h(x)$ across ${T} trees` : `Longitud de camino $h(x)$ en ${T} árboles`} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "Path length histogram for the selected and comparison points" : "Histograma de longitudes de camino del punto elegido y del de comparación"} style={{ display: 'block', maxWidth: '100%' }}>
            {linearTicks(0, ymax, 4).map((tk) => (
              <g key={tk.v}>
                <line x1={hm.l} x2={Wp - hm.r} y1={hy(tk.v)} y2={hy(tk.v)} stroke="var(--viz-grid)" />
                <text x={hm.l - 5} y={hy(tk.v) + 3.8} textAnchor="end" style={TXT}>{tk.label}</text>
              </g>
            ))}
            {[0, 2, 4, 6, 8, 10, 12, 14].map((v) => (
              <text key={v} x={hx(v)} y={Hp - hm.b + 14} textAnchor="middle" style={TXT}>{v}</text>
            ))}
            {b2.map((c, i) => (c ? <rect key={`c${i}`} x={hx(i) + 1} y={hy(c)} width={Math.max(1, hx(i + 1) - hx(i) - 2)} height={hy(0) - hy(c)} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="4 2" /> : null))}
            {b1.map((c, i) => (c ? <rect key={`s${i}`} x={hx(i) + 1} y={hy(c)} width={Math.max(1, hx(i + 1) - hx(i) - 2)} height={hy(0) - hy(c)} fill="var(--viz-2)" fillOpacity={0.75} /> : null))}
            <line x1={hx(meanH)} x2={hx(meanH)} y1={hm.t} y2={hy(0)} stroke="var(--viz-2)" strokeWidth={2} />
            <line x1={hx(meanC)} x2={hx(meanC)} y1={hm.t} y2={hy(0)} stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="5 3" />
            <text x={(hm.l + Wp - hm.r) / 2} y={Hp - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>{en ? 'path length' : 'longitud de camino'}</text>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Score $s(x)$ on the plane: from ${num(gmin, 2)} (light) to ${num(gmax, 2)} (intense)` : `Puntuación $s(x)$ en el plano: de ${num(gmin, 2)} (claro) a ${num(gmax, 2)} (intenso)`} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "Isolation Forest score map" : "Mapa de la puntuación de Isolation Forest"} style={{ display: 'block', maxWidth: '100%' }}>
            <rect x={0} y={0} width={Wp} height={Hp} fill="var(--viz-surface)" stroke="var(--viz-grid)" />
            {Array.from({ length: NY }, (_, j) =>
              Array.from({ length: NX }, (_, i) => (
                <rect key={`${i}-${j}`} x={Math.round((6 + i * cw) * 100) / 100} y={Math.round((Hp - 6 - (j + 1) * ch) * 100) / 100} width={Math.ceil(cw) + 0.5} height={Math.ceil(ch) + 0.5} fill={heat((grid[j * NX + i] - gmin) / (gmax - gmin || 1))} />
              )),
            )}
            {DATA.X.map((p, i) => (
              <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={2.2} fill="var(--ink-2)" fillOpacity={0.7} />
            ))}
            <circle cx={sx(DATA.X[sel][0])} cy={sy(DATA.X[sel][1])} r={6.5} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} />
            <circle cx={sx(DATA.X[cmp][0])} cy={sy(DATA.X[cmp][1])} r={6.5} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="4 2" />
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "selected point (and its path)" : 'punto elegido (y su camino)'), color: 'var(--viz-2)', kind: 'line' },
          { label: (en ? "comparison point" : 'punto de comparación'), color: 'var(--ink-2)', kind: 'dash' },
          { label: (en ? "tree subsample (filled circles; hollow = outside)" : 'submuestra del árbol (círculos llenos; huecos = fuera)'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? "region surviving the cuts" : 'región que sobrevive a los cortes'), color: 'var(--viz-2)', kind: 'area' },
        ]}
      />
    </Widget>
  );
}
