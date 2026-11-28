import { useMemo, useState } from 'react';
import { Widget, ControlGroup, Segmented, Slider, Toggle, Button, Readout, Callout, Legend, RichText, rng } from '@/widgets/kit';
import { num, r2, useWidth } from './lib';

/**
 * Interactivo 3 de m00-l14: el mismo modelo y el mismo conjunto de validación en modo train y en modo eval.
 * Modelo ya entrenado: BatchNorm1d(3) → Dropout(p) → Linear(3, 1), con las estadísticas móviles iguales a las de
 * la distribución de entrenamiento. Cada «Validar» recorre 64 ejemplos en lotes de tamaño B. En train(), la
 * normalización usa las estadísticas del lote, el dropout sortea una máscara nueva y las estadísticas móviles se
 * actualizan con momentum 0.1 (con la varianza insesgada del lote), exactamente como BatchNorm1d de PyTorch,
 * también dentro de torch.inference_mode(). En eval(), todo es determinista y nada cambia.
 */

const N = 64;
const M_TRUE = [2, -1, 0.5];
const S_TRUE = [1.5, 0.5, 2];
const COEF = [1.2, -0.8, 0.6];
const BIAS = 0.3;
const NOISE = 0.3;
const MOMENTUM = 0.1;
const EPS = 1e-5;

type Mode = 'train' | 'eval';
type Order = 'shuffled' | 'sorted';
interface Stats {
  rm: number[];
  rv: number[];
  nbt: number;
}
interface Pass {
  mode: Mode;
  mse: number;
  pred: number[];
  batch: number[];
  stats: Stats;
}

/** conjunto de validación fijo: x ~ N(m, diag(s²)) y y = c·(x − m)/s + b + ruido */
const DATA = (() => {
  const r = rng(14);
  const X: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < N; i++) {
    const x = M_TRUE.map((m, k) => m + S_TRUE[k] * r.normal());
    X.push(x);
    y.push(x.reduce((s, xk, k) => s + COEF[k] * ((xk - M_TRUE[k]) / S_TRUE[k]), BIAS) + NOISE * r.normal());
  }
  const sorted = Array.from({ length: N }, (_, i) => i).sort((a, b) => y[a] - y[b]);
  return { X, y, sorted };
})();

const CLEAN: Stats = { rm: [...M_TRUE], rv: S_TRUE.map((s) => s * s), nbt: 0 };

