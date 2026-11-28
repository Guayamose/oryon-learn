import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, LineChart, RichText, useWidth, r2, num, pct, VIZ } from '@/widgets/kit';
import { feedsModel } from './lib';

/*
  Interactivo 1 de m10-l22: cuando los factores de certeza mienten.
  Pregunta: ¿qué hace la combinación paralela de MYCIN cuando varias reglas leen, en el fondo, el mismo hecho?
  Modelo explícito (feedsModel en lib.ts, el mismo de la celda «MYCIN frente a Bayes»): H = cuenta comprometida,
  n listas de reputación que marcan la IP de origen; cada una, sola, tiene P(marca|H) = 0.5 y P(marca|¬H) = 0.5/λ,
  de modo que su regla «lista ⇒ H» tiene el factor de certeza que le corresponde por Heckerman, (λ-1)/λ.
  La lista A decide por su cuenta; cada una de las demás copia la marca de A con probabilidad c y, si no, decide
  por su cuenta. Opcionalmente, una evidencia independiente (acceso fuera de horario, λ = 2).
  MYCIN combina las reglas como si fueran independientes; la probabilidad se calcula con la ley conjunta exacta.
*/

const A_RATE = 0.5;
const LAM_E2 = 2;
const CF_COLOR = VIZ(8);
const P_COLOR = VIZ(1);
const COPY = VIZ(2);
const FEEDS = ['Lista A', 'Lista B', 'Lista C', 'Lista D', 'Lista E', 'Lista F'];

