import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, Legend, RichText } from '@/widgets/kit';
import { clamp, log2, logit2, num, oddsText, pctAuto, r2, sigmoid2, svgHalo, svgText, useNarrow, useWidth } from './lib';

/*
  Interactivo 2 de m04-l02: acumulador de evidencia en log-odds.
  Pregunta: ¿qué pasa al sumar señales cuando no son independientes dado el estado real?
  Cada detector tiene sensibilidad y tasa de falsos positivos, es decir, un cociente de verosimilitud (LR). Bajo
  independencia condicional, log-odds posterior = log-odds a priori + Σ log LR. El lector activa detectores, fija
  si saltan o callan y cuántas réplicas casi idénticas hay de cada uno. El modelo ingenuo suma todas las réplicas; el
  correcto usa la verosimilitud conjunta de las réplicas, cada una de las cuales repite con probabilidad ρ el
  resultado de una observación compartida.
  Dos cascadas sobre el mismo eje (con la probabilidad correspondiente) muestran cuánta evidencia se cuenta de más.
*/

type Status = 'off' | 'alert' | 'quiet';
interface Det {
  key: string;
  short: string;
  name: string;
  se: number;
  fpr: number;
}
const DETS: Det[] = [
  { key: 'regla', short: 'Regla', name: 'Regla estática', se: 0.8, fpr: 0.1 },
  { key: 'taint', short: 'Flujo', name: 'Análisis de flujo', se: 0.6, fpr: 0.02 },
  { key: 'patron', short: 'Patrón', name: 'Patrón conocido', se: 0.7, fpr: 0.05 },
  { key: 'modelo', short: 'Modelo', name: 'Puntuación de modelo', se: 0.9, fpr: 0.2 },
];

interface State {
  status: Status[];
  copies: number[];
}
const PRESETS: Record<string, State> = {
  redundant: { status: ['alert', 'off', 'alert', 'alert'], copies: [3, 1, 1, 1] },
  diverse: { status: ['alert', 'alert', 'alert', 'alert'], copies: [1, 1, 1, 1] },
  mixed: { status: ['alert', 'quiet', 'alert', 'quiet'], copies: [2, 1, 2, 1] },
};

/** log2 de la razón de verosimilitud de una sola observación. */
const llr1 = (d: Det, s: Status) => (s === 'alert' ? log2(d.se / d.fpr) : log2((1 - d.se) / (1 - d.fpr)));

/**
 * Verosimilitud conjunta de m réplicas que dan todas el mismo resultado s. Cada réplica repite con probabilidad rho
 * el resultado Z de una observación compartida (Z ~ respuesta del detector dada la clase) y con probabilidad 1 − rho
 * es una observación independiente de la misma respuesta.
 */
function groupLik(d: Det, s: Status, m: number, rho: number, real: boolean) {
  const p1 = real ? d.se : d.fpr;
  const pz = [1 - p1, p1];
  const sv = s === 'alert' ? 1 : 0;
  let tot = 0;
  for (const z of [0, 1]) tot += pz[z] * (rho * (sv === z ? 1 : 0) + (1 - rho) * pz[sv]) ** m;
  return tot;
}
const llrGroup = (d: Det, s: Status, m: number, rho: number) => log2(groupLik(d, s, m, rho, true) / groupLik(d, s, m, rho, false));

interface Row {
  label: string;
  from: number;
  to: number;
  kind: 'prior' | 'step' | 'total';
  value: number;
}

const PROB_TICKS: [number, string][] = [
  [0.001, '0.1 %'],
  [0.01, '1 %'],
  [0.1, '10 %'],
  [0.5, '50 %'],
  [0.9, '90 %'],
  [0.99, '99 %'],
  [0.999, '99.9 %'],
];
const DOM = 12;
/* Los posteriores llevan colores propios: el rojo y el azul ya significan evidencia a favor y en contra. */
const C_NAIVE = 'var(--viz-7)';
const C_TRUE = 'var(--viz-3)';