function runPass(st: Stats, mode: Mode, order: Order, B: number, p: number, seed: number): Pass {
  const r = rng(seed);
  const idx = order === 'sorted' ? [...DATA.sorted] : Array.from({ length: N }, (_, i) => i);
  if (order === 'shuffled') {
    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(r.uniform() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
  }
  const rm = [...st.rm];
  const rv = [...st.rv];
  let nbt = st.nbt;
  const pred = new Array<number>(N).fill(0);
  const batch = new Array<number>(N).fill(0);
  for (let b = 0; b * B < N; b++) {
    const ii = idx.slice(b * B, (b + 1) * B);
    const nb = ii.length;
    let mu = rm;
    let varN = rv;
    if (mode === 'train') {
      mu = [0, 1, 2].map((k) => ii.reduce((s, i) => s + DATA.X[i][k], 0) / nb);
      varN = [0, 1, 2].map((k) => ii.reduce((s, i) => s + (DATA.X[i][k] - mu[k]) ** 2, 0) / nb);
      for (let k = 0; k < 3; k++) {
        rm[k] = (1 - MOMENTUM) * rm[k] + MOMENTUM * mu[k];
        rv[k] = (1 - MOMENTUM) * rv[k] + MOMENTUM * ((varN[k] * nb) / (nb - 1));
      }
      nbt++;
    }
    for (const i of ii) {
      let out = BIAS;
      for (let k = 0; k < 3; k++) {
        let z = (DATA.X[i][k] - mu[k]) / Math.sqrt(varN[k] + EPS);
        if (mode === 'train') z = r.uniform() < p ? 0 : z / (1 - p);
        out += COEF[k] * z;
      }
      pred[i] = out;
      batch[i] = b;
    }
  }
  const mse = pred.reduce((s, v, i) => s + (v - DATA.y[i]) ** 2, 0) / N;
  return { mode, mse, pred, batch, stats: { rm, rv, nbt } };
}

const CLEAN_MSE = runPass(CLEAN, 'eval', 'shuffled', 64, 0, 0).mse;

function initial(): { passes: Pass[]; seed: number } {
  const a = runPass(CLEAN, 'eval', 'sorted', 8, 0.2, 1);
  const b = runPass(a.stats, 'train', 'sorted', 8, 0.2, 2);
  return { passes: [a, b], seed: 3 };
}

const MODE_COLOR: Record<Mode, string> = { eval: 'var(--viz-1)', train: 'var(--viz-2)' };
const BS = ['4', '8', '16', '32', '64'] as const;

export default function TrainEvalModeDiff({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('eval');
  const [order, setOrder] = useState<Order>('sorted');
  const [B, setB] = useState<(typeof BS)[number]>('8');
  const [p, setP] = useState(0.2);
  const [infer, setInfer] = useState(true);
  const [state, setState] = useState(initial);
  const [ref, width] = useWidth<HTMLDivElement>(600);
  const narrow = width < 520;

  const passes = state.passes;
  const last = passes[passes.length - 1];
  const stats = last.stats;

  const validate = (times: number) =>
    setState((s) => {
      const out = [...s.passes];
      let seed = s.seed;
      for (let k = 0; k < times; k++) out.push(runPass(out[out.length - 1].stats, mode, order, Number(B), p, seed++));
      return { passes: out.slice(-40), seed };
    });

  /* --- dispersión: predicción frente a objetivo --- */
  const lo = Math.min(...DATA.y) - 0.6;
  const hi = Math.max(...DATA.y) + 0.6;
  const panelW = narrow ? width : Math.round(width * 0.48);
  const SH = narrow ? Math.min(300, Math.round(width * 0.78)) : 270;
  const pad = { l: 38, r: 10, t: 10, b: 34 };
  const sx = (v: number) => r2(pad.l + ((v - lo) / (hi - lo)) * (panelW - pad.l - pad.r));
  const predLo = Math.min(lo, ...last.pred);
  const predHi = Math.max(hi, ...last.pred);
  const yLo = Math.max(predLo, lo - 3);
  const yHi = Math.min(predHi, hi + 3);
  const sy = (v: number) => r2(pad.t + ((yHi - Math.min(yHi, Math.max(yLo, v))) / (yHi - yLo)) * (SH - pad.t - pad.b));
  const ticks = (a: number, b: number) => {
    const out: number[] = [];
    for (let v = Math.ceil(a / 2) * 2; v <= b; v += 2) out.push(v);
    return out;
  };

  /* --- historial de MSE (escala logarítmica) --- */
  const HW = narrow ? width : width - panelW - 16;
  const HH = narrow ? 210 : SH;
  const hp = { l: 44, r: 10, t: 10, b: 34 };
  const mses = passes.map((q) => q.mse);
  const mLo = Math.min(CLEAN_MSE, ...mses) * 0.8;
  const mHi = Math.max(CLEAN_MSE * 4, ...mses) * 1.25;
  const lx = (i: number) => r2(hp.l + ((i + 0.5) / Math.max(passes.length, 12)) * (HW - hp.l - hp.r));
  const ly = (v: number) => r2(hp.t + ((Math.log(mHi) - Math.log(v)) / (Math.log(mHi) - Math.log(mLo))) * (HH - hp.t - hp.b));
  const logTicks = useMemo(() => {
    const out: number[] = [];
    for (const base of [0.01, 0.1, 1, 10, 100]) for (const m of [1, 2, 5]) if (base * m >= mLo && base * m <= mHi) out.push(base * m);
    return out;
  }, [mLo, mHi]);
  const evalPath = passes
    .map((q, i) => ({ q, i }))
    .filter(({ q }) => q.mode === 'eval')
    .map(({ q, i }, j) => `${j ? 'L' : 'M'}${lx(i)},${ly(q.mse)}`)
    .join(' ');

  const drift = Math.max(...[0, 1, 2].map((k) => Math.abs(stats.rm[k] - CLEAN.rm[k]) / S_TRUE[k]));
  let msg: { tone: 'good' | 'warn' | 'info'; text: string };
  if (stats.nbt === 0) msg = { tone: 'good', text: en ? 'The running statistics are those from training: in `eval()` validation is deterministic and repeatable.' : 'Las estadísticas móviles son las del entrenamiento: en `eval()` la validación es determinista y repetible.' };
  else if (last.mode === 'eval')
    msg = {
      tone: drift > 0.05 ? 'warn' : 'info',
      text: en ? `This pass is in \`eval()\`, but the model is no longer the one you trained: ${stats.nbt} validation batches have overwritten \`running_mean\` and \`running_var\`. MSE ${num(last.mse, 3)} versus ${num(CLEAN_MSE, 3)} with the original statistics.` : `Esta pasada sí es en \`eval()\`, pero el modelo ya no es el que entrenaste: ${stats.nbt} lotes de validación han reescrito \`running_mean\` y \`running_var\`. MSE ${num(last.mse, 3)} frente a ${num(CLEAN_MSE, 3)} con las estadísticas originales.`,
    };
  else
    msg = {
      tone: 'warn',
      text: en ? `In \`train()\` each batch is normalized using its own mean and variance${order === 'sorted' ? ', and with sorted data this erases the signal that distinguishes batches' : ''}; dropout adds noise and each pass updates the running statistics${infer ? ', even inside `inference_mode()`' : ''}.` : `En \`train()\` cada lote se normaliza con su propia media y varianza${order === 'sorted' ? ', y con los datos ordenados eso borra justo la señal que distingue unos lotes de otros' : ''}; el dropout añade ruido y cada pasada actualiza las estadísticas móviles${infer ? ', también dentro de `inference_mode()`' : ''}.`,
    };

  return (
    <Widget
      hint={en ? 'Press “Validate” several times in each mode. Then return to `eval()` and compare with the first pass.' : 'Pulsa «Validar» varias veces en cada modo. Después vuelve a `eval()` y compara con la primera pasada.'}
      onReset={() => {
        setMode('eval');
        setOrder('sorted');
        setB('8');
        setP(0.2);
        setInfer(true);
        setState(initial());
      }}
      controls={
        <>
          <ControlGroup title={en ? 'Validation' : 'Validación'}>
            <Segmented
              label={en ? 'Model mode' : 'Modo del modelo'}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'eval', label: '`model.eval()`' },
                { value: 'train', label: '`model.train()`' },
              ]}
            />
            <Segmented
              label={en ? 'Data order' : 'Orden de los datos'}
              value={order}
              onChange={setOrder}
              options={[
                { value: 'sorted', label: en ? 'sorted' : 'ordenados' },
                { value: 'shuffled', label: en ? 'shuffled' : 'barajados' },
              ]}
            />
            <Segmented label={en ? 'Batch size' : 'Tamaño de lote'} value={B} onChange={setB} options={BS.map((b) => ({ value: b, label: b }))} />
            <Slider label="dropout $p$" value={p} min={0} max={0.5} step={0.05} onChange={setP} color={MODE_COLOR.train} />
            <Toggle label={en ? 'inside `torch.inference_mode()`' : 'dentro de `torch.inference_mode()`'} checked={infer} onChange={setInfer} />
          </ControlGroup>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => validate(1)}>
              {en ? 'Validate' : 'Validar'}
            </Button>
            <Button onClick={() => validate(10)}>{en ? 'Validate ×10' : 'Validar ×10'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'MSE of the last pass' : 'MSE de la última pasada'} value={num(last.mse, 3)} color={MODE_COLOR[last.mode]} emphasis />
          <Readout label={en ? 'MSE with original statistics' : 'MSE con las estadísticas originales'} value={num(CLEAN_MSE, 3)} />
          <Readout label="`bn.num_batches_tracked`" value={String(stats.nbt)} />
          <Readout label={en ? 'records the autograd graph?' : '¿registra el grafo de autograd?'} value={infer ? 'no' : en ? 'yes' : 'sí'} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        <Legend
          items={[
            { label: en ? '`eval()` pass' : 'pasada en `eval()`', color: MODE_COLOR.eval, kind: 'dot' },
            { label: en ? '`train()` pass' : 'pasada en `train()`', color: MODE_COLOR.train, kind: 'dot' },
            { label: en ? 'perfect prediction / original MSE' : 'predicción perfecta / MSE original', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '1rem', minWidth: 0 }}>
          <div style={{ margin: 0, minWidth: 0 }}>
            <svg viewBox={`0 0 ${panelW} ${SH}`} width="100%" style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Prediction versus target in the last pass' : 'Predicción frente a objetivo en la última pasada'}>
              {ticks(lo, hi).map((v) => (
                <g key={`x${v}`}>
                  <line x1={sx(v)} x2={sx(v)} y1={pad.t} y2={SH - pad.b} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={sx(v)} y={SH - pad.b + 14} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">
                    {v < 0 ? `−${-v}` : v}
                  </text>
                </g>
              ))}
              {ticks(yLo, yHi).map((v) => (
                <g key={`y${v}`}>
                  <line x1={pad.l} x2={panelW - pad.r} y1={sy(v)} y2={sy(v)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={pad.l - 6} y={sy(v) + 3.5} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">
                    {v < 0 ? `−${-v}` : v}
                  </text>
                </g>
              ))}
              <line x1={sx(Math.max(lo, yLo))} y1={sy(Math.max(lo, yLo))} x2={sx(Math.min(hi, yHi))} y2={sy(Math.min(hi, yHi))} stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="5 4" />
              {last.pred.map((v, i) => {
                const c = MODE_COLOR[last.mode];
                const hollow = last.batch[i] % 2 === 1;
                return <circle key={i} cx={sx(DATA.y[i])} cy={sy(v)} r={3.6} fill={hollow ? 'var(--viz-surface)' : c} stroke={c} strokeWidth={1.6} fillOpacity={0.9} />;
              })}
              <text x={r2((pad.l + panelW - pad.r) / 2)} y={SH - 4} textAnchor="middle" fontSize={11} fill="var(--ink-2)">
                {en ? 'target y' : 'objetivo y'}
              </text>
              <text x={11} y={r2((pad.t + SH - pad.b) / 2)} textAnchor="middle" fontSize={11} fill="var(--ink-2)" transform={`rotate(-90 11 ${r2((pad.t + SH - pad.b) / 2)})`}>
                {en ? 'prediction' : 'predicción'}
              </text>
            </svg>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', textAlign: 'center' }}>{en ? 'Last pass: alternating filled and hollow batches' : 'Última pasada: lotes alternos en relleno y en hueco'}</div>
          </div>
          <div style={{ margin: 0, minWidth: 0 }}>
            <svg viewBox={`0 0 ${HW} ${HH}`} width="100%" style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Validation MSE for each pass' : 'MSE de validación en cada pasada'}>
              {logTicks.map((v) => (
                <g key={v}>
                  <line x1={hp.l} x2={HW - hp.r} y1={ly(v)} y2={ly(v)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={hp.l - 6} y={ly(v) + 3.5} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">
                    {v}
                  </text>
                </g>
              ))}
              <line x1={hp.l} x2={HW - hp.r} y1={ly(CLEAN_MSE)} y2={ly(CLEAN_MSE)} stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="5 4" />
              {evalPath && <path d={evalPath} fill="none" stroke={MODE_COLOR.eval} strokeWidth={1.5} opacity={0.6} />}
              {passes.map((q, i) => (
                <circle key={i} cx={lx(i)} cy={ly(q.mse)} r={i === passes.length - 1 ? 5.5 : 4} fill={MODE_COLOR[q.mode]} stroke="var(--viz-surface)" strokeWidth={1.5} />
              ))}
              <text x={r2((hp.l + HW - hp.r) / 2)} y={HH - 4} textAnchor="middle" fontSize={11} fill="var(--ink-2)">
                {en ? 'validation pass' : 'pasada de validación'}
              </text>
              <text x={11} y={r2((hp.t + HH - hp.b) / 2)} textAnchor="middle" fontSize={11} fill="var(--ink-2)" transform={`rotate(-90 11 ${r2((hp.t + HH - hp.b) / 2)})`}>
                {en ? 'MSE (log scale)' : 'MSE (escala log)'}
              </text>
            </svg>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', textAlign: 'center' }}>{en ? 'History: the line connects eval() passes' : 'Historial: la línea une las pasadas en eval()'}</div>
          </div>
        </div>
        <div role="table" aria-label={en ? 'Normalization running statistics' : 'Estadísticas móviles de la normalización'} style={{ fontSize: narrow ? '0.72rem' : '0.8rem', minWidth: 0 }}>
          <div role="row" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 0.8fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem', color: 'var(--ink-3)', borderBottom: '1px solid var(--line-strong)', paddingBottom: '0.2rem' }}>
            <span role="columnheader">{en ? 'feature' : 'característica'}</span>
            <span role="columnheader" style={{ textAlign: 'right' }}>
              <code>running_mean</code> (original)
            </span>
            <span role="columnheader" style={{ textAlign: 'right' }}>
              <code>running_var</code> (original)
            </span>
          </div>
          {[0, 1, 2].map((k) => {
            const dm = Math.abs(stats.rm[k] - CLEAN.rm[k]) / S_TRUE[k] > 0.05;
            const dv = Math.abs(stats.rv[k] / CLEAN.rv[k] - 1) > 0.1;
            return (
              <div key={k} role="row" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 0.8fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem', padding: '0.2rem 0', borderBottom: '1px solid var(--line)', fontFamily: 'var(--font-mono)' }}>
                <span role="cell">
                  <RichText text={`$x_${k + 1}$`} />
                </span>
                <span role="cell" style={{ textAlign: 'right', color: dm ? 'var(--viz-8)' : 'var(--ink)' }}>
                  {num(stats.rm[k], 2)} <span style={{ color: 'var(--ink-3)' }}>({num(CLEAN.rm[k], 2)})</span>
                </span>
                <span role="cell" style={{ textAlign: 'right', color: dv ? 'var(--viz-8)' : 'var(--ink)' }}>
                  {num(stats.rv[k], 2)} <span style={{ color: 'var(--ink-3)' }}>({num(CLEAN.rv[k], 2)})</span>
                </span>
              </div>
            );
          })}
        </div>
        <Callout tone={msg.tone}>
          <RichText text={msg.text} />
        </Callout>
      </div>
    </Widget>
  );
}
