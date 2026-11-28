import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, panelTitle, scaleOf, fitScales, CLUSTER_COLORS, SvgText, TXT } from './lib';
import type { Pt } from './core';
import { BASE, BASE_GROUP, singleLinkage, scalePts, gammaTransform, samePartition, type Variant } from './kleinberg';

/*
  Interactivo 4 de m12-l07: los tres axiomas de Kleinberg.
  Pregunta: ¿qué axioma viola cada regla de parada del enlace simple?
  Modelo explícito: diez puntos fijos del plano (kleinberg.ts): un grupo A de 4 puntos y un grupo B de 3 muy próximos
  entre sí y un grupo C de 3 lejos de ambos. Enlace simple por árbol de expansión mínima con tres reglas de parada:
  k clusters, distancia fija r y fracción alpha de la mayor distancia entre puntos. Transformaciones: escala (multiplicar
  todas las coordenadas por s) y Gamma-transformación respecto de la partición base (contraer cada cluster, alejar los
  centroides lo justo para no acercar clusters distintos y desplazar un cluster). El comprobador de la Gamma-transformación
  revisa los 45 pares de puntos. Nada es aleatorio: es el comportamiento exacto de las reglas.
*/

type Mode = 'scale' | 'cons';
const NAMES = ['A', 'B', 'C'];
const INIT = { variant: 'alpha' as Variant, k: 3, r: 1.1, alpha: 0.12, mode: 'cons' as Mode, logS: 0, t: 0, u: 3.5, moved: 2 };

const THEORY: Record<Variant, { scale: boolean; cons: boolean; rich: boolean; text: string }> = {
  k: { scale: true, cons: true, rich: false, text: 'Con la regla de $k$ clusters, el enlace simple es invariante a la escala y consistente, pero no rico: siempre devuelve exactamente $k$ clusters, y nunca la partición en singletons ni la de un solo cluster (salvo que $k$ valga $n$ o $1$).' },
  r: { scale: false, cons: true, rich: true, text: 'Con la regla de distancia fija $r$, el enlace simple es rico y consistente, pero no invariante a la escala: la unidad de medida cambia la partición, porque $r$ no se escala con los datos.' },
  alpha: { scale: true, cons: false, rich: true, text: 'Con la regla de fracción $\\alpha$ de la mayor distancia, el enlace simple es invariante a la escala y rico, pero no consistente: alejar un cluster aumenta la distancia máxima $D$, sube el umbral $\\alpha D$ y fusiona clusters que no se habían tocado.' },
};