export default function LogOddsAccumulator({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const detectorName = (key: string) => ({regla:'Static rule',taint:'Flow analysis',patron:'Known pattern',modelo:'Model score'} as Record<string,string>)[key];
  const detectorShort = (key: string) => ({regla:'Rule',taint:'Flow',patron:'Pattern',modelo:'Model'} as Record<string,string>)[key];
  const [lp, setLp] = useState(-2);
  const [rho, setRho] = useState(0.8);
  const [st, setSt] = useState<State>(PRESETS.redundant);
  const [preset, setPreset] = useState<string>('redundant');
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(640, 260);

  const prior = 10 ** lp;
  const priorBits = logit2(prior);

  const { naive, truth } = useMemo(() => {
    const mk = (kind: 'naive' | 'true') => {
      const rows: Row[] = [{ label: en?'Prior':'A priori', from: 0, to: priorBits, kind: 'prior', value: priorBits }];
      let cum = priorBits;
      DETS.forEach((d, i) => {
        const s = st.status[i];
        if (s === 'off') return;
        const m = st.copies[i];
        const v = kind === 'naive' ? m * llr1(d, s) : llrGroup(d, s, m, rho);
        rows.push({ label: `${en?detectorShort(d.key):d.short} ×${m} · ${s === 'alert' ? (en?'alert':'alerta') : (en?'silent':'silencio')}`, from: cum, to: cum + v, kind: 'step', value: v });
        cum += v;
      });
      rows.push({ label: 'Posterior', from: 0, to: cum, kind: 'total', value: cum });
      return rows;
    };
    return { naive: mk('naive'), truth: mk('true') };
  }, [priorBits, st, rho, en]);

  const totN = naive[naive.length - 1].to;
  const totT = truth[truth.length - 1].to;
  const pN = sigmoid2(totN);
  const pT = sigmoid2(totT);
  const excess = totN - totT;
  const active = st.status.filter((s) => s !== 'off').length;

  /* ------------------------- geometría ------------------------- */
  const LW = narrow ? 112 : 150;
  const RP = 14;
  const BW = Math.max(120, W - LW - RP);
  const X = (v: number) => LW + ((clamp(v, -DOM, DOM) + DOM) / (2 * DOM)) * BW;
  const rowH = narrow ? 20 : 22;
  const gap = 5;
  const titleH = 20;
  const panelH = (rows: Row[]) => titleH + rows.length * (rowH + gap);
  const topPad = 6;
  const yN = topPad;
  const yT = yN + panelH(naive) + 12;
  const axisY = yT + panelH(truth) + 4;
  const H = axisY + 46;

  const setStatus = (i: number, s: Status) => {
    setPreset('custom');
    setSt((p) => ({ ...p, status: p.status.map((x, j) => (j === i ? s : x)) }));
  };
  const setCopies = (i: number, dlt: number) => {
    setPreset('custom');
    setSt((p) => ({ ...p, copies: p.copies.map((x, j) => (j === i ? clamp(x + dlt, 1, 4) : x)) }));
  };

  const fmtBits = (v: number, sign = true) => `${v >= 0 && sign ? '+' : ''}${num(v, 1)}`;

  const panel = (rows: Row[], y0: number, title: string, accent: string) => (
    <g transform={`translate(0 ${y0})`}>
      <text x={LW - 8} y={11} textAnchor="start" style={{ ...svgText, fontWeight: 700, fill: 'var(--ink)', fontSize: 12 }}>
        {title}
      </text>
      {rows.map((r, i) => {
        const y = titleH + i * (rowH + gap);
        const a = Math.min(r.from, r.to);
        const b = Math.max(r.from, r.to);
        const xa = X(a);
        const xb = X(b);
        const color = r.kind === 'prior' ? 'var(--ink-3)' : r.kind === 'total' ? accent : r.value >= 0 ? 'var(--div-pos)' : 'var(--div-neg)';
        const over = Math.abs(r.to) > DOM;
        const next = rows[i + 1];
        const valueText = r.kind === 'total' ? `${fmtBits(r.value)} bits = ${pctAuto(sigmoid2(r.value))}` : r.kind === 'prior' ? `${fmtBits(r.value)} bits` : `${fmtBits(r.value)} bits`;
        const endX = r.value >= 0 || r.kind === 'prior' ? xb : xa;
        const labelRight = r.kind === 'prior' ? r.value >= 0 : r.value >= 0;
        // el texto va fuera de la barra, hacia donde apunta; si no cabe, hacia dentro del lienzo
        const textLen = valueText.length * 6.4;
        let tx = labelRight ? endX + 6 : endX - 6;
        let anchor: 'start' | 'end' = labelRight ? 'start' : 'end';
        if (labelRight && tx + textLen > LW + BW) {
          tx = endX - 6;
          anchor = 'end';
        } else if (!labelRight && tx - textLen < LW) {
          tx = endX + 6;
          anchor = 'start';
        }
        return (
          <g key={i}>
            <text x={LW - 8} y={y + rowH / 2 + 4} textAnchor="end" style={{ ...svgText, fill: r.kind === 'step' ? 'var(--ink-2)' : 'var(--ink)', fontWeight: r.kind === 'step' ? 500 : 700, fontSize: narrow ? 10.5 : 11.5 }}>
              {r.label}
            </text>
            <rect x={r2(xa)} y={y} width={r2(Math.max(xb - xa, 1.5))} height={rowH} rx={3} fill={color} fillOpacity={r.kind === 'total' ? 0.9 : 0.82} />
            {over && (
              <text x={r2(r.to > 0 ? LW + BW - 2 : LW + 2)} y={y + rowH / 2 + 4} textAnchor={r.to > 0 ? 'end' : 'start'} style={{ ...svgText, fill: 'var(--on-accent)', fontWeight: 800 }}>
                {r.to > 0 ? '»' : '«'}
              </text>
            )}
            <text x={r2(tx)} y={y + rowH / 2 + 4} textAnchor={anchor} style={{ ...svgHalo, fontWeight: 700, fill: 'var(--ink)' }}>
              {valueText}
            </text>
            {next && r.kind !== 'total' && next.kind === 'step' && (
              <line x1={r2(X(r.to))} x2={r2(X(r.to))} y1={y + rowH} y2={y + rowH + gap} stroke="var(--ink-3)" strokeWidth={1} />
            )}
            {next && next.kind === 'total' && r.kind === 'step' && <line x1={r2(X(r.to))} x2={r2(X(r.to))} y1={y + rowH} y2={y + rowH + gap} stroke="var(--ink-3)" strokeWidth={1} />}
          </g>
        );
      })}
    </g>
  );

  const detCell = (d: Det, i: number) => (
    <div key={d.key} style={{ minWidth: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.3rem' }}>
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink)' }}>{en?detectorName(d.key):d.name}</div>
      <div style={{ font: '0.72rem var(--font-sans)', color: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}>
        {`LR ${en?'alert':'alerta'} ${num(d.se / d.fpr, 1)} · ${en?'silent':'silencio'} ${num((1 - d.se) / (1 - d.fpr), 2)}`}
      </div>
      {/* el contenedor evita que la regla `span 2` del kit para Segmented cree una columna implícita en esta celda */}
      <div style={{ minWidth: 0 }}>
        <Segmented
          value={st.status[i]}
          onChange={(v) => setStatus(i, v as Status)}
          options={[
            { value: 'off', label: en?'unused':'sin usar' },
            { value: 'alert', label: en?'alert':'alerta' },
            { value: 'quiet', label: en?'silent':'silencio' },
          ]}
        />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', opacity: st.status[i] === 'off' ? 0.45 : 1 }}>
        <Button onClick={() => setCopies(i, -1)} disabled={st.status[i] === 'off' || st.copies[i] <= 1} title={en?'One fewer copy':'Una réplica menos'}>
          −
        </Button>
        <span style={{ font: '600 0.82rem var(--font-sans)', minWidth: '5.5rem', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{`${st.copies[i]} ${st.copies[i] === 1 ? (en?'copy':'copia') : (en?'copies':'copias')}`}</span>
        <Button onClick={() => setCopies(i, 1)} disabled={st.status[i] === 'off' || st.copies[i] >= 4} title={en?'One more copy':'Una réplica más'}>
          +
        </Button>
      </div>
    </div>
  );

  const status =
    active === 0
      ? { tone: 'info' as const, text: en?'Enable a detector: choose alert or silence.':'Activa algún detector: elige si salta o calla.' }
      : excess > 1.5
        ? { tone: 'warn' as const, text: en?`The naive model adds ${num(excess, 1)} extra bits: it counts the same evidence repeatedly and moves from ${pctAuto(pT)} to ${pctAuto(pN)}. Copies are not independent given true state, so joint likelihood is not a product.`:`El modelo ingenuo suma ${num(excess, 1)} bits de más: cuenta varias veces la misma evidencia y pasa de ${pctAuto(pT)} a ${pctAuto(pN)}. Las copias no son independientes dado el estado real, así que su verosimilitud conjunta no es un producto.` }
        : { tone: 'good' as const, text: en?'With signals (nearly) independent given true state, summing log-likelihood ratios is exact: both models match.':'Con señales (casi) independientes dado el estado real, la suma de log-cocientes de verosimilitud es exacta: los dos modelos coinciden.' };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setLp(-2);
        setRho(0.8);
        setSt(PRESETS.redundant);
        setPreset('redundant');
      }}
      hint={en?'Each bar adds its bits to log odds. Increase copies of a rule: the naive model counts all; the correct one does not. At $\\rho = 0$ copies are independent and add again.':'Cada barra suma sus bits a los log-odds. Sube las copias de una regla: el modelo ingenuo las cuenta todas, el correcto no. Con $\\rho = 0$ las copias son independientes y vuelven a sumar.'}
      controls={
        <>
          <Slider label={en?'Prior prevalence $\\Pr(V)$':'Prevalencia a priori $\\Pr(V)$'} value={lp} min={-3} max={Math.log10(0.5)} step={0.01} onChange={setLp} format={(v) => pctAuto(10 ** v)} color="var(--ink-3)" />
          <Slider label={en?'Correlation between copies $\\rho$':'Correlación entre copias $\\rho$'} value={rho} min={0} max={1} step={0.05} onChange={setRho} format={(v) => num(v, 2)} color="var(--viz-5)" />
          <div style={{ display: 'grid', gap: '0.3rem', alignContent: 'start' }}>
            <Segmented
              label={en?'Scenario':'Escenario'}
              value={preset}
              onChange={(v) => {
                setPreset(v);
                setSt(PRESETS[v]);
              }}
              options={[
                { value: 'redundant', label: en?'Redundant':'Redundante' },
                { value: 'diverse', label: en?'Diverse':'Diverso' },
                { value: 'mixed', label: en?'Mixed':'Mixto' },
              ]}
            />
          </div>
          {DETS.map(detCell)}
        </>
      }
      readouts={
        <>
          <Readout label={en?'Prior log odds':'Log-odds a priori'} value={`${fmtBits(priorBits)} bits (${oddsText(prior)})`} />
          <Readout label={en?'Evidence added: naive':'Evidencia sumada: ingenuo'} value={`${fmtBits(totN - priorBits)} bits`} color={C_NAIVE} />
          <Readout label={en?'Evidence added: correct':'Evidencia sumada: correcto'} value={`${fmtBits(totT - priorBits)} bits`} color={C_TRUE} />
          <Readout label={en?'Naive posterior':'Posterior ingenuo'} value={pctAuto(pN)} />
          <Readout label={en?'Correct posterior':'Posterior correcto'} value={pctAuto(pT)} emphasis />
          <Readout label={en?'Excess bits (overconfidence)':'Bits de más (sobreconfianza)'} value={`${fmtBits(excess, false)} bits`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${r2(W)} ${r2(H)}`} role="img" aria-label={en?'Two log-odds waterfalls: the naive model adding every copy and the correct model':'Dos cascadas de log-odds: el modelo ingenuo, que suma todas las copias, y el correcto'} style={{ display: 'block', maxWidth: '100%' }}>
          {/* rejilla en las probabilidades de referencia */}
          {PROB_TICKS.map(([p]) => (
            <line key={p} x1={r2(X(logit2(p)))} x2={r2(X(logit2(p)))} y1={0} y2={r2(axisY)} stroke={p === 0.5 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={p === 0.5 ? 1.5 : 1} />
          ))}
          {panel(naive, yN, en?'Naive: adds every copy':'Ingenuo: suma todas las copias', C_NAIVE)}
          {panel(truth, yT, en?'Correct: joint likelihood':'Correcto: verosimilitud conjunta', C_TRUE)}
          {/* eje */}
          <line x1={LW} x2={r2(LW + BW)} y1={r2(axisY)} y2={r2(axisY)} stroke="var(--viz-axis)" />
          {PROB_TICKS.filter(([p]) => !narrow || (p > 0.005 && p < 0.995)).map(([p, lab]) => (
            <g key={p}>
              <line x1={r2(X(logit2(p)))} x2={r2(X(logit2(p)))} y1={r2(axisY)} y2={r2(axisY + 4)} stroke="var(--viz-axis)" />
              <text x={r2(X(logit2(p)))} y={r2(axisY + 16)} textAnchor="middle" style={svgText}>
                {narrow ? lab.replace(' %', '%') : lab}
              </text>
            </g>
          ))}
          {[-10, -5, 0, 5, 10].map((b) => (
            <text key={b} x={r2(X(b))} y={r2(axisY + 31)} textAnchor="middle" style={{ ...svgText, fill: 'var(--ink-3)', fontSize: 10.5 }}>
              {`${b > 0 ? '+' : b < 0 ? '−' : ''}${Math.abs(b)}`}
            </text>
          ))}
          <text x={r2(LW + BW)} y={r2(axisY + 44)} textAnchor="end" style={{ ...svgText, fill: 'var(--ink-3)', fontSize: 10.5 }}>
            {narrow ? (en?'log-odds bits (below) and probability (above)':'bits de log-odds (abajo) y probabilidad (arriba)') : (en?'log odds in bits (bottom) and corresponding probability (top)':'log-odds en bits (fila inferior) y la probabilidad que le corresponde (fila superior)')}
          </text>
        </svg>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: en?'evidence favoring a real vulnerability':'evidencia a favor de una vulnerabilidad real', color: 'var(--div-pos)', kind: 'area' },
              { label: en?'evidence favoring a harmless finding':'evidencia a favor de un hallazgo inocuo', color: 'var(--div-neg)', kind: 'area' },
              { label: en?'prior':'a priori', color: 'var(--ink-3)', kind: 'area' },
              { label: en?'naive posterior':'posterior ingenuo', color: C_NAIVE, kind: 'area' },
              { label: en?'correct posterior':'posterior correcto', color: C_TRUE, kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
