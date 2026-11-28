import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Toggle, Segmented, ControlGroup, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { num, r2, useElementWidth } from './lib';

/*
  Interactivo 2 de m00-l13: el .grad que no se borra.
  Pregunta: ¿qué ocurre si .grad acumula cuando no debería, y cuándo es justo lo que se quiere?
  Un único parámetro w ajusta la media de 8 datos con L(w) = (1/8) Σ ½ (w − y_i)², cuyo gradiente es w − 3.
  El lector quita o pone zero_grad, llama a backward dos veces sobre la misma pérdida (con o sin retain_graph) o
  acumula 4 micro-lotes (dividiendo o no la pérdida por 4) y ve la trayectoria de w frente al descenso por gradiente
  correcto, y el .grad que usa optimizer.step() frente al gradiente verdadero. Sin zero_grad, .grad es la suma de
  todos los gradientes pasados y w obedece e_{t+1} = (2 − η_ef) e_t − e_{t−1}: un oscilador sin amortiguar.
*/

const mono = 'var(--font-mono)';
const C_W = 'var(--viz-1)';
const C_REF = 'var(--ink-3)';
const C_GRAD = 'var(--viz-5)';
const C_TRUE = 'var(--ink-2)';

const Y = [1.2, 4.1, 2.5, 3.8, 2.9, 3.6, 1.9, 4.0];
const W_STAR = Y.reduce((s, y) => s + y, 0) / Y.length; // 3
const MICRO = [0, 2, 4, 6].map((i) => (Y[i] + Y[i + 1]) / 2); // medias de los micro-lotes de tamaño 2
const W0 = 0;
const T = 30;
const CLIP = 1e3;

type Mode = 'one' | 'same2' | 'micro4';

interface Sim {
  w: number[]; // w_0..w_n
  used: number[]; // .grad que usa step() en cada iteración
  trueG: number[]; // ∇L(w_t)
  error: string | null;
  effK: number; // factor del gradiente por iteración: .grad = k ∇L con zero_grad
}

function simulate(zero: boolean, mode: Mode, retain: boolean, divide: boolean, eta: number): Sim {
  const effK = mode === 'one' ? 1 : mode === 'same2' ? 2 : divide ? 1 : 4;
  if (mode === 'same2' && !retain) {
    return {
      w: [W0],
      used: [],
      trueG: [],
      error: 'RuntimeError: Trying to backward through the graph a second time (or directly access saved tensors after they have already been freed).',
      effK,
    };
  }
  const w = [W0];
  const used: number[] = [];
  const trueG: number[] = [];
  let grad = 0;
  let cur = W0;
  for (let t = 0; t < T; t++) {
    if (zero) grad = 0;
    const g = cur - W_STAR;
    if (mode === 'one') grad += g;
    else if (mode === 'same2') grad += 2 * g;
    else for (const m of MICRO) grad += (cur - m) * (divide ? 0.25 : 1);
    used.push(grad);
    trueG.push(g);
    cur = cur - eta * grad;
    if (!Number.isFinite(cur) || Math.abs(cur) > CLIP) cur = Math.sign(cur || 1) * CLIP;
    w.push(cur);
  }
  return { w, used, trueG, error: null, effK };
}

function reference(eta: number): number[] {
  const w = [W0];
  for (let t = 0; t < T; t++) w.push(w[t] - eta * (w[t] - W_STAR));
  return w;
}

