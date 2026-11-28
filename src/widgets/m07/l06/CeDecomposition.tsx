import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Widget, Slider, Select, Segmented, Button, Readout, Callout, RichText, useWidth, useNarrow, useAnimationFrame } from '@/widgets/kit';
import { clamp, crossFromLog, entNats, logSoftmax, num, px, signed, smoothTarget, ticksBetween, unitFactor, unitName, type Unit } from './lib';

/*
  Interactivo 1 de m07-l06: «H(p, q) = H(p) + D(p‖q)».
  Pregunta: ¿cuánto de la pérdida es inevitable y cuánto es culpa del modelo?
  El usuario arrastra los 4 logits de un clasificador; q = softmax(z). Una barra horizontal apila el suelo H(p) y el
  exceso D(p‖q). Con etiqueta dura el suelo es 0 y la pérdida solo se anula con logits infinitos (sobreconfianza);
  con un objetivo suavizado el óptimo es finito. El botón «Entrenar» hace descenso por gradiente z ← z − (q − p).
*/

const K = 4;
type TargetKey = 'source' | 'hard' | 'ambiguous' | 'soft';
const TARGETS: Record<TargetKey, { label: string; p: number[] }> = {
  source: { label: 'Fuente de 1.75 bits', p: [0.5, 0.25, 0.125, 0.125] },
  hard: { label: 'Etiqueta dura (clase 1)', p: [1, 0, 0, 0] },
  ambiguous: { label: 'Dos clases igual de verosímiles', p: [0.5, 0.5, 0, 0] },
  soft: { label: 'Etiqueta con ruido (0.7, 0.2, 0.1, 0)', p: [0.7, 0.2, 0.1, 0] },
};

