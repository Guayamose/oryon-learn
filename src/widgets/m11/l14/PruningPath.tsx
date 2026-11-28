import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useWidth, useNarrow, num, pct, r2, sampleModel, growCART, pruneSequence, exactRisk, treeStats, ETA, SvgText, panelTitle } from './lib';
import { Partition } from './ui';

/*
  Interactivo 5 de m11-l14: la secuencia de poda por coste-complejidad.
  Pregunta: ¿por qué basta una secuencia finita de subárboles anidados para cubrir todos los valores de α?
  Se crece un árbol completo (sin límite de profundidad) sobre 150 puntos del modelo en L. Para cada subárbol T_k de
  la secuencia del eslabón más débil, su coste R(T_k) + α|T_k| es una recta en α; el subárbol óptimo para cada α
  es el de la recta más baja, y la envolvente inferior es cóncava y lineal a trozos. El lector mueve α: ve la
  partición del subárbol óptimo, el eslabón que se podará a continuación (discontinuo) y el error de entrenamiento
  frente al error verdadero, que se calcula de forma exacta con η(x) en una rejilla de 100 × 100.
  Descubre: el árbol completo tiene error de entrenamiento 0 y un error verdadero muy por encima del de Bayes (0.10);
  al subir α el error verdadero baja hasta un mínimo con pocas hojas y después sube cuando la poda se come la
  estructura real.
  Datos: modelo explícito «L» de lib.ts (η = 0.9 dentro de la región, 0.1 fuera), semillas fijas; R(t) = (n_t/n)·Gini(t)
  como scikit-learn.
*/

type SeedKey = '1' | '2' | '3';
const SEEDS: Record<SeedKey, number> = { '1': 21, '2': 22, '3': 23 };

