import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  DraggableVector,
  Draggable,
  PointMark,
  Arrow,
  Slider,
  Segmented,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  ControlGroup,
  useThemeTokens,
  useNarrow,
  num,
  rng,
} from '@/widgets/kit';
import { softmax, parseColor, type Pt } from './lib';
import { RgbImage } from './ui';

/*
  Interactivo 4 de m11-l06: regiones de decisión softmax.
  Pregunta: ¿qué determina las regiones y las probabilidades de una regresión softmax, y qué parte de los
  parámetros no determina nada?
  Logits zₖ = s·((wₖ + c)ᵀx + bₖ). Cada píxel mezcla los colores de las clases con pesos pₖ = softmax(z)ₖ.
  Los wₖ se arrastran; c es un vector común que se suma a todos (asa gris): las probabilidades no cambian porque
  softmax es invariante a sumar la misma cantidad cᵀx a todos los logits. Las fronteras solo dependen de wₖ − wⱼ.
  Datos: K grupos gaussianos N(μₖ, 0.6² I), 12 puntos por clase con rng(5). «Ajustar» minimiza la entropía cruzada
  media + (0.005/2)Σ‖wₖ‖² por descenso por gradiente (3000 pasos); el mínimo penalizado cumple Σₖ wₖ = 0.
*/

const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
const CIDX = [0, 1, 2, 6];
const CENTERS: Record<3 | 4, Pt[]> = {
  3: [
    [2, 0.3],
    [-1.2, 1.7],
    [-1, -1.8],
  ],
  4: [
    [1.8, 1.6],
    [-1.8, 1.6],
    [-1.8, -1.6],
    [1.8, -1.6],
  ],
};
const MU = 0.005;
const C_INIT: Pt = [1.1, -0.7]; // estado inicial con un desplazamiento común ya aplicado

function makeData(K: 3 | 4) {
  const r = rng(5);
  const X: Pt[] = [];
  const y: number[] = [];
  for (let k = 0; k < K; k++)
    for (let i = 0; i < 12; i++) {
      X.push([CENTERS[K][k][0] + 0.6 * r.normal(), CENTERS[K][k][1] + 0.6 * r.normal()]);
      y.push(k);
    }
  return { X, y };
}

function fit(X: Pt[], y: number[], K: number) {
  const n = X.length;
  const W: Pt[] = Array.from({ length: K }, () => [0, 0] as Pt);
  const b = new Array(K).fill(0);
  const eta = 0.5;
  for (let it = 0; it < 3000; it++) {
    const gW = Array.from({ length: K }, () => [0, 0]);
    const gb = new Array(K).fill(0);
    for (let i = 0; i < n; i++) {
      const p = softmax(W.map((w, k) => w[0] * X[i][0] + w[1] * X[i][1] + b[k]));
      for (let k = 0; k < K; k++) {
        const r = (p[k] - (y[i] === k ? 1 : 0)) / n;
        gW[k][0] += r * X[i][0];
        gW[k][1] += r * X[i][1];
        gb[k] += r;
      }
    }
    for (let k = 0; k < K; k++) {
      W[k] = [W[k][0] - eta * (gW[k][0] + MU * W[k][0]), W[k][1] - eta * (gW[k][1] + MU * W[k][1])];
      b[k] -= eta * gb[k];
    }
  }
  const bm = b.reduce((a, v) => a + v, 0) / K; // los b no se penalizan: se centran (no cambia nada)
  return { W: W.map((w) => [Math.round(w[0] * 100) / 100, Math.round(w[1] * 100) / 100] as Pt), b: b.map((v) => Math.round((v - bm) * 100) / 100) };
}

const FITS = { 3: fit(makeData(3).X, makeData(3).y, 3), 4: fit(makeData(4).X, makeData(4).y, 4) };