const C_P = 'var(--viz-1)';
const C_Q = 'var(--viz-2)';
const C_FLOOR = 'var(--ink-3)';
const C_EXCESS = 'var(--viz-8)';
const ZMAX = 8;
const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
const title = { font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.1rem 0 0.1rem 0.25rem' } as const;

export default function CeDecomposition({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [target, setTarget] = useState<TargetKey>('source');
  const [eps, setEps] = useState(0);
  const [z, setZ] = useState<number[]>([0, 0, 0, 0]);
  const [unit, setUnit] = useState<Unit>('bits');
  const [steps, setSteps] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState(0);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();
  const svgA = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const acc = useRef(0);

  const p = smoothTarget(TARGETS[target].p, eps);
  const logq = logSoftmax(z);
  const q = logq.map(Math.exp);
  const f = unitFactor(unit);
  const floor = entNats(p) * f;
  const total = crossFromLog(p, logq) * f;
  const excess = Math.max(0, total - floor);
  const uniformCost = Math.log(K) * f;
  const rival = Math.max(...z.filter((_, i) => i !== 0));
  const margin = z[0] - rival;
  const isHard = target === 'hard' && eps === 0;

  // ---------- geometría ----------
  const padL = 40;
  const padR = 14;
  const cw = (w - padL - padR) / K;
  const colX = (i: number) => padL + cw * (i + 0.5);
  const bw = Math.min(cw * 0.5, 52);

  const HA = narrow ? 150 : 170;
  const topA = 12;
  const botA = HA - 24;
  const yA = (v: number) => topA + ((ZMAX - clamp(v, -ZMAX, ZMAX)) / (2 * ZMAX)) * (botA - topA);
  const invA = (py: number) => clamp(ZMAX - ((py - topA) / (botA - topA)) * 2 * ZMAX, -ZMAX, ZMAX);

  const HB = narrow ? 150 : 170;
  const topB = 12;
  const botB = HB - 34;
  const yB = (v: number) => botB - v * (botB - topB);

  const setLogit = (i: number, v: number) => {
    const vv = Math.round(clamp(v, -ZMAX, ZMAX) * 10) / 10;
    setZ((old) => old.map((a, j) => (j === i ? vv : a)));
    setPlaying(false);
  };
  const fromPointer = (e: PointerEvent<SVGElement>) => invA(e.clientY - svgA.current!.getBoundingClientRect().top);
  const onDown = (i: number) => (e: PointerEvent<SVGRectElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = i;
    setActive(i);
    setLogit(i, fromPointer(e));
  };
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    if (drag.current !== null) setLogit(drag.current, fromPointer(e));
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (i: number) => (e: KeyboardEvent<SVGGElement>) => {
    const st = e.shiftKey ? 0.1 : 0.5;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      setLogit(i, z[i] + st);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setLogit(i, z[i] - st);
    }
  };

  useAnimationFrame(
    (_t, dt) => {
      acc.current += dt * 60;
      const n = Math.floor(acc.current);
      if (n < 1) return;
      acc.current -= n;
      setZ((old) => {
        let cur = old;
        for (let s = 0; s < n; s++) {
          const qq = logSoftmax(cur).map(Math.exp);
          cur = cur.map((v, i) => clamp(v - (qq[i] - p[i]), -ZMAX * 1.5, ZMAX * 1.5));
        }
        return cur;
      });
      setSteps((s) => s + n);
    },
    playing,
  );

  const toggleTrain = () => {
    if (!playing) acc.current = 0;
    setPlaying((v) => !v);
  };

  const reset = () => {
    setTarget('source');
    setEps(0);
    setZ([0, 0, 0, 0]);
    setUnit('bits');
    setSteps(0);
    setPlaying(false);
    setActive(0);
  };

  const toOptimum = () => {
    setPlaying(false);
    setZ(p.map((v) => (v > 0 ? Math.log(v) : -ZMAX)).map((v, _i, a) => clamp(v - Math.max(...a) + 3, -ZMAX, ZMAX)));
  };

  // ---------- panel inferior: barra apilada ----------
  const xmaxRaw = Math.max(uniformCost * 1.15, total * 1.05, 0.5);
  const stepX = xmaxRaw > 8 ? 2 : xmaxRaw > 3.5 ? 1 : 0.5;
  const xmax = Math.ceil(xmaxRaw / stepX) * stepX;
  const barL = padL;
  const barR = w - padR;
  const X = (v: number) => barL + (clamp(v, 0, xmax) / xmax) * (barR - barL);
  const HC = 92;

  const status = (() => {
    if (q.some((v, i) => p[i] > 0.01 && v < 0.005))
      return { tone: 'warn' as const, text: en ? `$q$ nearly forbids a class that $p$ produces with appreciable probability: its $-p_k \\log q_k$ term rises sharply, taking excess to ${num(excess, 2)} ${unitName(unit)}.` : `$q$ casi prohíbe una clase que $p$ produce con probabilidad apreciable: el sumando $-p_k \\log q_k$ de esa clase se dispara y arrastra el exceso a ${num(excess, 2)} ${unitName(unit)}.` };
    if (excess < 0.005 && floor > 0.01) return { tone: 'good' as const, text: en ? `$q \\approx p$: excess is nearly 0 and remaining loss, ${num(total, 3)} ${unitName(unit)}, is the floor $\\Ent(p)$. No model can lower it.` : `$q \\approx p$: el exceso es casi 0 y lo que queda de pérdida, ${num(total, 3)} ${unitName(unit)}, es el suelo $\\Ent(p)$. Ningún modelo puede bajarlo.` };
    if (excess < 0.005) return { tone: 'good' as const, text: en ? 'Loss is nearly 0 only because logits are huge: with a hard label the floor is 0 and loss vanishes only at infinity. Notice the margin.' : 'La pérdida es casi 0, pero solo porque los logits son enormes: con etiqueta dura el suelo es 0 y la pérdida solo se anula en el infinito. Fíjate en el margen.' };
    if (isHard) return { tone: 'info' as const, text: en ? 'With a hard label the floor is 0: all loss is excess. Raise logit 1 and lower the others, or press Train: loss keeps falling but the margin grows without bound.' : 'Con etiqueta dura el suelo es 0: toda la pérdida es exceso. Sube el logit 1 y baja los demás, o pulsa «Entrenar»: la pérdida baja siempre, pero el margen crece sin parar.' };
    return { tone: 'info' as const, text: en ? `Gray bar: target entropy, $\\Ent(p) = ${num(floor, 3)}$ ${unitName(unit)}, which no $q$ can remove. Red bar: model excess $\\KL(p\\,\\|\\,q)$.` : `Barra gris: la entropía del objetivo, $\\Ent(p) = ${num(floor, 3)}$ ${unitName(unit)}, que ningún $q$ puede quitar. Barra roja: el exceso $\\KL(p\\,\\|\\,q)$ por culpa del modelo.` };
  })();

  const classLabel = (i: number) => String(i + 1);
  const floorW = X(floor) - barL;

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Drag logit bar tips (or use the arrow keys) and see how loss decomposes. Press Train to watch gradient descent.' : 'Arrastra la punta de las barras de logits (o usa las flechas del teclado) y mira cómo se reparte la pérdida. Pulsa «Entrenar» para ver el descenso por gradiente.'}
      controls={
        <>
          <Select
            label={en ? 'Target $p$' : 'Objetivo $p$'}
            value={target}
            options={(Object.keys(TARGETS) as TargetKey[]).map((k) => ({ value: k, label: en ? ({ source: '1.75-bit source', hard: 'Hard label (class 1)', ambiguous: 'Two equally likely classes', soft: 'Noisy label (0.7, 0.2, 0.1, 0)' } as const)[k] : TARGETS[k].label }))}
            onChange={(k) => {
              setTarget(k);
              setSteps(0);
            }}
          />
          <Slider label={en ? 'Smoothing $\\varepsilon$' : 'Suavizado $\\varepsilon$'} value={eps} min={0} max={0.3} step={0.01} onChange={(v) => setEps(v)} />
          <Segmented
            label={en ? 'Unit' : 'Unidad'}
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'bits', label: 'bits' },
              { value: 'nats', label: 'nats' },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={toggleTrain}>
              {playing ? (en ? 'Pause' : 'Pausa') : (en ? 'Train' : 'Entrenar')}
            </Button>
            <Button onClick={toOptimum} title={en ? 'Sets z = log p + c with the largest logit at 3; classes with p = 0 go as low as the scale permits' : 'Pone z = log p + c, con el mayor logit en 3; las clases con p = 0, tan abajo como permite la escala'}>
              {en ? 'Go to optimum' : 'Ir al óptimo'}
            </Button>
            <Button
              onClick={() => {
                setZ([0, 0, 0, 0]);
                setSteps(0);
                setPlaying(false);
              }}
            >
              {en ? 'Set logits to 0' : 'Logits a 0'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Loss $H(p, q)$' : 'Pérdida $H(p, q)$'} value={`${num(total, 3)} ${unitName(unit)}`} emphasis />
          <Readout label={en ? 'Floor $\\Ent(p)$' : 'Suelo $\\Ent(p)$'} value={`${num(floor, 3)} ${unitName(unit)}`} color={C_FLOOR} />
          <Readout label={en ? 'Excess $\\KL(p\\,\\|\\,q)$' : 'Exceso $\\KL(p\\,\\|\\,q)$'} value={`${num(excess, 3)} ${unitName(unit)}`} color={C_EXCESS} />
          <Readout label={en ? 'Margin $z_1 - \\max_{k \\ne 1} z_k$' : 'Margen $z_1 - \\max_{k \\ne 1} z_k$'} value={signed(margin, 1)} />
          <Readout label={en ? 'Descent steps' : 'Pasos de descenso'} value={String(steps)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={title}>
          <RichText text={en ? 'Logits $z_k$ (drag the tip)' : 'Logits $z_k$ (arrastra la punta)'} />
        </div>
        <svg ref={svgA} width={w} height={HA} role="group" aria-label={en ? 'Classifier logits' : 'Logits del clasificador'} style={{ display: 'block', touchAction: 'none', maxWidth: '100%' }}>
          {[-8, -4, 0, 4, 8].map((t) => (
            <g key={t}>
              <line x1={padL} x2={w - padR} y1={px(yA(t))} y2={px(yA(t))} stroke={t === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={t === 0 ? 1.5 : 1} />
              <text x={padL - 6} y={px(yA(t))} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(t, 0)}
              </text>
            </g>
          ))}
          {z.map((v, i) => {
            const isAct = i === active;
            const y0 = yA(0);
            const yv = yA(v);
            return (
              <g
                key={i}
                tabIndex={0}
                role="slider"
                aria-label={en ? `Logit of class ${i + 1}` : `Logit de la clase ${i + 1}`}
                aria-valuemin={-ZMAX}
                aria-valuemax={ZMAX}
                aria-valuenow={Math.round(v * 10) / 10}
                onKeyDown={onKey(i)}
                onFocus={() => setActive(i)}
                style={{ outline: 'none', cursor: 'ns-resize' }}
              >
                {isAct && <rect x={px(colX(i) - cw / 2 + 2)} y={topA - 6} width={px(cw - 4)} height={botA - topA + 12} rx={6} fill="var(--accent-softer)" />}
                <rect x={px(colX(i) - bw / 2)} y={px(Math.min(y0, yv))} width={bw} height={px(Math.max(1, Math.abs(yv - y0)))} rx={3} fill={C_Q} opacity={0.85} />
                <circle cx={px(colX(i))} cy={px(yv)} r={5} fill="var(--viz-surface)" stroke={C_Q} strokeWidth={2} />
                <text x={px(colX(i))} y={px(v >= 0 ? yv - 10 : yv + 17)} textAnchor="middle" style={{ ...txt, fill: 'var(--ink-2)', fontSize: 10.5 }}>
                  {num(v, 1)}
                </text>
                <rect x={px(colX(i) - cw / 2)} y={0} width={px(cw)} height={botA + 12} fill="transparent" onPointerDown={onDown(i)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
              </g>
            );
          })}
          {z.map((_, i) => (
            <text key={i} x={px(colX(i))} y={HA - 6} textAnchor="middle" style={{ ...txt, fontWeight: i === active ? 700 : 400, fill: i === active ? 'var(--ink)' : 'var(--ink-3)' }}>
              {en ? 'class' : 'clase'} {classLabel(i)}
            </text>
          ))}
        </svg>

        <div style={title}>
          <RichText text={en ? 'Target $p$ and prediction $q = \\softmax(z)$' : 'Objetivo $p$ y predicción $q = \\softmax(z)$'} />
        </div>
        <svg width={w} height={HB} role="img" aria-label={en ? 'Target and prediction probabilities' : 'Probabilidades del objetivo y de la predicción'} style={{ display: 'block', maxWidth: '100%' }}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line x1={padL} x2={w - padR} y1={px(yB(t))} y2={px(yB(t))} stroke={t === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={t === 0 ? 1.5 : 1} />
              <text x={padL - 6} y={px(yB(t))} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(t, 2)}
              </text>
            </g>
          ))}
          {q.map((qv, i) => {
            const x0 = colX(i) - bw / 2 - 1;
            const half = bw / 2;
            const sur = -logq[i] * f;
            return (
              <g key={i}>
                <rect x={px(x0)} y={px(yB(p[i]))} width={half} height={px(Math.max(0, botB - yB(p[i])))} rx={2} fill={C_P} opacity={0.9} />
                <rect x={px(x0 + half + 2)} y={px(yB(qv))} width={half} height={px(Math.max(0, botB - yB(qv)))} rx={2} fill={C_Q} opacity={0.9} />
                {half >= 22 && (
                  <>
                    <text x={px(x0 + half / 2)} y={px(yB(p[i]) - 4)} textAnchor="middle" style={{ ...txt, fontSize: 10, fill: 'var(--ink-2)' }}>
                      {num(p[i], 2)}
                    </text>
                    <text x={px(x0 + half + 2 + half / 2)} y={px(yB(qv) - 4)} textAnchor="middle" style={{ ...txt, fontSize: 10, fill: 'var(--ink-2)' }}>
                      {num(qv, 2)}
                    </text>
                  </>
                )}
                <text x={px(colX(i))} y={botB + 14} textAnchor="middle" style={{ ...txt, fill: 'var(--ink-2)' }}>
                  {classLabel(i)}
                </text>
                <text x={px(colX(i))} y={botB + 27} textAnchor="middle" style={{ ...txt, fontSize: 10 }}>
                  {narrow ? num(sur, 1) : `−log q = ${num(sur, 2)}`}
                </text>
              </g>
            );
          })}
          <g transform={`translate(${px(w - padR - 84)} ${topB})`}>
            <rect width={9} height={9} rx={2} fill={C_P} />
            <text x={14} y={5} dominantBaseline="middle" style={{ ...txt, fontStyle: 'italic', fill: 'var(--ink-2)' }}>
              p
            </text>
            <rect x={36} width={9} height={9} rx={2} fill={C_Q} />
            <text x={50} y={5} dominantBaseline="middle" style={{ ...txt, fontStyle: 'italic', fill: 'var(--ink-2)' }}>
              q
            </text>
          </g>
        </svg>

        <div style={title}>
          <RichText text={`${en ? 'Loss' : 'Pérdida'} $H(p, q) = \\Ent(p) + \\KL(p\\,\\|\\,q)$, ${en ? 'in' : 'en'} ${unitName(unit)}`} />
        </div>
        <svg width={w} height={HC} role="img" aria-label={en ? 'Cross-entropy decomposition into floor and excess' : 'Descomposición de la entropía cruzada en suelo y exceso'} style={{ display: 'block', maxWidth: '100%' }}>
          {ticksBetween(0, xmax, stepX).map((t) => (
            <g key={t}>
              <line x1={px(X(t))} x2={px(X(t))} y1={14} y2={50} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={px(X(t))} y={64} textAnchor="middle" style={txt}>
                {num(t, stepX < 1 ? 1 : 0)}
              </text>
            </g>
          ))}
          <rect x={barL} y={20} width={px(Math.max(0, floorW))} height={26} rx={3} fill={C_FLOOR} opacity={0.9} />
          <rect x={px(barL + floorW)} y={20} width={px(Math.max(0, X(total) - barL - floorW))} height={26} rx={3} fill={C_EXCESS} opacity={0.9} />
          {floorW > 70 && (
            <text x={px(barL + floorW / 2)} y={37} textAnchor="middle" style={{ ...txt, fill: 'var(--viz-surface)', fontWeight: 700 }}>
              {`H(p) = ${num(floor, 2)}`}
            </text>
          )}
          {X(total) - barL - floorW > 80 && (
            <text x={px(barL + floorW + (X(total) - barL - floorW) / 2)} y={37} textAnchor="middle" style={{ ...txt, fill: 'var(--viz-surface)', fontWeight: 700 }}>
              {`D = ${num(excess, 2)}`}
            </text>
          )}
          {/* referencia: el modelo uniforme */}
          <line x1={px(X(uniformCost))} x2={px(X(uniformCost))} y1={14} y2={52} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="4 3" />
          <text x={px(Math.min(X(uniformCost) + 4, w - padR))} y={px(narrow ? 78 : 80)} textAnchor={X(uniformCost) > w - 130 ? 'end' : 'start'} style={{ ...txt, fill: 'var(--ink-2)' }}>
            {`q uniforme: log K = ${num(uniformCost, 2)}`}
          </text>
          <text x={px(Math.min(X(total) + 6, w - padR))} y={11} textAnchor={X(total) > w - 70 ? 'end' : 'start'} style={{ ...txt, fill: 'var(--ink)', fontWeight: 700 }}>
            {num(total, 2)}
          </text>
        </svg>
        <div style={{ display: 'flex', gap: '1.1rem', flexWrap: 'wrap', margin: '0.1rem 0 0 0.25rem', font: '400 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
          <span>
            <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: C_FLOOR, marginRight: 6 }} aria-hidden="true" />
            {en ? 'irreducible floor' : 'suelo irreducible'}
          </span>
          <span>
            <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: C_EXCESS, marginRight: 6 }} aria-hidden="true" />
            {en ? 'excess due to model mismatch' : 'exceso por modelar mal'}
          </span>
        </div>
      </div>
    </Widget>
  );
}
