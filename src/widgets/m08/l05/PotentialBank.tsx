import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, Player, useStepper, useWidth, Legend } from '@/widgets/kit';
import { amortBound, num, px, simulateArray, type GrowPolicy } from './lib';

/*
  Interactivo 1 de m08-l05: «La cuenta bancaria del potencial».
  Pregunta: si un append a veces copia todo el array, ¿por qué el coste por operación es constante?
  Se reproduce una secuencia de append sobre un array dinámico. Arriba, el coste real de cada operación (picos en cada
  redimensionado) frente al coste amortizado (línea plana). Abajo, el potencial Φ: se llena un poco en cada append barato
  y se vacía justo al pagar la copia. El factor de crecimiento g es ajustable: g más pequeño gasta menos memoria y cobra
  más por operación. Con crecimiento aditivo (+k) el coste medio crece sin cota.
*/

const C_REAL = 'var(--viz-1)';
const C_COPY = 'var(--viz-2)';
const C_PHI = 'var(--viz-3)';
const C_AMORT = 'var(--viz-5)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

function niceTicks(max: number): number[] {
  if (max <= 0) return [0];
  const raw = max / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = 0; v <= max + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

export default function PotentialBank({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<'mul' | 'add'>('mul');
  const [g, setG] = useState(2);
  const [k, setK] = useState(4);
  const [N, setN] = useState(40);
  const [log, setLog] = useState(false);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const policy: GrowPolicy = mode === 'mul' ? { kind: 'mul', g } : { kind: 'add', k };
  const steps = useMemo(() => simulateArray(N, policy), [N, mode, g, k]); // eslint-disable-line react-hooks/exhaustive-deps
  const stepper = useStepper(N + 1, { interval: 140, startAtEnd: true });
  const s = Math.min(stepper.step, N);
  const cur = s > 0 ? steps[s - 1] : null;
  const prevPhi = s > 1 ? steps[s - 2].phi : 0;

  const capMax = Math.max(1, ...steps.map((x) => x.cap));
  const costMax = Math.max(4, ...steps.map((x) => x.cost));
  const mean = steps.map((x, i) => x.total / (i + 1));
  const bound = mode === 'mul' ? amortBound(g) : null;
  const phiMax = Math.max(1, ...steps.map((x) => x.phi));
  const meanMax = Math.max(2, ...mean) * 1.08;

  // ---------- geometría ----------
  const mL = 34;
  const mR = 10;
  const iw = W - mL - mR;
  const bw = iw / N;
  const X = (i: number) => mL + (i - 0.5) * bw; // centro de la barra i (1-based)
  const hStrip = 40;
  const hA = 150;
  const hB = 104;
  const gap = 26;
  const yStrip = 4;
  const yA = yStrip + hStrip + gap;
  const yB = yA + hA + gap + 6;
  const H = yB + hB + 22;

  const lo = Math.log10(0.7);
  const yCost = (c: number) => {
    if (log) return yA + hA - ((Math.log10(Math.max(c, 0.7)) - lo) / (Math.log10(costMax) - lo)) * hA;
    return yA + hA - (c / costMax) * hA;
  };
  const yPhi = (v: number) => yB + hB - (v / phiMax) * hB;
  const yMean = (v: number) => yB + hB - (v / meanMax) * hB;

  // ---------- tira del array ----------
  const capNow = cur ? cur.cap : 0;
  const numNow = cur ? cur.n : 0;
  const stripW = iw;
  const unit = stripW / capMax;
  const cells = capNow > 0 && capNow <= 48;

  const costTicks = log ? [1, 10, 100, 1000].filter((v) => v <= costMax * 1.01) : niceTicks(costMax);
  const phiTicks = niceTicks(phiMax);
  const meanTicks = niceTicks(meanMax);
  const xTicks = [1, ...[0.25, 0.5, 0.75, 1].map((f) => Math.round(f * N))].filter((v, i, a) => v >= 1 && a.indexOf(v) === i);

  const amort = cur ? cur.cost + cur.phi - prevPhi : 0;
  const waste = cur ? 1 - cur.n / cur.cap : 0;

  const status = (() => {
    if (!cur) return { tone: 'info' as const, text: en ? 'The array is empty with capacity 0. Press ▶ or step forward: each append writes an element and, if there is no space, copies everything to a larger array.' : 'El array está vacío y tiene capacidad 0. Pulsa ▶ o avanza: cada append escribe un elemento y, si no hay sitio, copia todo a un array mayor.' };
    if (cur.grew && cur.copied > 0)
      return { tone: 'warn' as const, text: en ? `Append ${cur.n} found a full array: it copied ${cur.copied} elements and capacity grew from ${cur.capBefore} to ${cur.cap}. Actual cost ${cur.cost}; ${mode === 'mul' ? `potential fell from ${num(prevPhi, 1)} to ${num(cur.phi, 1)}, so amortized cost was ${num(amort, 2)}.` : 'expansions occur every k appends and each copies more than the last.'}` : `El append ${cur.n} encontró el array lleno: copió ${cur.copied} elementos y la capacidad pasó de ${cur.capBefore} a ${cur.cap}. Coste real ${cur.cost}; ${mode === 'mul' ? `el potencial bajó de ${num(prevPhi, 1)} a ${num(cur.phi, 1)}, así que el coste amortizado fue ${num(amort, 2)}.` : 'las ampliaciones llegan cada k appends y cada una copia más que la anterior.'}` };
    return { tone: 'good' as const, text: en ? `Append ${cur.n} costs ${cur.cost}. ${mode === 'mul' ? `Φ rises by ${num(cur.phi - prevPhi, 2)} (the credit saved for the next copy), and amortized cost is ${num(amort, 2)}.` : 'It is cheap, but the cumulative average keeps rising.'}` : `El append ${cur.n} cuesta ${cur.cost}. ${mode === 'mul' ? `Φ sube ${num(cur.phi - prevPhi, 2)} (la «cuota» ahorrada para la próxima copia) y el coste amortizado es ${num(amort, 2)}.` : 'Es barato, pero la media acumulada no deja de subir.'}` };
  })();

  const reset = () => {
    setMode('mul');
    setG(2);
    setK(4);
    setN(40);
    setLog(false);
    stepper.setPlaying(false);
    stepper.setStep(40);
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Press ▶ and watch Φ fill between spikes and empty when it pays for copying. Lower g toward 1.1: memory use falls but the charge rises. Switch to “Add +k” and the average grows without bound." : "Pulsa ▶ y mira cómo Φ se llena entre picos y se vacía al pagar la copia. Baja g hacia 1.1: gastas menos memoria, pero la cuota sube. Pasa a «Sumar +k» y la media escapa."}
      controls={
        <>
          <Segmented
            label={en ? "Growth policy" : "Política de crecimiento"}
            value={mode}
            options={[
              { value: 'mul', label: en ? 'Multiply ×g' : 'Multiplicar ×g' },
              { value: 'add', label: en ? 'Add +k' : 'Sumar +k' },
            ]}
            onChange={(v) => setMode(v)}
          />
          {mode === 'mul' ? (
            <Slider label={en ? "Factor $g$" : "Factor $g$"} value={g} min={1.1} max={4} step={0.05} onChange={setG} format={(v) => num(v, 2)} color={C_COPY} />
          ) : (
            <Slider label={en ? "Increment $k$" : "Incremento $k$"} value={k} min={1} max={16} step={1} onChange={setK} format={(v) => String(v)} color={C_COPY} />
          )}
          <Slider
            label={en ? "Operations $N$" : "Operaciones $N$"}
            value={N}
            min={10}
            max={300}
            step={1}
            onChange={(v) => {
              setN(v);
              stepper.setStep(v);
            }}
            format={(v) => String(v)}
          />
          <Toggle label={en ? "Logarithmic cost scale" : "Escala logarítmica del coste"} checked={log} onChange={setLog} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Actual cost $c_i$" : "Coste real $c_i$"} value={cur ? String(cur.cost) : '·'} color={C_REAL} />
          <Readout label={en ? "Amortized cost" : "Coste amortizado"} value={mode === 'mul' ? (cur ? num(amort, 2) : '·') : (en ? 'unbounded' : 'sin cota')} color={C_AMORT} emphasis />
          <Readout label={en ? "Bound $(2g-1)/(g-1)$" : "Cota $(2g-1)/(g-1)$"} value={bound === null ? '∞' : num(bound, 2)} />
          <Readout label={en ? "Potential $\\Phi$" : "Potencial $\\Phi$"} value={mode === 'mul' ? (cur ? num(cur.phi, 1) : '0') : (en ? 'n/a' : 'n/d')} color={C_PHI} />
          <Readout label={en ? "Total $T(n)$ and mean $T/n$" : "Total $T(n)$ y media $T/n$"} value={cur ? `${cur.total} · ${num(cur.total / cur.n, 2)}` : '·'} />
          <Readout label={en ? "Size and capacity" : "Tamaño y capacidad"} value={cur ? `${cur.n} ${en ? 'of' : 'de'} ${cur.cap}` : (en ? '0 of 0' : '0 de 0')} />
          <Readout label={en ? "Unused memory" : "Memoria ociosa"} value={cur ? `${num(100 * waste, 0)} %` : '·'} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "Actual cost, amortized cost and potential of an append sequence" : "Coste real, coste amortizado y potencial de una secuencia de append"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* ---- tira del array ---- */}
          <text x={mL} y={yStrip + 9} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? 'Array now' : 'El array ahora'} ({numNow} {en ? 'of' : 'de'} {capNow})
          </text>
          <g transform={`translate(${mL} ${yStrip + 16})`}>
            <rect x={0} y={0} width={px(stripW)} height={18} rx={3} fill="var(--surface-3)" opacity={0.55} />
            {capNow > 0 && (
              <rect x={0} y={0} width={px(capNow * unit)} height={18} rx={3} fill="none" stroke="var(--ink-3)" strokeWidth={1.2} />
            )}
            {capNow > 0 && !cells && <rect x={0} y={0} width={px(numNow * unit)} height={18} rx={3} fill={C_REAL} opacity={0.85} />}
            {cells &&
              Array.from({ length: capNow }, (_, j) => (
                <rect key={j} x={px(j * unit + 0.8)} y={1.5} width={px(Math.max(1, unit - 1.6))} height={15} rx={2} fill={j < numNow ? (cur?.grew && j === numNow - 1 ? C_AMORT : cur?.grew ? C_COPY : C_REAL) : 'var(--surface)'} opacity={j < numNow ? 0.85 : 1} stroke={j < numNow ? 'none' : 'var(--line-strong)'} />
              ))}
          </g>

          {/* ---- panel A: coste real ---- */}
          <text x={mL} y={yA - 8} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? 'Cost of each append' : 'Coste de cada append'} {log ? (en ? '(log scale)' : '(escala log)') : ''}
          </text>
          {costTicks.map((v) => (
            <g key={`ca${v}`}>
              <line x1={mL} x2={W - mR} y1={px(yCost(v))} y2={px(yCost(v))} stroke="var(--line)" />
              <text x={mL - 6} y={px(yCost(v) + 3.5)} textAnchor="end" style={txt}>
                {v}
              </text>
            </g>
          ))}
          {steps.map((st, idx) => {
            const i = idx + 1;
            const past = i <= s;
            const c = st.grew && st.copied > 0 ? C_COPY : C_REAL;
            return (
              <line
                key={i}
                x1={px(X(i))}
                x2={px(X(i))}
                y1={px(yA + hA)}
                y2={px(yCost(st.cost))}
                stroke={past ? c : 'var(--ink-muted)'}
                strokeWidth={Math.max(1, Math.min(5, bw * 0.7))}
                opacity={past ? 0.95 : 0.22}
              />
            );
          })}
          {bound !== null && (
            <g>
              <line x1={mL} x2={W - mR} y1={px(yCost(bound))} y2={px(yCost(bound))} stroke={C_AMORT} strokeWidth={2} strokeDasharray="6 4" />
              <text x={W - mR - 2} y={px(yCost(bound) - 5)} textAnchor="end" style={{ ...txt, fill: 'var(--ink)', fontWeight: 600, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3.5, strokeLinejoin: 'round' }}>
                {en ? 'amortized cost' : 'coste amortizado'} ≤ {num(bound, 2)}
              </text>
            </g>
          )}
          {s > 0 && (
            <polyline
              fill="none"
              stroke="var(--ink)"
              strokeWidth={1.6}
              opacity={0.75}
              points={mean
                .slice(0, s)
                .map((v, idx) => `${px(X(idx + 1))},${px(yCost(v))}`)
                .join(' ')}
            />
          )}
          <line x1={px(X(Math.max(s, 1)))} x2={px(X(Math.max(s, 1)))} y1={yA} y2={yA + hA} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" opacity={s > 0 ? 1 : 0} />

          {/* ---- panel B: potencial o media ---- */}
          <text x={mL} y={yB - 10} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {mode === 'mul' ? (en ? 'Potential Φ: coins saved for the next copy' : 'Potencial Φ: monedas guardadas para la próxima copia') : (en ? 'Cumulative mean cost T(i)/i: does not stabilize' : 'Coste medio acumulado T(i)/i: no se estabiliza')}
          </text>
          {(mode === 'mul' ? phiTicks : meanTicks).map((v) => (
            <g key={`cb${v}`}>
              <line x1={mL} x2={W - mR} y1={px(mode === 'mul' ? yPhi(v) : yMean(v))} y2={px(mode === 'mul' ? yPhi(v) : yMean(v))} stroke="var(--line)" />
              <text x={mL - 6} y={px((mode === 'mul' ? yPhi(v) : yMean(v)) + 3.5)} textAnchor="end" style={txt}>
                {v}
              </text>
            </g>
          ))}
          {mode === 'mul' ? (
            <>
              <path
                d={`M ${px(X(1))} ${px(yB + hB)} ${steps.map((st, idx) => `L ${px(X(idx + 1))} ${px(yPhi(st.phi))}`).join(' ')} L ${px(X(N))} ${px(yB + hB)} Z`}
                fill={C_PHI}
                opacity={0.1}
              />
              <polyline fill="none" stroke="var(--ink-muted)" strokeWidth={1.2} opacity={0.5} points={steps.map((st, idx) => `${px(X(idx + 1))},${px(yPhi(st.phi))}`).join(' ')} />
              {s > 0 && (
                <>
                  <path d={`M ${px(X(1))} ${px(yB + hB)} ${steps.slice(0, s).map((st, idx) => `L ${px(X(idx + 1))} ${px(yPhi(st.phi))}`).join(' ')} L ${px(X(s))} ${px(yB + hB)} Z`} fill={C_PHI} opacity={0.3} />
                  <polyline fill="none" stroke={C_PHI} strokeWidth={2} strokeLinejoin="round" points={steps.slice(0, s).map((st, idx) => `${px(X(idx + 1))},${px(yPhi(st.phi))}`).join(' ')} />
                  <circle cx={px(X(s))} cy={px(yPhi(steps[s - 1].phi))} r={4.5} fill={C_PHI} stroke="var(--viz-surface)" strokeWidth={2} />
                </>
              )}
            </>
          ) : (
            <>
              <polyline fill="none" stroke="var(--ink-muted)" strokeWidth={1.2} opacity={0.5} points={mean.map((v, idx) => `${px(X(idx + 1))},${px(yMean(v))}`).join(' ')} />
              {s > 0 && (
                <>
                  <polyline fill="none" stroke={C_AMORT} strokeWidth={2} strokeLinejoin="round" points={mean.slice(0, s).map((v, idx) => `${px(X(idx + 1))},${px(yMean(v))}`).join(' ')} />
                  <circle cx={px(X(s))} cy={px(yMean(mean[s - 1]))} r={4.5} fill={C_AMORT} stroke="var(--viz-surface)" strokeWidth={2} />
                </>
              )}
            </>
          )}
          <line x1={mL} x2={W - mR} y1={yB + hB} y2={yB + hB} stroke="var(--axis, var(--line-strong))" />
          {xTicks.map((v) => (
            <text key={`x${v}`} x={px(X(v))} y={yB + hB + 14} textAnchor="middle" style={txt}>
              {v}
            </text>
          ))}
        </svg>
        <div style={{ margin: '0.1rem 0 0.35rem 0.25rem' }}>
          <Player stepper={stepper} label={(q) => (q === 0 ? (en ? 'Empty' : 'Vacío') : `Append ${q} ${en ? 'of' : 'de'} ${N}`)} />
        </div>
        <div style={{ margin: '0 0 0 0.25rem' }}>
          <Legend
            items={[
              { label: en ? 'actual cost (orange: copy)' : 'coste real (naranja: copia)', color: C_REAL, kind: 'area' },
              ...(mode === 'mul' ? [{ label: en ? 'amortized bound' : 'cota amortizada', color: C_AMORT, kind: 'dash' as const }] : []),
              { label: en ? 'cumulative mean' : 'media acumulada', color: 'var(--ink)', kind: 'line' },
              ...(mode === 'mul' ? [{ label: en ? 'potential Φ' : 'potencial Φ', color: C_PHI, kind: 'area' as const }] : []),
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