export default function KleinbergAxioms({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [variant, setVariant] = useState<Variant>(INIT.variant);
  const [par, setPar] = useState({ k: INIT.k, r: INIT.r, alpha: INIT.alpha });
  const [mode, setMode] = useState<Mode>(INIT.mode);
  const [logS, setLogS] = useState(INIT.logS);
  const [t, setT] = useState(INIT.t);
  const [u, setU] = useState(INIT.u);
  const [moved, setMoved] = useState(INIT.moved);

  const param = par[variant];
  const base = useMemo(() => singleLinkage(BASE, variant, param), [variant, param]);
  const s = 10 ** logS;

  const shown = useMemo(() => {
    if (mode === 'scale') return { pts: scalePts(BASE, s) as Pt[], valid: true, lambda: 1 };
    return gammaTransform(BASE, base.labels, t, moved, u);
  }, [mode, s, base, t, moved, u]);
  const res = useMemo(() => singleLinkage(shown.pts, variant, param), [shown, variant, param]);
  const same = samePartition(res.labels, base.labels);
  const active = mode === 'scale' ? Math.abs(logS) > 1e-9 : t > 0 || u > 0;
  const th = THEORY[variant];

  const gap = 12;
  const W1 = narrow ? Math.max(240, w) : Math.floor((Math.max(240, w) - gap) * 0.5);
  const W2 = narrow ? Math.max(240, w) : Math.max(220, Math.max(240, w) - gap - W1);
  const H1 = narrow ? 240 : 360;
  const H2 = narrow ? 200 : 250;
  const union = useMemo(() => [...BASE, ...shown.pts], [shown]);
  const { sx, sy } = useMemo(() => fitScales(union, W1, H1, 16), [union, W1, H1]);

  /* alturas de fusión en escala logarítmica */
  const bm = { l: 38, r: 10, t: 12, b: 26 };
  const nE = res.edges.length;
  const bx = scaleOf(0.5, nE + 0.5, bm.l, W2 - bm.r);
  const LO = Math.log10(0.1);
  const HI = Math.log10(100);
  const by = (v: number) => scaleOf(LO, HI, H2 - bm.b, bm.t)(Math.log10(Math.max(0.1, Math.min(100, v))));
  const thLabel = variant === 'k' ? `${en ? "stop" : "parada"}: k = ${Math.round(param)}` : variant === 'r' ? `${en ? "stop" : "parada"}: r = ${num(param, 2)}` : `${en ? "stop" : "parada"}: αD = ${num(res.threshold, 2)}`;

  const reset = () => {
    setVariant(INIT.variant);
    setPar({ k: INIT.k, r: INIT.r, alpha: INIT.alpha });
    setMode(INIT.mode);
    setLogS(INIT.logS);
    setT(INIT.t);
    setU(INIT.u);
    setMoved(INIT.moved);
  };

  const verdict = (axiom: 'scale' | 'cons' | 'rich') => {
    const theory = axiom === 'scale' ? th.scale : axiom === 'cons' ? th.cons : th.rich;
    let live = '';
    let ok: boolean | null = null;
    if (axiom === 'scale' && mode === 'scale') {
      if (!active) live = (en ? 'Adjust the scale.' : 'Mueve la escala.');
      else {
        ok = same;
        live = same ? `${en ? "With" : "Con"} $s = ${num(s, 2)}$ ${en ? "the partition does not change" : "la partición no cambia"}.` : `${en ? "With" : "Con"} $s = ${num(s, 2)}$ ${en ? "the partition changes from" : "la partición pasa de"} ${base.k} ${en ? "to" : "a"} ${res.k} clusters.`;
      }
    }
    if (axiom === 'cons' && mode === 'cons') {
      if (!active) live = (en ? 'Contract or move a cluster.' : 'Contrae o aleja un cluster.');
      else if (!shown.valid) live = (en ? 'Not a $\\Gamma$-transformation: it does not count.' : 'No es una $\\Gamma$-transformación: no cuenta.');
      else {
        ok = same;
        live = same ? (en ? 'Valid transformation and the partition does not change.' : 'Transformación válida y la partición no cambia.') : `${en ? "Valid transformation, but the partition changes from" : "Transformación válida, pero la partición pasa de"} ${base.k} ${en ? "to" : "a"} ${res.k} clusters.`;
      }
    }
    if (axiom === 'rich') live = variant === 'k' ? `${en ? "With" : "Con"} $k = ${Math.round(param)}$ ${en ? "it always returns" : "siempre salen"} ${Math.round(param)} clusters.` : (en ? 'With an appropriate distance any partition can occur.' : 'Con la distancia adecuada sale cualquier partición.');
    return { theory, live, ok };
  };

  const cards: { key: 'scale' | 'cons' | 'rich'; title: string }[] = [
    { key: 'scale', title: (en ? 'Scale invariance' : 'Invariancia de escala') },
    { key: 'rich', title: (en ? 'Richness' : 'Riqueza') },
    { key: 'cons', title: (en ? 'Consistency' : 'Consistencia') },
  ];

  return (
    <Widget
      onReset={reset}
      hint={en ? "Initially $C$ has moved $u = 3.5$ away and $A$ and $B$ have merged. Reduce $u$ to find where they separate again; then switch rules and repeat with scale and consistency." : "En el estado inicial $C$ se ha alejado $u = 3.5$ y $A$ y $B$ ya se han fundido. Baja $u$ y busca dónde vuelven a separarse; después cambia a otra regla y repite con la escala y con la consistencia."}
      controls={
        <>
          <Segmented
            label={en ? "Single-linkage stopping rule" : "Regla de parada del enlace simple"}
            value={variant}
            options={[
              { value: 'k', label: '$k$ clusters' },
              { value: 'r', label: (en ? 'distance $r$' : 'distancia $r$') },
              { value: 'alpha', label: (en ? 'fraction $\\alpha$' : 'fracción $\\alpha$') },
            ]}
            onChange={(v) => setVariant(v as Variant)}
          />
          {variant === 'k' ? (
            <Slider label="$k$" value={par.k} min={1} max={10} step={1} onChange={(v) => setPar({ ...par, k: v })} format={(v) => String(v)} />
          ) : variant === 'r' ? (
            <Slider label={en ? "Distance $r$" : "Distancia $r$"} value={par.r} min={0.2} max={8} step={0.05} onChange={(v) => setPar({ ...par, r: v })} format={(v) => num(v, 2)} />
          ) : (
            <Slider label={en ? "Fraction $\\alpha$ of maximum distance" : "Fracción $\\alpha$ de la distancia máxima"} value={par.alpha} min={0.02} max={0.6} step={0.01} onChange={(v) => setPar({ ...par, alpha: v })} format={(v) => num(v, 2)} />
          )}
          <Segmented
            label={en ? "Transformation" : "Transformación"}
            value={mode}
            options={[
              { value: 'scale', label: (en ? 'scale' : 'escala') },
              { value: 'cons', label: (en ? 'consistency' : 'consistencia') },
            ]}
            onChange={(v) => setMode(v as Mode)}
          />
          {mode === 'scale' ? (
            <Slider label={en ? "Scale factor $s$ (all distances × $s$)" : "Factor de escala $s$ (todas las distancias × $s$)"} value={logS} min={-0.6} max={0.6} step={0.02} onChange={setLogS} format={(v) => num(10 ** v, 2)} color="var(--viz-5)" />
          ) : (
            <>
              <Slider label={en ? "Contract each cluster (fraction $t$)" : "Contraer cada cluster (fracción $t$)"} value={t} min={0} max={0.8} step={0.05} onChange={setT} format={(v) => num(v, 2)} />
              <Segmented label={en ? "Cluster moved away" : "Cluster que se aleja"} value={String(moved)} options={NAMES.map((nm, i) => ({ value: String(i), label: nm }))} onChange={(v) => setMoved(Number(v))} />
              <Slider label={en ? "Move cluster away by $u$ (units)" : "Alejar el cluster $u$ (unidades)"} value={u} min={0} max={10} step={0.25} onChange={setU} format={(v) => num(v, 2)} color="var(--viz-5)" />
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Clusters in base partition" : "Clusters en la partición base"} value={String(base.k)} />
          <Readout label={en ? "Clusters after transformation" : "Clusters tras la transformación"} value={String(res.k)} color={same ? 'var(--viz-3)' : 'var(--viz-8)'} emphasis />
          <Readout label={en ? "Maximum distance $D$" : "Mayor distancia $D$"} value={num(res.dmax, 2)} />
          {mode === 'cons' ? <Readout label={en ? "Is this a $\\Gamma$-transformation?" : "¿Es una $\\Gamma$-transformación?"} value={shown.valid ? (en ? 'yes' : 'sí') : 'no'} color={shown.valid ? 'var(--viz-3)' : 'var(--viz-8)'} /> : null}
          <Callout tone={active && !same && (mode === 'scale' || shown.valid) ? 'warn' : 'info'}>
            <RichText text={en ? (variant === 'k' ? 'With the $k$-cluster rule, single linkage is scale invariant and consistent but not rich: it always returns exactly $k$ clusters, never all singletons or one cluster (unless $k$ is $n$ or $1$).' : variant === 'r' ? 'With a fixed distance $r$, single linkage is rich and consistent but not scale invariant: the measurement unit changes the partition because $r$ does not scale with the data.' : 'With a fraction $\\alpha$ of maximum distance, single linkage is scale invariant and rich but not consistent: moving a cluster away increases $D$, raises $\\alpha D$, and merges untouched clusters.') : th.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${W1}fr) minmax(0, ${W2}fr)`, gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Points after transformation (hollow: original position)" : "Puntos tras la transformación (huecos: posición original)"} />
          </div>
          <svg viewBox={`0 0 ${W1} ${H1}`} width={W1} height={H1} role="img" aria-label={en ? "Ten points in the plane colored by cluster" : "Diez puntos del plano coloreados por cluster"} style={{ display: 'block', maxWidth: '100%' }}>
            {res.edges.map((e, idx) => (
              <line
                key={idx}
                x1={sx(shown.pts[e.i][0])}
                y1={sy(shown.pts[e.i][1])}
                x2={sx(shown.pts[e.j][0])}
                y2={sy(shown.pts[e.j][1])}
                stroke={idx < res.accepted ? CLUSTER_COLORS[res.labels[e.i] % CLUSTER_COLORS.length] : 'var(--ink-3)'}
                strokeWidth={idx < res.accepted ? 2 : 1}
                strokeDasharray={idx < res.accepted ? undefined : '3 3'}
                opacity={idx < res.accepted ? 0.9 : 0.7}
              />
            ))}
            {active
              ? BASE.map((p, i) => <circle key={`g${i}`} cx={sx(p[0])} cy={sy(p[1])} r={3.6} fill="none" stroke="var(--ink-3)" strokeWidth={1} />)
              : null}
            {shown.pts.map((p, i) => (
              <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={4.4} fill={CLUSTER_COLORS[res.labels[i] % CLUSTER_COLORS.length]} stroke="var(--viz-surface)" strokeWidth={1} />
            ))}
            {NAMES.map((nm, g) => {
              const idx = BASE_GROUP.map((b, i) => (b === g ? i : -1)).filter((i) => i >= 0);
              const cx = idx.reduce((a, i) => a + sx(shown.pts[i][0]), 0) / idx.length;
              const top = Math.min(...idx.map((i) => sy(shown.pts[i][1])));
              return (
                <SvgText key={nm} x={cx} y={Math.max(12, top - 10)} anchor="middle" color="var(--ink)" size={12} weight={700}>
                  {nm}
                </SvgText>
              );
            })}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Single-linkage merge heights (logarithmic scale) and stopping rule" : "Alturas de fusión del enlace simple (escala logarítmica) y regla de parada"} />
          </div>
          <svg viewBox={`0 0 ${W2} ${H2}`} width={W2} height={H2} role="img" aria-label={en ? "Single-linkage merge heights and stopping threshold" : "Alturas de fusión del enlace simple y umbral de parada"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {[0.1, 1, 10, 100].map((v) => (
                <g key={v}>
                  <line x1={bm.l} x2={W2 - bm.r} y1={by(v)} y2={by(v)} stroke="var(--viz-grid)" />
                  <text x={bm.l - 5} y={by(v) + 3.8} textAnchor="end" style={TXT}>
                    {String(v)}
                  </text>
                </g>
              ))}
              <line x1={bm.l} x2={W2 - bm.r} y1={H2 - bm.b} y2={H2 - bm.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              <text x={(bm.l + W2 - bm.r) / 2} y={H2 - 5} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
                fusiones, de menor a mayor altura
              </text>
            </g>
            {res.edges.map((e, idx) => (
              <g key={idx}>
                <line x1={bx(idx + 1)} x2={bx(idx + 1)} y1={H2 - bm.b} y2={by(e.w)} stroke={idx < res.accepted ? 'var(--viz-1)' : 'var(--ink-3)'} strokeWidth={2} />
                <circle cx={bx(idx + 1)} cy={by(e.w)} r={4.2} fill={idx < res.accepted ? 'var(--viz-1)' : 'var(--ink-3)'} stroke="var(--viz-surface)" strokeWidth={1} />
              </g>
            ))}
            <line x1={bm.l} x2={W2 - bm.r} y1={by(res.threshold)} y2={by(res.threshold)} stroke="var(--viz-5)" strokeWidth={1.75} strokeDasharray="5 3" />
            <SvgText x={bm.l + 4} y={Math.max(bm.t + 10, by(res.threshold) - 6)} color="var(--viz-5)">
              {thLabel}
            </SvgText>
          </svg>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 10 }}>
        {cards.map((c) => {
          const v = verdict(c.key);
          const col = v.ok === null ? 'var(--viz-grid)' : v.ok ? 'var(--viz-3)' : 'var(--viz-8)';
          return (
            <div key={c.key} style={{ minWidth: 0, border: `1.5px solid ${col}`, borderRadius: 8, padding: '6px 9px', background: 'var(--viz-surface)', fontFamily: 'var(--font-sans)', fontSize: 12, lineHeight: 1.4, color: 'var(--ink)' }}>
              <div style={{ fontWeight: 700 }}>
                {c.title}: <span style={{ color: v.theory ? 'var(--viz-3)' : 'var(--viz-8)' }}>{v.theory ? (en ? 'satisfies it' : 'la cumple') : (en ? 'does not satisfy it' : 'no la cumple')}</span>
              </div>
              <div style={{ color: 'var(--ink-2)', minHeight: '2.8em' }}>
                <RichText text={v.live || ' '} />
              </div>
            </div>
          );
        })}
      </div>
      <Legend
        items={[
          { label: (en ? 'accepted merge (height below threshold)' : 'fusión aceptada (altura por debajo del umbral)'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? 'rejected merge' : 'fusión rechazada'), color: 'var(--ink-3)', kind: 'dot' },
          { label: (en ? 'stopping-rule threshold' : 'umbral de la regla de parada'), color: 'var(--viz-5)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