export default function CFIncoherence({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [prior, setPrior] = useState(0.05);
  const [n, setN] = useState(3);
  const [c, setC] = useState(1);
  const [lam, setLam] = useState(4);
  const [e2, setE2] = useState(true);
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = width < 520;

  const res = useMemo(() => feedsModel(prior, A_RATE, A_RATE / lam, n, c, e2, LAM_E2), [prior, n, c, lam, e2]);
  const curve = useMemo(() => {
    const ns = [1, 2, 3, 4, 5, 6];
    const r = ns.map((k) => feedsModel(prior, A_RATE, A_RATE / lam, k, c, e2, LAM_E2));
    return {
      cf: ns.map((k, i) => [k, r[i].pCF] as [number, number]),
      tr: ns.map((k, i) => [k, r[i].pTrue] as [number, number]),
    };
  }, [prior, c, lam, e2]);

  const reset = () => {
    setPrior(0.05);
    setN(3);
    setC(1);
    setLam(4);
    setE2(true);
  };

  // ---------- grafo de evidencia ----------
  const W = Math.max(280, width);
  const rows = n + (e2 ? 1 : 0);
  const rowH = narrow ? 30 : 32;
  const H = Math.max(150, rows * rowH + 34);
  const boxW = narrow ? 104 : 136;
  const xBox = 8;
  const hx = W - (narrow ? 52 : 70);
  const hy = H / 2;
  const yOf = (i: number) => 22 + i * rowH + rowH / 2;
  const cfFeed = res.cfFeed;

  const overstated = res.lamCF / res.lamTrue;
  const tone = overstated > 1.5 ? 'warn' : 'good';

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Increase the number of lists with $c = 1$ and watch MYCIN soar while the probability stays put. Then lower $c$ to 0.' : 'Sube el número de listas con $c = 1$ y mira cómo MYCIN se dispara mientras la probabilidad no se mueve. Después baja $c$ hasta 0.'}
      controls={
        <>
          <Slider label="Prior $P(H)$" value={prior} min={0.01} max={0.5} step={0.01} onChange={setPrior} format={(v) => num(v, 2)} />
          <Slider label={en ? 'Lists flagging the IP, $n$' : 'Listas que marcan la IP, $n$'} value={n} min={1} max={6} step={1} onChange={setN} format={(v) => String(v)} />
          <Slider label={en ? 'Overlap between lists, $c$' : 'Solapamiento entre listas, $c$'} value={c} min={0} max={1} step={0.05} onChange={setC} format={(v) => num(v, 2)} color={COPY} />
          <Slider label={en ? String.raw`Likelihood ratio of each list, $\lambda$` : String.raw`Razón de verosimilitudes de cada lista, $\lambda$`} value={lam} min={1.5} max={10} step={0.5} onChange={setLam} format={(v) => num(v, 1)} />
          <Toggle label={en ? String.raw`After-hours access, $\lambda = 2$` : String.raw`Acceso fuera de horario, $\lambda = 2$`} checked={e2} onChange={setE2} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'CF for each list rule' : 'CF de cada regla de lista'} value={num(cfFeed, 3)} />
          <Readout label={en ? 'Combined CF (MYCIN)' : 'CF combinado (MYCIN)'} value={num(res.cf, 4)} color={CF_COLOR} />
          <Readout label={en ? String.raw`$\lambda$ assumed by MYCIN` : String.raw`$\lambda$ que supone MYCIN`} value={num(res.lamCF, res.lamCF < 100 ? 2 : 0)} color={CF_COLOR} />
          <Readout label={en ? String.raw`Actual $\lambda$ of the evidence` : String.raw`$\lambda$ real de la evidencia`} value={num(res.lamTrue, 2)} color={P_COLOR} />
          <Readout label={en ? String.raw`$P(H \mid \text{evidence})$ according to CFs` : String.raw`$P(H \mid \text{evidencia})$ según los CF`} value={pct(res.pCF, 1)} color={CF_COLOR} emphasis />
          <Readout label={en ? String.raw`Correct $P(H \mid \text{evidence})$` : String.raw`$P(H \mid \text{evidencia})$ correcta`} value={pct(res.pTrue, 1)} color={P_COLOR} emphasis />
          <Callout tone={tone}>
            <RichText
              text={
                en ? (overstated > 1.5
                  ? `MYCIN multiplies the odds by ${num(res.lamCF, res.lamCF < 100 ? 1 : 0)} where the evidence justifies only ${num(res.lamTrue, 1)}: it counts ${num(Math.log(res.lamCF) / Math.log(res.lamTrue), 1)} times the information available.`
                  : 'With independently deciding lists, MYCIN matches Bayes: this is the conditional independence assumed by the rule.') : overstated > 1.5
                  ? `MYCIN multiplica las odds por ${num(res.lamCF, res.lamCF < 100 ? 1 : 0)} donde la evidencia solo justifica ${num(res.lamTrue, 1)}: cuenta ${num(Math.log(res.lamCF) / Math.log(res.lamTrue), 1)} veces la información que hay.`
                  : 'Con listas que deciden por separado, la combinación de MYCIN coincide con Bayes: es la independencia condicional que la regla supone.'
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${r2(W)} ${r2(H)}`} width="100%" height={H} role="img" aria-label={en ? 'Rule graph with certainty factors toward hypothesis H' : 'Grafo de reglas con factores de certeza hacia la hipótesis H'}>
          <defs>
            <marker id="cf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--ink-3)" />
            </marker>
          </defs>
          {n > 1 && (
            <rect
              x={r2(xBox - 5)}
              y={r2(yOf(0) - rowH / 2 + 1)}
              width={r2(boxW + 10)}
              height={r2(n * rowH - 2)}
              rx={8}
              fill="none"
              stroke={COPY}
              strokeOpacity={0.25 + 0.75 * c}
              strokeDasharray="4 3"
            />
          )}
          {Array.from({ length: n }, (_, i) => {
            const y = yOf(i);
            const x1 = xBox + boxW;
            // la etiqueta, sobre el arranque de la flecha (cerca de H se juntan todas)
            const t = 26 / Math.max(1, hx - 24 - x1);
            const mx = x1 + 26;
            const my = y + (hy + (y - hy) * 0.18 - y) * t;
            return (
              <g key={i}>
                <line x1={r2(x1)} y1={r2(y)} x2={r2(hx - 24)} y2={r2(hy + (y - hy) * 0.18)} stroke="var(--ink-3)" strokeWidth={1.3} markerEnd="url(#cf-arrow)" />
                <rect x={xBox} y={r2(y - 11)} width={boxW} height={22} rx={5} fill="var(--surface-2, var(--viz-grid))" stroke={i === 0 ? 'var(--ink-2)' : COPY} strokeWidth={1.2} />
                <text x={r2(xBox + boxW / 2)} y={r2(y + 4)} textAnchor="middle" style={{ font: '12px var(--font-sans)', fill: 'var(--ink)' }}>
                  {en ? FEEDS[i].replace('Lista', 'List') : FEEDS[i]}
                </text>
                <text x={r2(mx)} y={r2(my - 5)} textAnchor="middle" style={{ font: '600 11px var(--font-mono)', fill: CF_COLOR }}>
                  {num(cfFeed, 2)}
                </text>
              </g>
            );
          })}
          {e2 && (
            <g>
              <line x1={r2(xBox + boxW)} y1={r2(yOf(n))} x2={r2(hx - 24)} y2={r2(hy + (yOf(n) - hy) * 0.18)} stroke="var(--ink-3)" strokeWidth={1.3} markerEnd="url(#cf-arrow)" />
              <rect x={xBox} y={r2(yOf(n) - 11)} width={boxW} height={22} rx={5} fill="var(--surface-2, var(--viz-grid))" stroke="var(--ink-2)" strokeWidth={1.2} />
              <text x={r2(xBox + boxW / 2)} y={r2(yOf(n) + 4)} textAnchor="middle" style={{ font: '12px var(--font-sans)', fill: 'var(--ink)' }}>
                {en ? 'After hours' : 'Fuera de horario'}
              </text>
              <text x={r2(xBox + boxW + 26)} y={r2(yOf(n) + (hy + (yOf(n) - hy) * 0.18 - yOf(n)) * (26 / Math.max(1, hx - 24 - xBox - boxW)) - 5)} textAnchor="middle" style={{ font: '600 11px var(--font-mono)', fill: CF_COLOR }}>
                {num(res.cfE2, 2)}
              </text>
            </g>
          )}
          {n > 1 && (
            <text x={r2(xBox)} y={12} style={{ font: '11px var(--font-sans)', fill: COPY }}>
              {en ? (narrow ? `copy A: c = ${num(c, 2)}` : `B, C... copy A's flag with probability c = ${num(c, 2)}`) : (narrow ? `copian de A: c = ${num(c, 2)}` : `B, C... copian la marca de A con probabilidad c = ${num(c, 2)}`)}
            </text>
          )}
          <circle cx={r2(hx)} cy={r2(hy)} r={22} fill="none" stroke="var(--ink)" strokeWidth={1.6} />
          <text x={r2(hx)} y={r2(hy + 5)} textAnchor="middle" style={{ font: '600 15px var(--font-sans)', fill: 'var(--ink)' }}>
            H
          </text>
          <text x={r2(hx)} y={r2(hy + 38)} textAnchor="middle" style={{ font: '11px var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'compromised' : 'comprometida'}
          </text>
        </svg>

        {/* barras: la misma pregunta, dos respuestas */}
        <div style={{ display: 'grid', gap: 6, margin: '6px 0 4px' }}>
          {[
            { label: en ? 'According to MYCIN CFs' : 'Según los CF de MYCIN', v: res.pCF, col: CF_COLOR },
            { label: en ? 'Correct probability' : 'Probabilidad correcta', v: res.pTrue, col: P_COLOR },
          ].map((b) => (
            <div key={b.label} style={{ display: 'grid', gridTemplateColumns: `${narrow ? 118 : 160}px minmax(0, 1fr) 52px`, gap: 8, alignItems: 'center', minWidth: 0 }}>
              <span style={{ font: '12px var(--font-sans)', color: 'var(--ink-2)' }}>{b.label}</span>
              <div style={{ position: 'relative', height: 14, background: 'var(--viz-grid)', borderRadius: 4, minWidth: 0 }}>
                <div style={{ position: 'absolute', inset: 0, width: `${(100 * b.v).toFixed(2)}%`, background: b.col, borderRadius: 4, opacity: 0.85 }} />
                <div title="prior" style={{ position: 'absolute', top: -3, bottom: -3, left: `${(100 * prior).toFixed(2)}%`, width: 2, background: 'var(--ink)' }} />
              </div>
              <span style={{ font: '600 12px var(--font-mono)', color: b.col, textAlign: 'right' }}>{pct(b.v, 1)}</span>
            </div>
          ))}
        </div>

        <div style={{ font: '11.5px var(--font-sans)', color: 'var(--ink-2)' }}>{en ? 'The black mark on the bars is the prior.' : 'La marca negra de las barras es el prior.'}</div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '10px 0 0 0.25rem' }}>
          <RichText text={en ? `Posterior versus number of lists, with $c = ${num(c, 2)}$` : `Posterior frente al número de listas, con $c = ${num(c, 2)}$`} />
        </div>
        <LineChart
          height={narrow ? 170 : 190}
          marker={n}
          endDots={false}
          x={{ label: en ? 'lists n' : 'listas n', domain: [1, 6], ticks: 6, format: (v) => String(Math.round(v)) }}
          y={{ label: en ? 'P(H | evidence)' : 'P(H | evidencia)', domain: [0, 1] }}
          series={[
            { name: en ? 'MYCIN CFs read as probabilities' : 'CF de MYCIN, leídos como probabilidad', points: curve.cf, color: CF_COLOR },
            { name: en ? 'probability with exact joint distribution' : 'probabilidad con la ley conjunta exacta', points: curve.tr, color: P_COLOR },
          ]}
        />
      </div>
    </Widget>
  );
}