function niceStep(span: number, target = 4) {
  const raw = span / target;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

interface ChartProps {
  W: number;
  H: number;
  domain: [number, number];
  title: string;
  shown: number; // iteraciones visibles
  children: (sx: (t: number) => number, sy: (v: number) => number) => ReactNode;
  hline?: { v: number; label: string };
}

function Chart({ W, H, domain, title, shown, children, hline }: ChartProps) {
  const M = { l: 40, r: 10, t: 22, b: 22 };
  const sx = (t: number) => r2(M.l + ((W - M.l - M.r) * t) / T);
  const sy = (v: number) => r2(M.t + ((H - M.t - M.b) * (domain[1] - v)) / (domain[1] - domain[0]));
  const step = niceStep(domain[1] - domain[0]);
  const ticks: number[] = [];
  for (let v = Math.ceil(domain[0] / step) * step; v <= domain[1] + 1e-9; v += step) ticks.push(Number(v.toFixed(6)));
  const clipId = `clip-${title.length}-${H}`;
  return (
    <svg width={W} height={H} role="img" aria-label={title} style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <clipPath id={clipId}>
          <rect x={M.l} y={M.t - 2} width={W - M.l - M.r} height={H - M.t - M.b + 4} />
        </clipPath>
      </defs>
      <text x={M.l} y={12} fontSize={11.5} fontWeight={600} fill="var(--ink-2)" fontFamily="var(--font-sans)">
        {title}
      </text>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={M.l} x2={W - M.r} y1={sy(v)} y2={sy(v)} stroke="var(--viz-grid)" strokeWidth={1} />
          <text x={M.l - 6} y={r2(sy(v) + 3.5)} textAnchor="end" fontSize={10} fill="var(--viz-text)" fontFamily={mono}>
            {num(v, 2)}
          </text>
        </g>
      ))}
      {[0, 5, 10, 15, 20, 25, 30].map((t) => (
        <text key={t} x={sx(t)} y={H - 6} textAnchor="middle" fontSize={10} fill="var(--viz-text)" fontFamily={mono}>
          {t}
        </text>
      ))}
      {hline && hline.v >= domain[0] && hline.v <= domain[1] && (
        <g>
          <line x1={M.l} x2={W - M.r} y1={sy(hline.v)} y2={sy(hline.v)} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="2 3" />
          <text x={W - M.r - 4} y={r2(sy(hline.v) - 5)} textAnchor="end" fontSize={10.5} fill="var(--ink-2)" fontFamily="var(--font-sans)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
            {hline.label}
          </text>
        </g>
      )}
      <line x1={sx(shown)} x2={sx(shown)} y1={M.t} y2={H - M.b} stroke="var(--ink-3)" strokeWidth={1} opacity={0.5} />
      <g clipPath={`url(#${clipId})`}>{children(sx, sy)}</g>
    </svg>
  );
}

