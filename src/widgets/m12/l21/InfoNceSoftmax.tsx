import { useState } from 'react';
import { Widget, Plot, Arrow, Draggable, Parametric, Segment, Slider, Toggle, Readout, Callout, RichText, Legend, ROLE, type Vec2 } from '@/widgets/kit';
import { useNarrow, useWidth, num, panelTitle, SvgText, p2 } from './lib';

/*
  Interactivo «InfoNCE como clasificación» de m12-l21.
  Pregunta: ¿cómo reparte InfoNCE la fuerza entre los negativos y qué papel juega la temperatura?
  Un ancla z_a, un positivo z⁺ y 6 negativos (N = 7 candidatos). Logits s_j = ⟨z_a, z_j⟩/τ; pesos w = softmax(s);
  pérdida L = −log w⁺. Gradientes exactos: ∂L/∂z_a = (Σ_j w_j z_j − z⁺)/τ, ∂L/∂z⁺ = −(1 − w⁺) z_a/τ,
  ∂L/∂z_j = w_j z_a/τ para cada negativo. Las flechas son −∂L/∂z (la dirección de descenso); con los vectores
  normalizados se proyectan sobre la tangente a la circunferencia. Su longitud es relativa a la mayor de todas.
*/

const NNEG = 6;
const INIT = {
  a: 0.35,
  p: 0.95,
  negs: [0.12, 1.9, 2.6, 3.4, 4.3, 5.3],
};
const dir = (t: number): Vec2 => [Math.cos(t), Math.sin(t)];
const dot = (u: Vec2, v: Vec2) => u[0] * v[0] + u[1] * v[1];

