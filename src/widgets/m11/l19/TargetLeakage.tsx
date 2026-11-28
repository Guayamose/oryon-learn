import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, LineChart } from '@/widgets/kit';
import { useNarrow, useWidth, num, pct, rng, sigmoid, logLoss, quantileThresholds, binOf, fitGbdt, Frame, SvgText, scaleOf, linearTicks, panelTitle } from './lib';

/*
  Interactivo 4 de m11-l19: fuga de la etiqueta en los target statistics y su remedio.
  Pregunta: ¿por qué un target encoding ingenuo hace que una categórica sin ninguna relación con y parezca la variable
  más predictiva, y qué arreglan el cross-fitting y los estadísticos ordenados?
  Modelo explícito (descrito en el pie): 1000 filas de entrenamiento y 2000 de prueba; x ~ N(0, 1); una categórica c
  con K niveles equiprobables y SIN efecto; y ~ Bern(σ(1.2 x − 0.3)). La categórica se codifica con
  (Σ y + a p) / (n_c + a), p = media de y en entrenamiento, calculado sobre: todas las filas (ingenuo), todas menos
  la propia (leave-one-out), los otros 4 pliegues (cross-fitting) o las filas anteriores en una permutación aleatoria
  (ordenado, como CatBoost). En prueba siempre se usan todas las filas de entrenamiento. Sobre (x, TS) se entrena un
  GBDT logístico por histogramas (32 cubos, 40 árboles de profundidad 3, η = 0.2, λ = 1, 5 filas por hoja) y se
  miden la pérdida logística en entrenamiento y prueba y la parte de la ganancia total que se lleva la categórica.
*/

type Enc = 'naive' | 'loo' | 'cv' | 'ordered';
const N = 1000;
const NT = 2000;
const ROUNDS = 40;
const C_TS = 'var(--viz-5)';
const C_X = 'var(--viz-1)';
const C_TR = 'var(--viz-2)';
const C_TE = 'var(--viz-3)';
const KS = [10, 30, 100, 300, 1000];