export default function PruningPath({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [seed, setSeed] = useState<SeedKey>('1');
  const [u, setU] = useState(0.12);

  const model = useMemo(() => {
    const pts = sampleModel('L', 150, SEEDS[seed]);
    const nodes = growCART(pts, pts.map((_, i) => i));
    const seq = pruneSequence(nodes);
    const info = seq.map((s) => ({ ...s, train: treeStats(nodes, s.cut).err, risk: exactRisk(nodes, ETA.L, 100, s.cut) }));
    return { pts, nodes, seq: info };
  }, [seed]);

  const { pts, nodes, seq } = model;
  const aRoot = seq[seq.length - 1].alpha;
  const aMax = aRoot * 1.15;
  const alpha = aMax * u * u;
  let k = 0;
  for (let i = 0; i < seq.length; i++) if (seq[i].alpha <= alpha + 1e-15) k = i;
  const cur = seq[k];
  let kBest = 0;
  seq.forEach((s, i) => {
    if (s.risk < seq[kBest].risk - 1e-12) kBest = i;
  });

  const twoCol = w >= 600;
  const P = r2(twoCol ? Math.min(320, w * 0.47) : Math.min(w, 380));
  const RW = twoCol ? r2(w - P - 16) : r2(w);
  const H1 = narrow ? 170 : 185;
  const H2 = narrow ? 140 : 150;
  const m = { l: 38, r: 10, t: 10, b: 22 };
  // eje lineal en α; si el último salto (a la raíz) queda muy lejos, se recorta para no aplastar los α pequeños
  const aPrev = seq.length >= 2 ? seq[seq.length - 2].alpha : aRoot;
  const xMax = Math.min(aMax, Math.max(2.5 * aPrev, 0.2 * aRoot));
  const ax = (a: number) => r2(m.l + Math.min(1, a / xMax) * (RW - m.l - m.r));
  const costMax = 1.3 * Math.min(...seq.map((s) => s.R + xMax * s.leaves));
  // sin recortar el valor: el clipPath recorta el dibujo y las rectas conservan su pendiente
  const cy = (v: number) => r2(H1 - m.b - (v / costMax) * (H1 - m.t - m.b));
  const eMax = Math.max(0.42, ...seq.map((s) => s.risk)) * 1.05;
  const ey = (v: number) => r2(H2 - m.b - (v / eMax) * (H2 - m.t - m.b));

  // envolvente inferior: tramo [α_k, α_{k+1}) de la recta del subárbol k, recortado a [0, xMax]
  const env = seq
    .map((s, i) => ({ a0: s.alpha, a1: Math.min(i + 1 < seq.length ? seq[i + 1].alpha : aMax, xMax), i }))
    .filter((e) => e.a0 <= xMax);
  const stepPath = (vals: number[]) => env.map((e, j) => `${j ? 'L' : 'M'}${ax(e.a0)},${ey(vals[e.i])} L${ax(e.a1)},${ey(vals[e.i])}`).join(' ');

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * xMax);
  const offRight = alpha > xMax + 1e-12;

  const reset = () => {
    setSeed('1');
    setU(0.12);
  };

  const msg =
    k === 0
      ? (en ? `While $\\alpha < \\alpha_1 = ${num(seq[1]?.alpha ?? 0, 4)}$ the full tree wins: ${cur.leaves} leaves, training error ${pct(cur.train, 0)} and true error ${pct(cur.risk, 1)}. Increase $\\alpha$.` : `Mientras $\\alpha < \\alpha_1 = ${num(seq[1]?.alpha ?? 0, 4)}$ gana el árbol completo: ${cur.leaves} hojas, error de entrenamiento ${pct(cur.train, 0)} y error verdadero ${pct(cur.risk, 1)}. Sube $\\alpha$.`)
      : k === kBest
        ? (en ? `This subtree, with ${cur.leaves} leaves, has the sequence’s lowest true error (${pct(cur.risk, 1)}; Bayes error is 10%). Cross-validation tries to find it without knowing $\\eta$.` : `Este subárbol, con ${cur.leaves} hojas, tiene el menor error verdadero de la secuencia (${pct(cur.risk, 1)}; el de Bayes es 10 %). La validación cruzada intenta encontrarlo sin conocer $\\eta$.`)
        : k === seq.length - 1
          ? (en ? 'With large $\\alpha$ only the root remains: the real structure has also been pruned.' : 'Con $\\alpha$ grande solo queda la raíz: se ha podado también la estructura real.')
          : (en ? `The optimal subtree changes only at $\\alpha_k$: between two values the lowest line is the same. Minimum true error is at subtree ${kBest} (${seq[kBest].leaves} leaves, ${pct(seq[kBest].risk, 1)}).` : `El subárbol óptimo cambia solo en los $\\alpha_k$: entre dos de ellos la recta más baja es la misma. El mínimo del error verdadero está en el subárbol ${kBest} (${seq[kBest].leaves} hojas, ${pct(seq[kBest].risk, 1)}).`);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Move $\\alpha$. At top right, each line is the cost of one subtree in the sequence; the lowest wins." : "Mueve $\\alpha$. Arriba a la derecha, cada recta es el coste de un subárbol de la secuencia; la más baja manda."}
      controls={
        <>
          <Slider label={en ? "Penalty $\\alpha$" : "Penalización $\\alpha$"} value={u} min={0} max={1} step={0.005} onChange={setU} format={() => num(alpha, 4)} />
          <Segmented
            label={en ? "Training sample" : "Muestra de entrenamiento"}
            value={seed}
            onChange={setSeed}
            options={[
              { value: '1', label: '1' },
              { value: '2', label: '2' },
              { value: '3', label: '3' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Subtree $T_k$" : "Subárbol $T_k$"} value={`k = ${k} ${en ? 'of' : 'de'} ${seq.length - 1}`} />
          <Readout label={en ? "Optimal from $\\alpha_k$" : "Óptimo desde $\\alpha_k$"} value={num(cur.alpha, 4)} />
          <Readout label={en ? "Leaves $|\\tilde T|$" : "Hojas $|\\tilde T|$"} value={String(cur.leaves)} emphasis />
          <Readout label="$R(T)$ / $R_\alpha(T)$" value={`${num(cur.R, 3)} / ${num(cur.R + alpha * cur.leaves, 3)}`} />
          <Readout label={en ? "Training error" : "Error de entrenamiento"} value={pct(cur.train, 1)} color="var(--ink-2)" />
          <Readout label={en ? "True error (exact)" : "Error verdadero (exacto)"} value={pct(cur.risk, 1)} color="var(--viz-5)" />
          {cur.next >= 0 && <Readout label={en ? "Next weakest link: $g(t)$" : "Próximo eslabón débil: $g(t)$"} value={num(seq[k + 1].alpha, 4)} color="var(--viz-8)" />}
          <Callout tone={k === kBest ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: twoCol ? `${P}px minmax(0, 1fr)` : 'minmax(0, 1fr)', gap: 16, alignItems: 'start', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? "Partition of the optimal subtree for this α" : "Partición del subárbol óptimo para este α"}</div>
          <svg viewBox={`0 0 ${P} ${P}`} width={P} height={P} role="img" aria-label={en ? "Pruned subtree partition" : "Partición del subárbol podado"} style={{ display: 'block', maxWidth: '100%', border: '1px solid var(--viz-grid)', borderRadius: 6 }}>
            <Partition nodes={nodes} pts={pts} W={P} H={P} cut={cur.cut} weak={cur.next} pointR={narrow ? 3 : 3.3} />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Cost $R(T_k) + \\alpha|\\tilde T_k|$ of each subtree: a line with slope $|\\tilde T_k|$" : "Coste $R(T_k) + \\alpha|\\tilde T_k|$ de cada subárbol: una recta de pendiente $|\\tilde T_k|$"} />
          </div>
          <svg viewBox={`0 0 ${RW} ${H1}`} width={RW} height={H1} role="img" aria-label={en ? "Subtree cost lines" : "Rectas de coste de los subárboles"} style={{ display: 'block', maxWidth: '100%' }}>
            <defs>
              <clipPath id="m11l14-prune-clip">
                <rect x={m.l} y={m.t} width={r2(RW - m.l - m.r)} height={r2(H1 - m.t - m.b)} />
              </clipPath>
            </defs>
            <line x1={m.l} x2={RW - m.r} y1={cy(0)} y2={cy(0)} stroke="var(--viz-axis)" strokeWidth={1.2} />
            <g clipPath="url(#m11l14-prune-clip)">
              {seq.map((s, i) => (
                <line key={i} x1={ax(0)} y1={cy(s.R)} x2={ax(xMax)} y2={cy(s.R + xMax * s.leaves)} stroke={i === k ? 'var(--accent)' : 'var(--ink-3)'} strokeWidth={i === k ? 2.4 : 0.9} strokeOpacity={i === k ? 1 : 0.6} />
              ))}
              <polyline
                points={env.flatMap((e) => [`${ax(e.a0)},${cy(seq[e.i].R + e.a0 * seq[e.i].leaves)}`, `${ax(e.a1)},${cy(seq[e.i].R + e.a1 * seq[e.i].leaves)}`]).join(' ')}
                fill="none"
                stroke="var(--ink)"
                strokeWidth={2}
              />
            </g>
            <line x1={ax(alpha)} x2={ax(alpha)} y1={m.t} y2={H1 - m.b} stroke="var(--accent)" strokeWidth={1.2} strokeDasharray="4 3" />
            {offRight && (
              <SvgText x={RW - m.r - 2} y={m.t + 10} anchor="end" size={10.5} color="var(--accent)">
                {`α = ${alpha.toFixed(3)} →`}
              </SvgText>
            )}
            {xTicks.map((v, i) => (
              <SvgText key={v} x={ax(v)} y={H1 - 6} anchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'} size={10} weight={400} color="var(--viz-text)" halo={false}>
                {v === 0 ? '0' : v.toFixed(3)}
              </SvgText>
            ))}
          </svg>
          <div style={{ ...panelTitle, marginTop: 6 }}>{en ? "Training and true error of the optimal subtree" : "Error de entrenamiento y error verdadero del subárbol óptimo"}</div>
          <svg viewBox={`0 0 ${RW} ${H2}`} width={RW} height={H2} role="img" aria-label={en ? "Errors versus alpha" : "Errores frente a alfa"} style={{ display: 'block', maxWidth: '100%' }}>
            {[0, 0.1, 0.2, 0.3, 0.4].filter((v) => v <= eMax).map((v) => (
              <g key={v}>
                <line x1={m.l} x2={RW - m.r} y1={ey(v)} y2={ey(v)} stroke="var(--viz-grid)" />
                <SvgText x={m.l - 5} y={ey(v) + 4} anchor="end" size={10} weight={400} color="var(--viz-text)" halo={false}>
                  {`${Math.round(v * 100)} %`}
                </SvgText>
              </g>
            ))}
            <line x1={m.l} x2={RW - m.r} y1={ey(0.1)} y2={ey(0.1)} stroke="var(--ink-2)" strokeDasharray="2 3" />
            <path d={stepPath(seq.map((s) => s.train))} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="5 3" />
            <path d={stepPath(seq.map((s) => s.risk))} fill="none" stroke="var(--viz-5)" strokeWidth={2.2} />
            <line x1={ax(alpha)} x2={ax(alpha)} y1={m.t} y2={H2 - m.b} stroke="var(--accent)" strokeWidth={1.2} strokeDasharray="4 3" />
            {seq[kBest].alpha <= xMax && <circle cx={ax(seq[kBest].alpha)} cy={ey(seq[kBest].risk)} r={4} fill="var(--viz-5)" />}
            {xTicks.map((v, i) => (
              <SvgText key={v} x={ax(v)} y={H2 - 6} anchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'} size={10} weight={400} color="var(--viz-text)" halo={false}>
                {v === 0 ? '0' : v.toFixed(3)}
              </SvgText>
            ))}
          </svg>
          <Legend
            items={[
              { label: en ? "optimal subtree and its line" : "subárbol óptimo y su recta", color: 'var(--accent)', kind: 'line' },
              { label: en ? "lower envelope" : "envolvente inferior", color: 'var(--ink)', kind: 'line' },
              { label: en ? "true error" : "error verdadero", color: 'var(--viz-5)', kind: 'line' },
              { label: en ? "training" : "entrenamiento", color: 'var(--ink-2)', kind: 'dash' },
              { label: en ? "next weakest link" : "próximo eslabón débil", color: 'var(--viz-8)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