export default function InfoNceSoftmax({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(520, 260);
  const [za, setZa] = useState<Vec2>(dir(INIT.a));
  const [zp, setZp] = useState<Vec2>(dir(INIT.p));
  const [zn, setZn] = useState<Vec2[]>(INIT.negs.map(dir));
  const [lt, setLt] = useState(Math.log10(0.2));
  const [normed, setNormed] = useState(true);
  const tau = 10 ** lt;

  const project = (v: Vec2): Vec2 => {
    const r = Math.hypot(v[0], v[1]) || 1;
    if (normed) return [v[0] / r, v[1] / r];
    const rr = Math.min(1.35, Math.max(0.25, r));
    return [(v[0] / r) * rr, (v[1] / r) * rr];
  };

  // logits y softmax (estable)
  const cands: Vec2[] = [zp, ...zn];
  const s = cands.map((z) => dot(za, z) / tau);
  const mx = Math.max(...s);
  const e = s.map((v) => Math.exp(v - mx));
  const se = e.reduce((p, q) => p + q, 0);
  const wts = e.map((v) => v / se);
  const loss = -(s[0] - mx - Math.log(se));
  const N = NNEG + 1;
  const negW = wts.slice(1);
  const negSum = negW.reduce((p, q) => p + q, 0);
  const effNeg = negSum > 0 ? negSum ** 2 / negW.reduce((p, q) => p + q * q, 0) : 0;
  const hardShare = negSum > 0 ? Math.max(...negW) / negSum : 0;

  // gradientes de L y dirección de descenso
  const mean: Vec2 = cands.reduce<Vec2>((acc, z, j) => [acc[0] + wts[j] * z[0], acc[1] + wts[j] * z[1]], [0, 0]);
  const gA: Vec2 = [(mean[0] - zp[0]) / tau, (mean[1] - zp[1]) / tau];
  const gP: Vec2 = [(-(1 - wts[0]) * za[0]) / tau, (-(1 - wts[0]) * za[1]) / tau];
  const gN: Vec2[] = negW.map((wj) => [(wj * za[0]) / tau, (wj * za[1]) / tau]);
  const descent = (g: Vec2, z: Vec2): Vec2 => {
    let d: Vec2 = [-g[0], -g[1]];
    if (normed) {
      const r2z = dot(z, z) || 1;
      const k = dot(d, z) / r2z;
      d = [d[0] - k * z[0], d[1] - k * z[1]];
    }
    return d;
  };
  const dA = descent(gA, za);
  const dP = descent(gP, zp);
  const dN = gN.map((g, j) => descent(g, zn[j]));
  const norms = [dA, dP, ...dN].map((d) => Math.hypot(d[0], d[1]));
  const big = Math.max(...norms, 1e-12);
  const L0 = 0.5;
  const tip = (z: Vec2, d: Vec2): Vec2 => [z[0] + (d[0] / big) * L0, z[1] + (d[1] / big) * L0];
  const show = (d: Vec2) => Math.hypot(d[0], d[1]) / big > 0.04;

  const reset = () => {
    setZa(dir(INIT.a));
    setZp(dir(INIT.p));
    setZn(INIT.negs.map(dir));
    setLt(Math.log10(0.2));
    setNormed(true);
  };

  // barras de la softmax
  const W = Math.max(240, w);
  const H = narrow ? 120 : 130;
  const padB = 22;
  const padT = 18;
  const bw = W / N;
  const colors = ['var(--viz-3)', ...Array(NNEG).fill('var(--viz-8)')];
  const plotH = narrow ? 300 : 360;

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag the anchor, positive and negatives around the circle and change temperature. Arrows show where the gradient pushes each point." : "Arrastra el ancla, el positivo y los negativos por la circunferencia y mueve la temperatura. Las flechas muestran hacia dónde empuja el gradiente a cada punto."}
      controls={
        <>
          <Slider label={en ? "Temperature $\\tau$" : "Temperatura $\\tau$"} value={lt} min={Math.log10(0.03)} max={Math.log10(3)} step={0.01} onChange={setLt} format={(v) => num(10 ** v, 3)} />
          <Toggle label={en ? "Normalize vectors (cosine)" : "Normalizar los vectores (coseno)"} checked={normed} onChange={(v) => {
            setNormed(v);
            if (v) {
              setZa(dir(Math.atan2(za[1], za[0])));
              setZp(dir(Math.atan2(zp[1], zp[0])));
              setZn(zn.map((z) => dir(Math.atan2(z[1], z[0]))));
            }
          }} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Loss $\\mathcal{L} = -\\log w^+$" : "Pérdida $\\mathcal{L} = -\\log w^+$"} value={num(loss, 3)} emphasis />
          <Readout label="$\log N - \mathcal{L}$" value={`${num(Math.log(N) - loss, 3)}  (${en ? 'max.' : 'máx.'} ${num(Math.log(N), 3)})`} />
          <Readout label={en ? "Positive weight $w^+$" : "Peso del positivo $w^+$"} value={num(wts[0], 3)} />
          <Readout label={en ? "Hardest negative share" : "Parte del negativo más difícil"} value={num(hardShare, 3)} />
          <Readout label={en ? "Effective negatives" : "Negativos efectivos"} value={`${num(effNeg, 2)} ${en ? 'of' : 'de'} ${NNEG}`} />
          <Readout label={en ? "Force on the anchor $\\|\\nabla_{z_a}\\mathcal{L}\\|$" : "Fuerza sobre el ancla $\\|\\nabla_{z_a}\\mathcal{L}\\|$"} value={num(Math.hypot(gA[0], gA[1]), 3)} />
          {!normed && (
            <Callout tone="warn">
              <RichText text={(en ? `Without normalization, $\\|z_a\\| = ${num(Math.hypot(za[0], za[1]), 2)}$ acts as a temperature divisor: lengthen the anchor and all logits scale together. Loss can decrease simply by inflating norms.` : `Sin normalizar, $\\|z_a\\| = ${num(Math.hypot(za[0], za[1]), 2)}$ actúa como un divisor de la temperatura: alarga el ancla y todos los logits se escalan a la vez. La pérdida puede bajar solo inflando normas.`)} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <Plot x={[-1.5, 1.5]} y={[-1.5, 1.5]} height={plotH} grid={false} axes={false} ticks={false} ariaLabel={en ? "Anchor, positive and negatives on the unit circle with gradient forces" : "Ancla, positivo y negativos sobre la circunferencia unidad con las fuerzas del gradiente"}>
          <Parametric f={(t) => dir(t)} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1.25} opacity={0.6} />
          <Segment from={[0, 0]} to={za} color={ROLE.u} width={1} dashed opacity={0.5} />
          {show(dA) && <Arrow from={za} to={tip(za, dA)} color={ROLE.u} width={2.5} opacity={0.8} />}
          {show(dP) && <Arrow from={zp} to={tip(zp, dP)} color="var(--viz-3)" width={2.5} opacity={0.8} />}
          {dN.map((d, j) => (show(d) ? <Arrow key={j} from={zn[j]} to={tip(zn[j], d)} color="var(--viz-8)" width={2.25} opacity={0.8} /> : null))}
          {zn.map((z, j) => (
            <Draggable
              key={j}
              value={z}
              onChange={(v) => setZn((prev) => prev.map((q, k) => (k === j ? project(v) : q)))}
              color="var(--viz-8)"
              r={6}
              label={`${j + 1}`}
              labelOffset={[z[0] >= 0 ? 9 : -18, z[1] >= 0 ? -9 : 18]}
              constrain={project}
              name={`${en ? 'negative' : 'negativo'} ${j + 1}`}
            />
          ))}
          <Draggable value={zp} onChange={(v) => setZp(project(v))} color="var(--viz-3)" r={7} label="z^{+}" labelOffset={[zp[0] >= 0 ? 10 : -30, zp[1] >= 0 ? -10 : 20]} constrain={project} name={en ? "positive" : "positivo"} />
          <Draggable value={za} onChange={(v) => setZa(project(v))} color={ROLE.u} r={8} label="z_a" labelOffset={[za[0] >= 0 ? 12 : -30, za[1] >= 0 ? -10 : 20]} constrain={project} name={en ? "anchor" : "ancla"} />
        </Plot>
        <Legend
          items={[
            { label: (en ? "anchor $z_a$" : 'ancla $z_a$'), color: ROLE.u, kind: 'dot' },
            { label: (en ? "positive $z^+$" : 'positivo $z^+$'), color: 'var(--viz-3)', kind: 'dot' },
            { label: (en ? "negatives" : 'negativos'), color: 'var(--viz-8)', kind: 'dot' },
            { label: (en ? 'descent direction $-\\nabla\\mathcal{L}$' : 'dirección de descenso $-\\nabla\\mathcal{L}$'), color: 'var(--ink-2)', kind: 'arrow' },
          ]}
        />
        <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
          <RichText text={en ? "Softmax weights $w_j = e^{s_j}/\\sum_k e^{s_k}$ (the positive and the 6 negatives)" : "Pesos de la softmax $w_j = e^{s_j}/\\sum_k e^{s_k}$ (el positivo y los 6 negativos)"} />
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={en ? "Softmax weights for each candidate" : "Pesos de la softmax de cada candidato"} style={{ display: 'block', maxWidth: '100%' }}>
          <line x1={0} x2={W} y1={H - padB} y2={H - padB} stroke="var(--viz-axis)" />
          {wts.map((v, j) => {
            const hh = p2(v * (H - padB - padT));
            const x = p2(j * bw + bw * 0.18);
            return (
              <g key={j}>
                <rect x={x} y={p2(H - padB - hh)} width={p2(bw * 0.64)} height={hh} fill={colors[j]} opacity={0.85} rx={2} />
                <SvgText x={j * bw + bw / 2} y={H - padB - hh - 4} anchor="middle" size={10} weight={500}>
                  {num(v, 2)}
                </SvgText>
                <SvgText x={j * bw + bw / 2} y={H - 6} anchor="middle" size={11} color={colors[j]}>
                  {j === 0 ? '+' : String(j)}
                </SvgText>
              </g>
            );
          })}
        </svg>
      </div>
    </Widget>
  );
}