function makeData(K: number) {
  const r = rng(19);
  const gen = (m: number) => {
    const x: number[] = [];
    const c: number[] = [];
    const y: number[] = [];
    const pt: number[] = [];
    for (let i = 0; i < m; i++) {
      const xi = r.normal();
      const ci = Math.min(K - 1, Math.floor(r.uniform() * K));
      const p = sigmoid(1.2 * xi - 0.3);
      x.push(xi);
      c.push(ci);
      pt.push(p);
      y.push(r.uniform() < p ? 1 : 0);
    }
    return { x, c, y, pt };
  };
  const tr = gen(N);
  const te = gen(NT);
  const perm = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(r.uniform() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const fold = perm.map((_, i) => i % 5);
  const foldOf = new Array(N);
  perm.forEach((row, i) => (foldOf[row] = fold[i]));
  return { tr, te, perm, foldOf };
}

function encode(enc: Enc, K: number, a: number, D: ReturnType<typeof makeData>) {
  const { tr, te, perm, foldOf } = D;
  const p = tr.y.reduce((s, v) => s + v, 0) / N;
  const S = new Float64Array(K);
  const M = new Float64Array(K);
  for (let i = 0; i < N; i++) {
    S[tr.c[i]] += tr.y[i];
    M[tr.c[i]] += 1;
  }
  const ts = (s: number, m: number) => (m + a > 0 ? (s + a * p) / (m + a) : p);
  const test = te.c.map((c) => ts(S[c], M[c]));
  let train: number[];
  if (enc === 'naive') train = tr.c.map((c) => ts(S[c], M[c]));
  else if (enc === 'loo') train = tr.c.map((c, i) => ts(S[c] - tr.y[i], M[c] - 1));
  else if (enc === 'cv') {
    const Sf = Array.from({ length: 5 }, () => new Float64Array(K));
    const Mf = Array.from({ length: 5 }, () => new Float64Array(K));
    for (let i = 0; i < N; i++) {
      Sf[foldOf[i]][tr.c[i]] += tr.y[i];
      Mf[foldOf[i]][tr.c[i]] += 1;
    }
    train = tr.c.map((c, i) => ts(S[c] - Sf[foldOf[i]][c], M[c] - Mf[foldOf[i]][c]));
  } else {
    train = new Array(N);
    const s = new Float64Array(K);
    const m = new Float64Array(K);
    for (const i of perm) {
      const c = tr.c[i];
      train[i] = ts(s[c], m[c]);
      s[c] += tr.y[i];
      m[c] += 1;
    }
  }
  return { train, test };
}

export default function TargetLeakage({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, wpx] = useWidth<HTMLDivElement>(620, 260);
  const [enc, setEnc] = useState<Enc>('naive');
  const [kIdx, setKIdx] = useState(3);
  const [a, setA] = useState(1);
  const K = KS[kIdx];

  const D = useMemo(() => makeData(K), [K]);
  const bayes = useMemo(() => D.te.y.reduce((s, y, i) => s + logLoss(y, Math.log(D.te.pt[i] / (1 - D.te.pt[i]))), 0) / NT, [D]);
  const res = useMemo(() => {
    const { train, test } = encode(enc, K, a, D);
    const thrX = quantileThresholds(D.tr.x, 32);
    const thrT = quantileThresholds(train, 32);
    const bins = [D.tr.x.map((v) => binOf(thrX, v)), train.map((v) => binOf(thrT, v))];
    const tbins = [D.te.x.map((v) => binOf(thrX, v)), test.map((v) => binOf(thrT, v))];
    const fit = fitGbdt(bins, [thrX.length + 1, thrT.length + 1], D.tr.y, tbins, D.te.y, { rounds: ROUNDS, eta: 0.2, depth: 3, lam: 1, minLeaf: 5 });
    const tot = fit.importance[0] + fit.importance[1];
    return { train, test, fit, share: tot > 0 ? fit.importance[1] / tot : 0 };
  }, [enc, K, a, D]);

  const trL = res.fit.trainLoss[ROUNDS];
  const teL = res.fit.testLoss[ROUNDS];
  const leak = res.share > 0.5 || teL - trL > 0.15;

  // franja: TS de 300 filas de entrenamiento (arriba, por etiqueta) y de 300 de prueba (abajo)
  const W = Math.max(260, narrow ? wpx : Math.min(wpx, 560));
  const H = 196;
  const mg = { l: 54, r: 12, t: 22, b: 30 };
  const allTs = [...res.train, ...res.test];
  const lo = Math.min(...allTs);
  const hi = Math.max(...allTs);
  const pad = (hi - lo) * 0.04 + 1e-3;
  const sx = scaleOf(lo - pad, hi + pad, mg.l, W - mg.r);
  const rows = [
    { label: en ? "train, y = 1" : "entr., y = 1", y: 46, data: 'train', lab: 1 },
    { label: en ? "train, y = 0" : "entr., y = 0", y: 78, data: 'train', lab: 0 },
    { label: en ? "test, y = 1" : "prueba, y = 1", y: 128, data: 'test', lab: 1 },
    { label: en ? "test, y = 0" : "prueba, y = 0", y: 158, data: 'test', lab: 0 },
  ] as const;
  const jit = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 600 }, () => (r.uniform() - 0.5) * 22);
  }, []);

  const perLevel = N / K;
  const filas = perLevel < 1.5 ? 'una fila' : `unas ${num(perLevel, 0)} filas`;
  const msg = (() => {
    if (enc === 'naive')
      return leak
        ? (en ? `Each row’s TS includes its own label with weight $1/(n_c + a) \\approx ${num(1 / (perLevel + a), 2)}$ in the mean. With ${perLevel < 1.5 ? "one row" : `about ${num(perLevel, 0)} rows`} per level, training rows with $y = 1$ shift right but test rows do not: the model attributes ${pct(res.share, 0)} of gain to pure noise.` : `La TS de cada fila incluye su propia etiqueta, con un peso $1/(n_c + a) \\approx ${num(1 / (perLevel + a), 2)}$ en su media. Con ${filas} por nivel, las filas de entrenamiento con $y = 1$ quedan desplazadas a la derecha y en prueba no: el modelo da a una variable que es puro ruido el ${pct(res.share, 0)} de la ganancia.`)
        : (en ? `Each row’s TS includes its label, but with ${perLevel < 1.5 ? "one row" : `about ${num(perLevel, 0)} rows`} per level its weight is only $1/(n_c + a) \\approx ${num(1 / (perLevel + a), 3)}$: leakage exists but is barely visible. Increase $K$ to see it grow.` : `La TS de cada fila incluye su propia etiqueta, pero con ${filas} por nivel su peso en la media es solo $1/(n_c + a) \\approx ${num(1 / (perLevel + a), 3)}$: la fuga existe y apenas se nota. Sube $K$ y mira cómo crece.`);
    if (enc === 'loo')
      return leak
        ? (en ? 'Leave-one-out removes the row’s label, but TS for a frequent level is lower when $y = 1$ than when $y = 0$: $(n_+ - y_k + ap)/(n - 1 + a)$. Within each level the value reveals the label, and 32 bins let the tree separate levels one by one.' : 'Leave-one-out quita la propia etiqueta, pero la TS de un nivel frecuente vale menos cuando $y = 1$ que cuando $y = 0$: $(n_+ - y_k + ap)/(n - 1 + a)$. Dentro de cada nivel, el valor delata la etiqueta, y con 32 cubos el árbol puede separar los niveles uno a uno.')
        : (en ? `With ${perLevel < 1.5 ? "one row" : `about ${num(perLevel, 0)} rows`} per level, leave-one-out leaks much less: the tree cannot isolate each level to read its $1/(n_c - 1 + a)$ shift. The categorical feature gets ${pct(res.share, 0)} of gain. Lower $K$ to 10 to see leakage.` : `Con ${filas} por nivel, leave-one-out fuga mucho menos: el árbol ya no puede aislar cada nivel y leer en él el desplazamiento de $1/(n_c - 1 + a)$. La categórica se lleva el ${pct(res.share, 0)} de la ganancia. Baja $K$ a 10 y verás la fuga.`);
    if (enc === 'cv')
      return (en ? `Cross-fitting computes each row’s TS from the other four folds, without seeing its label. The categorical feature gets ${pct(res.share, 0)} of gain, as any noise feature might, and test loss stays near Bayes.` : `Cross-fitting: la TS de cada fila se calcula con los otros cuatro pliegues y no ve su etiqueta. La categórica se queda con el ${pct(res.share, 0)} de la ganancia, lo que puede ganar cualquier variable de ruido, y la pérdida de prueba queda cerca de la de Bayes.`);
    return (en ? `Ordered encoding uses only labels of earlier rows in a random permutation, so it never sees its own label (the paper’s P1 property) and uses all data. The categorical feature gets ${pct(res.share, 0)} of gain.` : `Ordenada: cada fila solo usa las etiquetas de las filas anteriores en una permutación aleatoria, así que no ve la suya (la propiedad P1 del artículo) y se usan todos los datos. La categórica se queda con el ${pct(res.share, 0)} de la ganancia.`);
  })();

  const ser = (arr: number[]) => arr.map((v, i) => [i, v] as [number, number]);
  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setEnc('naive');
        setKIdx(3);
        setA(1);
      }}
      hint={en ? "Change encoding and inspect the strip and curves. Try leave-one-out with K = 10 and K = 1000." : "Cambia de codificación y mira la franja y las curvas. Prueba leave-one-out con K = 10 y con K = 1000."}
      controls={
        <>
          <Segmented
            label={en ? "Categorical encoding" : "Codificación de la categórica"}
            value={enc}
            onChange={setEnc}
            options={[
              { value: 'naive', label: en ? "Naive" : "Ingenua" },
              { value: 'loo', label: 'Leave-one-out' },
              { value: 'cv', label: 'Cross-fitting' },
              { value: 'ordered', label: en ? "Ordered" : "Ordenada" },
            ]}
          />
          <Slider label={en ? "Categorical levels $K$" : "Niveles $K$ de la categórica"} value={kIdx} min={0} max={KS.length - 1} step={1} onChange={(v) => setKIdx(Math.round(v))} format={(v) => String(KS[Math.round(v)])} color={C_TS} />
          <Slider label={en ? "Prior weight $a$" : "Peso del prior $a$"} value={a} min={0} max={20} step={0.5} onChange={setA} format={(v) => num(v, 1)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Share of gain attributed to the categorical feature" : "Parte de la ganancia que se lleva la categórica"} value={pct(res.share, 1)} color={C_TS} emphasis />
          <Readout label={en ? "Training loss" : "Pérdida en entrenamiento"} value={num(trL, 3)} color={C_TR} />
          <Readout label={en ? "Test loss" : "Pérdida en prueba"} value={num(teL, 3)} color={C_TE} />
          <Readout label={en ? "Bayes test loss (minimum possible)" : "Pérdida de Bayes en prueba (el mínimo posible)"} value={num(bayes, 3)} />
          <Callout tone={leak ? 'warn' : 'good'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.05fr) minmax(0, 0.95fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div ref={ref} style={{ minWidth: 0 }}>
          <div style={panelTitle}>Valor de la TS de 300 filas de cada conjunto, separadas por etiqueta</div>
          <Frame width={W} height={H} m={mg} sx={sx} sy={(v) => v} xTicks={linearTicks(lo - pad, hi + pad, narrow ? 4 : 6, (v) => num(v, 2))} yTicks={[]} grid={false} xLabel={en ? "categorical target statistic" : "target statistic de la categórica"} ariaLabel={en ? "Encoding values by dataset and label" : "Valores de la codificación por conjunto y etiqueta"}>
            {rows.map((row, ri) => {
              const src = row.data === 'train' ? res.train : res.test;
              const ys = row.data === 'train' ? D.tr.y : D.te.y;
              const col = row.lab === 1 ? 'var(--viz-1)' : 'var(--viz-2)';
              const pts: ReactElement[] = [];
              for (let i = 0; i < 300; i++) {
                if (ys[i] !== row.lab) continue;
                pts.push(<circle key={i} cx={sx(src[i])} cy={Math.round((row.y + jit[(i + ri * 150) % 600] * 0.6) * 100) / 100} r={2.4} fill={col} opacity={0.55} />);
              }
              return (
                <g key={row.label}>
                  {ri === 2 && <line x1={mg.l} x2={W - mg.r} y1={102} y2={102} stroke="var(--viz-grid)" strokeDasharray="4 4" />}
                  {pts}
                </g>
              );
            })}
            <SvgText x={mg.l + 2} y={33} size={10.5}>
              entrenamiento
            </SvgText>
            <SvgText x={mg.l + 2} y={115} size={10.5}>
              prueba
            </SvgText>
          </Frame>
          <Legend
            items={[
              { label: '$y = 1$', color: 'var(--viz-1)', kind: 'dot' },
              { label: '$y = 0$', color: 'var(--viz-2)', kind: 'dot' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'Logistic loss by boosting round' : 'Pérdida logística por ronda de boosting'}</div>
          <LineChart
            height={narrow ? 210 : 230}
            series={[
              { name: (en ? "training" : 'entrenamiento'), points: ser(res.fit.trainLoss), color: C_TR },
              { name: (en ? "test" : 'prueba'), points: ser(res.fit.testLoss), color: C_TE },
              { name: (en ? "Bayes (test)" : 'Bayes (prueba)'), points: [[0, bayes], [ROUNDS, bayes]], color: 'var(--ink-3)', dashed: true },
            ]}
            x={{ label: (en ? "round" : 'ronda'), domain: [0, ROUNDS] }}
            y={{ label: (en ? "logistic loss" : 'pérdida logística'), domain: [0, Math.max(0.8, Math.min(2, Math.max(...res.fit.testLoss) * 1.05))] }}
          />
          <div style={{ ...panelTitle, fontWeight: 400, marginTop: 6 }}>
            <RichText text={`${en ? 'Gain' : 'Ganancia'}: $x$ ${pct(1 - res.share, 0)}, ${en ? 'categorical' : 'categórica'} ${pct(res.share, 0)}`} />
          </div>
          <div style={{ display: 'flex', height: 12, borderRadius: 3, overflow: 'hidden', margin: '0 0.25rem' }} aria-hidden="true">
            <div style={{ width: `${(1 - res.share) * 100}%`, background: C_X }} />
            <div style={{ width: `${res.share * 100}%`, background: C_TS }} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