export default function SoftmaxRegions({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const narrow = useNarrow();
  const [K, setK] = useState<3 | 4>(3);
  const [W, setW] = useState<Pt[]>(FITS[3].W);
  const [b, setB] = useState<number[]>(FITS[3].b);
  const [c, setC] = useState<Pt>(C_INIT);
  const [s, setS] = useState(1);
  const [probe, setProbe] = useState<Pt>([0.4, 0.2]);

  const data = useMemo(() => makeData(K), [K]);
  const Weff = W.map((w) => [w[0] + c[0], w[1] + c[1]] as Pt);
  const probs = (x: Pt) => softmax(Weff.map((w, k) => s * (w[0] * x[0] + w[1] * x[1] + b[k])));
  const pProbe = probs(probe);
  let nll = 0;
  let correct = 0;
  data.X.forEach((x, i) => {
    const p = probs(x);
    nll -= Math.log(Math.max(p[data.y[i]], 1e-300));
    if (p.indexOf(Math.max(...p)) === data.y[i]) correct++;
  });
  nll /= data.X.length;
  const sumW: Pt = Weff.reduce((a, w) => [a[0] + w[0], a[1] + w[1]] as Pt, [0, 0] as Pt);
  const d12: Pt = [Weff[0][0] - Weff[1][0], Weff[0][1] - Weff[1][1]];

  const rgbs = CIDX.slice(0, K).map((i) => parseColor(t.viz[i]));
  const bg = parseColor(t.surface);
  const alpha = 0.5;
  const rgbAt = (x: number, y: number): [number, number, number] => {
    const p = probs([x, y]);
    const mix = [0, 1, 2].map((ch) => p.reduce((a, pk, k) => a + pk * rgbs[k][ch], 0));
    return [0, 1, 2].map((ch) => Math.round(bg[ch] * (1 - alpha) + mix[ch] * alpha)) as [number, number, number];
  };
  const depKey = `${t.theme}|${K}|${s}|${Weff.flat().join(',')}|${b.join(',')}|${t.viz.join()}`;

  const switchK = (k: 3 | 4) => {
    setK(k);
    setW(FITS[k].W);
    setB(FITS[k].b);
    setC([0, 0]);
  };
  const R = 3.6;
  const cMoved = Math.hypot(...c) > 0.05;

  return (
    <Widget
      onReset={() => {
        switchK(3);
        setC(C_INIT);
        setS(1);
        setProbe([0.4, 0.2]);
      }}
      hint={en ? "Drag the tips of $\\vb{w}_k$ and the test point. Then drag the gray $\\vb{c}$ handle, adding the same vector to all." : "Arrastra las puntas de los $\\vb{w}_k$ y el punto de prueba. Después arrastra el asa gris $\\vb{c}$, que suma el mismo vector a todos."}
      controls={
        <>
          <Segmented
            label={en ? "Classes" : "Clases"}
            value={String(K) as '3' | '4'}
            options={[
              { value: '3', label: 'K = 3' },
              { value: '4', label: 'K = 4' },
            ]}
            onChange={(v) => switchK(Number(v) as 3 | 4)}
          />
          <Slider label={en ? "Logit scale $s$" : "Escala de los logits $s$"} value={s} min={0.2} max={5} step={0.05} onChange={setS} />
          <ControlGroup title={en ? "Intercepts" : "Términos independientes"}>
            {b.map((v, k) => (
              <Slider key={k} label={`$b_${k + 1}$`} value={v} min={-4} max={4} step={0.05} color={COLORS[k]} onChange={(nv) => setB(b.map((u, j) => (j === k ? nv : u)))} />
            ))}
          </ControlGroup>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button variant="primary" onClick={() => { setW(FITS[K].W); setB(FITS[K].b); setC([0, 0]); setS(1); }}>
              {en ? 'Fit' : 'Ajustar'}
            </Button>
            <Button onClick={() => setC([0, 0])}>{en ? 'Remove c' : 'Quitar c'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          {pProbe.map((p, k) => (
            <Readout key={k} label={`$p_${k + 1}(\\vb{x})$`} value={num(p, 3)} color={COLORS[k]} emphasis={k === pProbe.indexOf(Math.max(...pProbe))} />
          ))}
          <Readout label={en ? "Mean cross-entropy" : "Entropía cruzada media"} value={num(nll, 4)} />
          <Readout label={en ? "Correct" : "Aciertos"} value={`${correct} / ${data.X.length}`} />
          <Readout label="$\vb{c}$" value={`(${num(c[0], 2)}, ${num(c[1], 2)})`} />
          <Readout label="$\sum_k \vb{w}_k$" value={`(${num(sumW[0], 2)}, ${num(sumW[1], 2)})`} />
          <Readout label="$\vb{w}_1 - \vb{w}_2$" value={`(${num(d12[0], 2)}, ${num(d12[1], 2)})`} />
          <Callout tone={cMoved ? 'good' : 'info'}>
            <RichText
              text={
                cMoved
                  ? (en ? 'All $\\vb{w}_k$ have the common vector $\\vb{c}$, added, but probabilities, loss and regions are the same as with $\\vb{c} = \\vb{0}$ (press “Remove c” or drag the handle): only differences matter $\\vb{w}_k - \\vb{w}_j$.' : (en ? 'Todos los $\\vb{w}_k$ llevan sumado el common vector $\\vb{c}$, pero las probabilidades, la pérdida y las regiones son las mismas que con $\\vb{c} = \\vb{0}$ (pulsa «Quitar c» o arrastra el asa): solo cuentan las diferencias $\\vb{w}_k - \\vb{w}_j$.' : 'Todos los $\\vb{w}_k$ llevan sumado el vector común $\\vb{c}$, pero las probabilidades, la pérdida y las regiones son las mismas que con $\\vb{c} = \\vb{0}$ (pulsa «Quitar c» o arrastra el asa): solo cuentan las diferencias $\\vb{w}_k - \\vb{w}_j$.'))
                  : (en ? 'With fitted weights (L2 penalty) $\\sum_k \\vb{w}_k = \\vb{0}$: the penalty chooses a representative of each class of equivalent parameters.' : 'Con los pesos ajustados (penalización L2) $\\sum_k \\vb{w}_k = \\vb{0}$: la penalización elige un representante de cada clase de parámetros equivalentes.')
              }
            />
          </Callout>
        </>
      }
    >
      <Plot x={[-R, R]} y={[-R, R]} grid="major" xStep={1} yStep={1} height={narrow ? 330 : 420} ariaLabel={en ? "Softmax decision regions colored by probability and class weight vectors" : "Plano con las regiones de decisión de una regresión softmax coloreadas por probabilidad y los vectores de pesos de cada clase"}>
        <RgbImage rgbAt={rgbAt} depKey={depKey} resolution={narrow ? 90 : 120} />
        {data.X.map((x, i) => (
          <PointMark key={i} at={x} color={COLORS[data.y[i]]} r={4} />
        ))}
        {Weff.map((w, k) => (
          <DraggableVector
            key={k}
            value={w}
            onChange={(v) => setW(W.map((u, j) => (j === k ? ([Math.round((v[0] - c[0]) * 100) / 100, Math.round((v[1] - c[1]) * 100) / 100] as Pt) : u)))}
            color={COLORS[k]}
            label={`\\vb{w}_${k + 1}`}
            name={`${en ? 'class weights' : 'pesos de la clase'} ${k + 1}`}
          />
        ))}
        {cMoved && <Arrow to={c} color="var(--ink-3)" width={1.6} />}
        <Draggable value={c} onChange={(v) => setC([Math.round(v[0] * 100) / 100, Math.round(v[1] * 100) / 100])} color="var(--ink-3)" r={6} label="\vb{c}" labelOffset={[8, 14]} name={en ? "common vector c" : "vector común c"} />
        <Draggable value={probe} onChange={(v) => setProbe([Math.round(v[0] * 100) / 100, Math.round(v[1] * 100) / 100])} color="var(--ink)" r={5} label="\vb{x}" labelOffset={[8, -14]} name={en ? "test point" : "punto de prueba"} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            ...Array.from({ length: K }, (_, k) => ({ label: `${en ? 'class' : 'clase'} ${k + 1} ${en ? 'and' : 'y'} $\\vb{w}_${k + 1}$`, color: COLORS[k], kind: 'arrow' as const })),
            { label: 'vector común $\\vb{c}$', color: 'var(--ink-3)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