export default function GradAccumulationTrap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [zero, setZero] = useState(false);
  const [mode, setMode] = useState<Mode>('one');
  const [retain, setRetain] = useState(true);
  const [divide, setDivide] = useState(true);
  const [eta, setEta] = useState(0.6);
  const stepper = useStepper(T + 1, { interval: 260, startAtEnd: true });
  const { step } = stepper;
  const [ref, W] = useElementWidth<HTMLDivElement>(600);

  const sim = useMemo(() => simulate(zero, mode, retain, divide, eta), [zero, mode, retain, divide, eta]);
  const ref_w = useMemo(() => reference(eta), [eta]);
  const shown = sim.error ? 0 : step;

  const eff = eta * sim.effK; // paso efectivo con zero_grad
  const regime = (() => {
    if (sim.error) return null;
    if (en) {
      if (zero) {
        const r = Math.abs(1 - eff);
        if (r < 1 - 1e-6) return { tone: 'good' as const, text: String.raw`Gradient descent with effective step $\eta_{\text{ef}} = ${num(eff, 2)}$: error is multiplied by $1 - \eta_{\text{ef}} = ${num(1 - eff, 2)}$ each iteration.` };
        if (r < 1 + 1e-6) return { tone: 'warn' as const, text: String.raw`Effective step $\eta_{\text{ef}} = 2$ is at the boundary: error is multiplied by $-1$ and $w$ alternates without converging. Above 2 it diverges.` };
        return { tone: 'warn' as const, text: String.raw`Effective step $\eta_{\text{ef}} = ${num(eff, 2)} > 2$: error is multiplied by $${num(1 - eff, 2)}$ and diverges.` };
      }
      const c = 2 - eff;
      if (Math.abs(c) < 2 - 1e-6) return { tone: 'warn' as const, text: String.raw`Without ` + '`zero_grad`' + String.raw`, $\texttt{.grad}$ accumulates past gradients: $e_{t+1} = ${num(c, 2)}\,e_t - e_{t-1}$. It oscillates forever with period about ${num((2 * Math.PI) / Math.acos(c / 2), 1)} iterations and never converges.` };
      return { tone: 'warn' as const, text: String.raw`Without ` + '`zero_grad`' + String.raw` and with $\eta_{\text{ef}} = ${num(eff, 2)} \ge 4$, recurrence $e_{t+1} = (2 - \eta_{\text{ef}})e_t - e_{t-1}$ has a root with modulus at least 1: it diverges.` };
    }
    if (zero) {
      const r = Math.abs(1 - eff);
      if (r < 1 - 1e-6) return { tone: 'good' as const, text: `Descenso por gradiente con paso efectivo $\\eta_{\\text{ef}} = ${num(eff, 2)}$: el error se multiplica por $1 - \\eta_{\\text{ef}} = ${num(1 - eff, 2)}$ en cada iteración.` };
      if (r < 1 + 1e-6) return { tone: 'warn' as const, text: `Paso efectivo $\\eta_{\\text{ef}} = 2$, justo en el borde: el error se multiplica por $-1$ y $w$ salta entre dos valores sin converger. Por encima de 2, diverge.` };
      return { tone: 'warn' as const, text: `Paso efectivo $\\eta_{\\text{ef}} = ${num(eff, 2)} > 2$: el error se multiplica por $${num(1 - eff, 2)}$ y diverge.` };
    }
    const c = 2 - eff;
    if (Math.abs(c) < 2 - 1e-6) {
      const period = (2 * Math.PI) / Math.acos(c / 2);
      return { tone: 'warn' as const, text: `Sin \`zero_grad\`, $\\texttt{.grad}$ suma todos los gradientes pasados: $e_{t+1} = ${num(c, 2)}\\,e_t - e_{t-1}$. Oscila para siempre con periodo de unas ${num(period, 1)} iteraciones y nunca converge.` };
    }
    return { tone: 'warn' as const, text: `Sin \`zero_grad\` y con $\\eta_{\\text{ef}} = ${num(eff, 2)} \\ge 4$, la recurrencia $e_{t+1} = (2 - \\eta_{\\text{ef}})e_t - e_{t-1}$ tiene una raíz de módulo mayor o igual que 1: diverge.` };
  })();

  // dominios de las gráficas
  const wVals = [...ref_w, ...sim.w].filter((v) => Math.abs(v) < 50);
  const wLo = Math.min(-0.5, ...wVals) - 0.4;
  const wHi = Math.max(W_STAR + 0.5, ...wVals) + 0.4;
  const gVals = [...sim.used, ...sim.trueG].filter((v) => Math.abs(v) < 80);
  const gMax = Math.max(1, ...gVals.map(Math.abs)) * 1.1;

  const last = Math.max(0, shown - 1);
  const ratio = !sim.error && sim.trueG[last] !== undefined && Math.abs(sim.trueG[last]) > 1e-9 ? sim.used[last] / sim.trueG[last] : NaN;

  /* código del bucle */
  const lines: { text: string; off?: boolean; note?: string }[] = [];
  lines.push({ text: 'for t in range(30):' });
  lines.push({ text: '    optimizer.zero_grad()', off: !zero, note: zero ? undefined : (en ? 'removed' : 'quitado') });
  if (mode === 'one') {
    lines.push({ text: '    loss = L(w, y)' });
    lines.push({ text: '    loss.backward()' });
  } else if (mode === 'same2') {
    lines.push({ text: '    loss = L(w, y)' });
    lines.push({ text: `    loss.backward(${retain ? 'retain_graph=True' : ''})` });
    lines.push({ text: '    loss.backward()' });
  } else {
    lines.push({ text: '    for yb in y.split(2):      # 4 micro-lotes' });
    lines.push({ text: `        loss = L(w, yb)${divide ? ' / 4' : ''}` });
    lines.push({ text: '        loss.backward()' });
  }
  lines.push({ text: '    optimizer.step()           # w -= lr * w.grad' });

  const narrow = W < 480;
  const trajPath = (arr: number[], upto: number, sx: (t: number) => number, sy: (v: number) => number) =>
    arr
      .slice(0, upto + 1)
      .map((v, t) => `${t === 0 ? 'M' : 'L'}${sx(t)},${sy(Math.max(-60, Math.min(60, v)))}`)
      .join(' ');

  return (
    <Widget
      onReset={() => {
        setZero(false);
        setMode('one');
        setRetain(true);
        setDivide(true);
        setEta(0.6);
        stepper.setStep(T);
      }}
      hint={en ? 'Toggle `zero_grad`, change backward calls per iteration and adjust $\\eta$. The gray line is correct gradient descent.' : 'Activa y desactiva `zero_grad`, cambia cuántos backward hay por iteración y mueve $\\eta$. La línea gris es el descenso por gradiente correcto.'}
      controls={
        <>
          <ControlGroup title={en ? 'Training loop' : 'Bucle de entrenamiento'}>
            <Toggle label="`optimizer.zero_grad()`" checked={zero} onChange={setZero} color={C_W} />
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: 'one', label: '1 backward' },
                { value: 'same2', label: en ? '2 on same loss' : '2 sobre la misma' },
                { value: 'micro4', label: en ? '4 microbatches' : '4 micro-lotes' },
              ]}
            />
            {mode === 'same2' && <Toggle label={en ? '`retain_graph=True` on first' : '`retain_graph=True` en el primero'} checked={retain} onChange={setRetain} color={C_GRAD} />}
            {mode === 'micro4' && <Toggle label={en ? 'divide each loss by 4' : 'dividir cada pérdida por 4'} checked={divide} onChange={setDivide} color={C_GRAD} />}
          </ControlGroup>
          <Slider label="$\eta$ (lr)" value={eta} min={0.05} max={2.5} step={0.05} onChange={setEta} format={(v) => num(v, 2)} />
          <Player stepper={stepper} label={(s) => (sim.error ? (en ? 'loop stops at t = 0' : 'el bucle se detiene en t = 0') : (en ? `iteration ${s} of ${T}` : `iteración ${s} de ${T}`))} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? `$w$ after ${shown} iterations` : `$w$ tras ${shown} iteraciones`} value={num(sim.w[shown], 3)} color={C_W} emphasis />
          <Readout label="$\abs{w - w^\star}$" value={num(Math.abs(sim.w[shown] - W_STAR), 3)} />
          <Readout label={en ? 'Correct descent' : 'Descenso correcto'} value={num(ref_w[shown], 3)} color={C_REF} />
          <Readout label={en ? String.raw`$\texttt{w.grad} / \nabla L(w)$ at last step` : String.raw`$\texttt{w.grad} / \nabla L(w)$ en el último paso`} value={Number.isFinite(ratio) ? num(ratio, 2) : (en ? '(no data)' : '(sin datos)')} color={C_GRAD} />
          {sim.error && (
            <Callout tone="warn">
              <code style={{ fontFamily: mono, fontSize: '0.74rem', wordBreak: 'break-word' }}>{sim.error}</code>
            </Callout>
          )}
          {regime && (
            <Callout tone={regime.tone}>
              <RichText text={regime.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <pre
          style={{
            margin: '0 0 0.5rem',
            padding: '0.45rem 0.6rem',
            fontFamily: mono,
            fontSize: narrow ? '0.68rem' : '0.76rem',
            lineHeight: 1.5,
            background: 'var(--surface-2)',
            border: '1px solid var(--line)',
            borderRadius: 8,
            overflowX: 'auto',
            whiteSpace: 'pre',
          }}
        >
          {lines.map((l, i) => (
            <div key={i} style={{ color: l.off ? 'var(--ink-3)' : 'var(--ink)', textDecoration: l.off ? 'line-through' : undefined }}>
              {l.text}
              {l.note && <span style={{ color: 'var(--danger-ink)', textDecoration: 'none', display: 'inline-block', marginLeft: 8 }}>{`# ${l.note}`}</span>}
            </div>
          ))}
        </pre>
        {en && <div style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>The code example retains its original Spanish comment.</div>}
        <Chart W={W} H={narrow ? 190 : 215} domain={[wLo, wHi]} title={en ? 'Parameter w trajectory' : 'Trayectoria del parámetro w'} shown={shown} hline={{ v: W_STAR, label: 'w* = 3' }}>
          {(sx, sy) => (
            <>
              <path d={trajPath(ref_w, shown, sx, sy)} fill="none" stroke={C_REF} strokeWidth={1.8} strokeDasharray="5 4" />
              <path d={trajPath(sim.w, shown, sx, sy)} fill="none" stroke={C_W} strokeWidth={2.2} strokeLinejoin="round" />
              {sim.w.slice(0, shown + 1).map((v, t) => (Math.abs(v) < 60 ? <circle key={t} cx={sx(t)} cy={sy(v)} r={t === shown ? 4.5 : 2.6} fill={C_W} stroke="var(--viz-surface)" strokeWidth={t === shown ? 2 : 1} /> : null))}
            </>
          )}
        </Chart>
        <div style={{ height: 6 }} />
        <Chart W={W} H={narrow ? 150 : 165} domain={[-gMax, gMax]} title={en ? 'w.grad at step() versus the true gradient' : 'w.grad al llamar a step() frente al gradiente verdadero'} shown={shown}>
          {(sx, sy) => {
            const bw = Math.max(2, r2(((W - 50) / T) * 0.55));
            return (
              <>
                <line x1={sx(0)} x2={sx(T)} y1={sy(0)} y2={sy(0)} stroke="var(--viz-axis)" strokeWidth={1.2} />
                {sim.used.slice(0, shown).map((g, t) => {
                  const gc = Math.max(-gMax * 1.05, Math.min(gMax * 1.05, g));
                  const y0 = sy(0);
                  const y1 = sy(gc);
                  return <rect key={t} x={r2(sx(t + 0.5) - bw / 2)} y={Math.min(y0, y1)} width={bw} height={r2(Math.abs(y1 - y0))} fill={C_GRAD} opacity={0.85} rx={1.5} />;
                })}
                {sim.trueG.slice(0, shown).map((g, t) => (Math.abs(g) < gMax ? <circle key={t} cx={sx(t + 0.5)} cy={sy(g)} r={2.8} fill="var(--viz-surface)" stroke={C_TRUE} strokeWidth={1.6} /> : null))}
              </>
            );
          }}
        </Chart>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: en ? '$w_t$ with this loop' : '$w_t$ con este bucle', color: C_W, kind: 'line' },
              { label: en ? 'correct gradient descent' : 'descenso por gradiente correcto', color: C_REF, kind: 'dash' },
              { label: en ? '`w.grad` used by `step()`' : '`w.grad` que usa `step()`', color: C_GRAD, kind: 'area' },
              { label: '$\\nabla L(w_t) = w_t - 3$', color: C_TRUE, kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
