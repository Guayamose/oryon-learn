import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Player, useStepper, LineChart, Legend } from '@/widgets/kit';
import { sinkhornSeq, rng, num, panelTitle, SvgText, seqColor, useWidth, useNarrow, p2, type M } from './lib';

/*
  Interactivo «Sinkhorn reparte los prototipos» de m12-l23.
  Pregunta: ¿cómo convierte Sinkhorn-Knopp unas puntuaciones que mandan todo el lote a un prototipo en un reparto
  equilibrado, y qué controla ε?
  B = 24 representaciones unitarias en la circunferencia, concentradas alrededor del prototipo 1 (ángulo 0), y K = 4
  prototipos a 0°, 90°, 180° y 270°. Puntuaciones S_kb = cos(θ_b − φ_k). Paso 0: softmax de cada muestra con
  temperatura ε. Pasos impares: cada prototipo (fila) se reescala a masa 1/K. Pasos pares: cada muestra (columna) a 1/B.
*/

const B = 24;
const K = 4;
const HALF = 20;
const PCOL = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)'];
const PHI = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
const JITTER = (() => {
  const g = rng(5);
  return Array.from({ length: B }, () => g.uniform() - 0.5);
})();

export default function SinkhornBalance({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [spread, setSpread] = useState(0.3);
  const [le, setLe] = useState(Math.log10(0.05));
  const eps = 10 ** le;
  const theta = useMemo(() => Array.from({ length: B }, (_, b) => Math.PI * spread * (-1 + (2 * b) / (B - 1)) + 0.06 * JITTER[b]), [spread]);
  const S: M = useMemo(() => PHI.map((ph) => theta.map((t) => Math.cos(t - ph))), [theta]);
  const seq = useMemo(() => sinkhornSeq(S, eps, HALF), [S, eps]);
  const stepper = useStepper(HALF + 1, { interval: 550 });
  const [ref, w] = useWidth<HTMLDivElement>(520, 260);
  const step = Math.min(stepper.step, HALF);
  const Q = seq[step];

  const loads = (q: M) => q.map((row) => row.reduce((a, b) => a + b, 0) * K); // 1 = equilibrio
  const L = loads(Q);
  const L0 = loads(seq[0]);
  const codes = Array.from({ length: B }, (_, b) => Q.map((row) => row[b] * B)); // código de cada muestra (columna · B)
  const colSum = codes.map((c) => c.reduce((a, b) => a + b, 0));
  const arg = codes.map((c) => c.indexOf(Math.max(...c)));
  const counts = PHI.map((_, k) => arg.filter((a) => a === k).length);
  const ent = codes.reduce((s, c, b) => s - c.reduce((t, q) => (q > 0 ? t + (q / colSum[b]) * Math.log(q / colSum[b]) : t), 0), 0) / B;
  const dev = (q: M) => {
    const l = loads(q);
    const cs = Array.from({ length: B }, (_, b) => q.reduce((s, row) => s + row[b], 0) * B);
    return Math.max(...l.map((v) => Math.abs(v - 1)), ...cs.map((v) => Math.abs(v - 1)));
  };
  const conv = seq.map((q, s) => [s, Math.max(1e-6, dev(q))] as [number, number]);

  const reset = () => {
    setSpread(0.3);
    setLe(Math.log10(0.05));
    stepper.reset();
  };

  const W = Math.max(260, w);
  const side = Math.min(narrow ? W : W * 0.48, 290);
  const R = side / 2 - 30;
  const cx = side / 2;
  const cy = side / 2;
  const at = (t: number, r = R): [number, number] => [p2(cx + r * Math.cos(t)), p2(cy - r * Math.sin(t))];
  const barW = narrow ? W - 10 : Math.max(160, W - side - 24);
  const barH = narrow ? 150 : side - 20;
  const maxLoad = Math.max(2, ...L0, ...L) * 1.05;
  const order = theta.map((t, b) => [t, b] as [number, number]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const hmW = W - 30;
  const cw = hmW / B;
  const ch = 18;

  const stepLabel = (s: number) => (s === 0 ? (en ? "step 0: softmax per sample" : 'paso 0: softmax por muestra') : s % 2 === 1 ? (en ? `step ${s}: rows to 1/K` : `paso ${s}: filas a 1/K`) : (en ? `step ${s}: columns to 1/B` : `paso ${s}: columnas a 1/B`));

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Play the iterations or advance one step at a time. Use the first slider to narrow or widen the batch, then change ε." : "Reproduce las iteraciones o avanza paso a paso. Concentra o abre el lote con el primer deslizador y cambia ε."}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={stepLabel} />
          <Slider label={en ? "Batch spread (fraction of π)" : "Apertura del lote (fracción de π)"} value={spread} min={0.05} max={1} step={0.01} onChange={setSpread} format={(v) => `±${num(v * 180, 0)}°`} />
          <Slider label={en ? "Entropy regularization $\\varepsilon$" : "Regularización entrópica $\\varepsilon$"} value={le} min={-2} max={0} step={0.02} onChange={setLe} format={(v) => num(10 ** v, 3)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Step" : "Paso"} value={String(step)} />
          <Readout label={en ? "Largest normalized mass (1 = balanced)" : "Mayor masa normalizada (1 = equilibrio)"} value={num(Math.max(...L), 2)} emphasis />
          <Readout label={en ? "Samples per prototype (largest code entry)" : "Muestras por prototipo (máximo del código)"} value={counts.join('  ')} />
          <Readout label={en ? "Largest deviation from target marginals" : "Mayor desviación de las marginales"} value={num(dev(Q), 4)} />
          <Readout label={en ? "Mean / maximum entropy (nats)" : "Entropía media / máximo (nats)"} value={`${num(ent, 3)} / ${num(Math.log(K), 3)}`} />
          {step === 0 && Math.max(...L0) > 2 && (
            <Callout tone="warn">
              <RichText text={(en ? `Without equal allocation, prototype 1 takes ${num((Math.max(...L0) / K) * 100, 0)}% of the mass. Training to predict these codes pushes the whole batch toward one prototype.` : `Sin equipartición, el prototipo 1 se lleva ${num((Math.max(...L0) / K) * 100, 0)} % de la masa: entrenar a predecir estos códigos empuja todo el lote hacia el mismo prototipo.`)} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={en ? "Batch and prototypes (color marks the dominant prototype in the code)" : "Lote y prototipos (color: prototipo dominante del código)"} />
            </div>
            <svg viewBox={`0 0 ${p2(side)} ${p2(side)}`} width={p2(side)} height={p2(side)} role="img" aria-label={en ? "Representations and prototypes on the unit circle" : "Representaciones y prototipos en la circunferencia"} style={{ display: 'block', maxWidth: '100%' }}>
              <circle cx={cx} cy={cy} r={p2(R)} fill="none" stroke="var(--viz-grid)" strokeWidth={1.5} />
              {PHI.map((ph, k) => {
                const [x, y] = at(ph, R + 16);
                const [x0, y0] = at(ph, R);
                return (
                  <g key={k}>
                    <line x1={cx} y1={cy} x2={x0} y2={y0} stroke={PCOL[k]} strokeDasharray="3 3" opacity={0.5} />
                    <rect x={p2(x - 6)} y={p2(y - 6)} width={12} height={12} transform={`rotate(45 ${x} ${y})`} fill={PCOL[k]} />
                    <SvgText x={x + (Math.cos(ph) > 0.5 ? 12 : Math.cos(ph) < -0.5 ? -12 : 0)} y={y + (Math.sin(ph) > 0.5 ? -10 : Math.sin(ph) < -0.5 ? 20 : 4)} anchor={Math.cos(ph) > 0.5 ? 'start' : Math.cos(ph) < -0.5 ? 'end' : 'middle'} size={11} color="var(--ink-2)">
                      {`c${k + 1}`}
                    </SvgText>
                  </g>
                );
              })}
              {theta.map((t, b) => {
                const [x, y] = at(t);
                const c = codes[b];
                const pm = Math.max(...c) / colSum[b];
                return <circle key={b} cx={x} cy={y} r={5} fill={PCOL[arg[b]]} opacity={p2(0.35 + 0.65 * pm)} stroke="var(--viz-surface)" strokeWidth={1} />;
              })}
            </svg>
          </div>
          <div style={{ minWidth: 0, flex: narrow ? '1 1 100%' : '1 1 0' }}>
            <div style={panelTitle}>
              <RichText text={en ? "Mass of each prototype (outline at step 0)" : "Masa de cada prototipo (contorno: paso 0)"} />
            </div>
            <svg viewBox={`0 0 ${p2(barW)} ${p2(barH)}`} width={p2(barW)} height={p2(barH)} role="img" aria-label={en ? "Mass assigned to each prototype" : "Masa asignada a cada prototipo"} style={{ display: 'block', maxWidth: '100%' }}>
              <line x1={0} x2={p2(barW)} y1={p2(barH - 20)} y2={p2(barH - 20)} stroke="var(--viz-axis)" />
              {(() => {
                const y1 = p2(barH - 20 - (1 / maxLoad) * (barH - 40));
                return (
                  <>
                    <line x1={0} x2={p2(barW)} y1={y1} y2={y1} stroke="var(--ink-3)" strokeDasharray="4 3" />
                    <SvgText x={barW - 2} y={y1 - 4} anchor="end" size={10} color="var(--ink-3)">
                      {en ? "balance" : "equilibrio"}
                    </SvgText>
                  </>
                );
              })()}
              {L.map((v, k) => {
                const bw = barW / K;
                const hh = p2((v / maxLoad) * (barH - 40));
                const h0 = p2((L0[k] / maxLoad) * (barH - 40));
                return (
                  <g key={k}>
                    <rect x={p2(k * bw + bw * 0.2)} y={p2(barH - 20 - hh)} width={p2(bw * 0.6)} height={hh} fill={PCOL[k]} opacity={0.85} rx={2} />
                    <rect x={p2(k * bw + bw * 0.2)} y={p2(barH - 20 - h0)} width={p2(bw * 0.6)} height={h0} fill="none" stroke="var(--ink-2)" strokeDasharray="3 2" rx={2} />
                    <SvgText x={k * bw + bw / 2} y={barH - 20 - Math.max(hh, h0) - 4} anchor="middle" size={10} weight={500}>
                      {num(v, 2)}
                    </SvgText>
                    <SvgText x={k * bw + bw / 2} y={barH - 5} anchor="middle" size={11} color="var(--ink-2)">{`c${k + 1}`}</SvgText>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
        <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
          <RichText text={en ? "Codes $\\vb{q}_b$ (columns of $B\\mat{Q}$), with samples sorted by angle" : "Códigos $\\vb{q}_b$ (columnas de $B\\mat{Q}$), con las muestras ordenadas por ángulo"} />
        </div>
        <svg viewBox={`0 0 ${p2(W)} ${p2(K * ch + 8)}`} width={p2(W)} height={p2(K * ch + 8)} role="img" aria-label={en ? "Code matrix" : "Matriz de códigos"} style={{ display: 'block', maxWidth: '100%' }}>
          {PHI.map((_, k) => (
            <g key={k}>
              <SvgText x={2} y={k * ch + ch / 2 + 8} size={10} color="var(--ink-2)">{`c${k + 1}`}</SvgText>
              {order.map((b, i) => (
                <rect key={b} x={p2(28 + i * cw)} y={p2(4 + k * ch)} width={p2(Math.max(1, cw - 1))} height={ch - 2} fill={seqColor(codes[b][k], PCOL[k])} rx={1.5} />
              ))}
            </g>
          ))}
        </svg>
        <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
          <RichText text={en ? "Marginal error at each step (log scale)" : "Error de las marginales en cada paso (escala logarítmica)"} />
        </div>
        <LineChart series={[{ name: 'error', color: 'var(--ink-2)', points: conv }]} height={140} marker={step} x={{ label: (en ? "step" : 'paso'), domain: [0, HALF] }} y={{ label: (en ? "max. deviation" : 'máx. desviación'), log: true, domain: [1e-6, 10] }} />
        <Legend items={PCOL.map((c, k) => ({ label: (en ? `prototype c${k + 1}` : `prototipo c${k + 1}`), color: c, kind: 'dot' as const }))} />
        <details>
          <summary>{en ? 'Sample assignments and codes' : 'Asignaciones y códigos por muestra'}</summary>
          <p>{en ? 'On narrow screens, scroll the table horizontally.' : 'En pantallas estrechas, desplaza la tabla horizontalmente.'}</p>
          <div role="region" aria-label={en ? 'Sample assignments' : 'Asignaciones por muestra'} tabIndex={0} style={{ maxWidth: '100%', overflowX: 'auto', maxHeight: 280, overflowY: 'auto' }}>
            <table style={{ display: 'table', maxWidth: 'none', width: 'max-content', minWidth: '100%', whiteSpace: 'nowrap' }}><thead><tr><th scope="col" style={{ position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 1 }}>{en ? 'Sample' : 'Muestra'}</th><th scope="col">{en ? 'Angle (rad)' : 'Ángulo (rad)'}</th><th scope="col">{en ? 'Largest code' : 'Código máximo'}</th>{PHI.map((_, k) => <th scope="col" key={k}>{`c${k + 1}`}</th>)}</tr></thead>
              <tbody>{order.map((b) => <tr key={b}><th scope="row" style={{ position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 1 }}>{b + 1}</th><td>{num(theta[b], 3)}</td><td>{`c${arg[b] + 1}`}</td>{codes[b].map((v, k) => <td key={k}>{num(v, 3)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </details>
      </div>
    </Widget>
  );
}
