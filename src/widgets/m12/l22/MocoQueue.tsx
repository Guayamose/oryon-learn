import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, RichText, fmtCount } from '@/widgets/kit';
import { driftSim, num, minus, panelTitle, SvgText, useNarrow, useWidth, scaleOf, linearTicks } from './lib';

/*
  Interactivo «Cola y momento en MoCo» de m12-l22.
  Pregunta: ¿qué le pasa a las claves de la cola cuando el codificador cambia, y qué hace el momento m?
  Modelo estilizado (sin aprendizaje; se prescribe la trayectoria para aislar el efecto del momento), descrito en lib.ts (driftSim):
    θ_q(t) = θ_0 + v·t·u + ν ξ_t           (tendencia sistemática de velocidad v más ruido de minilote ν por parámetro)
    θ_k(t+1) = m θ_k(t) + (1 − m) θ_q(t+1)  (codificador de momento)
  Las claves son las salidas normalizadas de un MLP 2 → 32 → 3 sobre 200 puntos fijos; una clave encolada hace a pasos se guardó
  con θ_k(t − a). Se mide el coseno medio con la clave recalculada con el θ_k actual (consistencia de los negativos) y el coseno
  medio entre la clave y la que daría la tendencia sin ruido θ_0 + v t u (fidelidad: lo que la consulta intenta igualar).
  El lote es B = 256 (el de MoCo): la clave más antigua de una cola de K tiene K/B pasos.
*/

export default function MocoQueue({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(520, 260);
  const [nm, setNm] = useState(0); // −log10(1 − m) ∈ [0, 4]: m = 0, 0.9, 0.99, 0.999, 0.9999
  const [lk, setLk] = useState(16); // log2 K
  const [speed, setSpeed] = useState(1);
  const [noise, setNoise] = useState(0.15);
  const m = 1 - 10 ** -nm;
  const K = 2 ** lk;

  const res = useMemo(() => driftSim({ m, K, B: 256, speed, noise }), [m, K, speed, noise]);

  const PW = Math.max(240, w);
  const PH = narrow ? 170 : 190;
  const mg = { l: 44, r: 14, t: 10, b: 30 };

  // serie temporal de la coordenada de la tendencia
  const ser = res.series;
  const t0 = ser[0].t;
  const t1 = ser[ser.length - 1].t;
  const vals = ser.flatMap((p) => [p.q, p.k]);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const pad = (hi - lo) * 0.08 || 0.1;
  const sx1 = scaleOf(t0, t1, mg.l, PW - mg.r);
  const sy1 = scaleOf(lo - pad, hi + pad, PH - mg.b, mg.t);
  const yt1 = linearTicks(lo - pad, hi + pad, 4);
  const xt1 = linearTicks(t0, t1, 4);
  const win = Math.min(res.oldest, t1 - t0);

  // consistencia según la edad
  const curve = res.ageCurve;
  const cMin = Math.min(...curve.map((c) => c.cos), res.lagCos);
  const yMin = Math.max(0, Math.floor((cMin - 0.03) * 20) / 20);
  const sx2 = scaleOf(0, res.oldest, mg.l, PW - mg.r);
  const sy2 = scaleOf(yMin, 1, PH - mg.b, mg.t);
  const yt2 = linearTicks(yMin, 1, 4);
  const xt2 = linearTicks(0, res.oldest, 4);

  const reset = () => {
    setNm(0);
    setLk(16);
    setSpeed(1);
    setNoise(0.15);
  };

  const mLabel = m < 0.99995 ? num(m, nm >= 3 ? 4 : nm >= 2 ? 3 : 2) : '1';

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Start with $m = 0$, where the key and query encoders coincide, then raise $m$ to 0.999. The lower curve flattens and the key lags behind the query. At $m = 0.9999$, the key barely moves from its initial position." : "Empieza con $m = 0$ (el codificador de claves es el de consultas) y sube $m$ hasta 0.999: la curva de abajo se aplana, pero la clave se queda atrás de la consulta. Con $m = 0.9999$ la clave apenas se ha movido del arranque."}
      controls={
        <>
          <Slider label={en ? "Momentum $m$ (0 to 0.9999)" : "Momento $m$ (de 0 a 0.9999)"} value={nm} min={0} max={4} step={0.05} onChange={setNm} format={(v) => num(1 - 10 ** -v, v >= 3 ? 4 : v >= 2 ? 3 : 2)} />
          <Slider label={en ? "Queue size $K$" : "Tamaño de la cola $K$"} value={lk} min={8} max={16} step={1} onChange={setLk} format={(v) => fmtCount(2 ** v)} />
          <Slider label={en ? "Minibatch noise $\\nu$" : "Ruido de minilote $\\nu$"} value={noise} min={0} max={0.3} step={0.01} onChange={setNoise} format={(v) => num(v, 2)} />
          <Slider label={en ? "Trend speed $v$" : "Velocidad de la tendencia $v$"} value={speed} min={0} max={4} step={0.1} onChange={setSpeed} format={(v) => num(v, 1)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Approximate timescale $1/(1-m)$" : "Escala aproximada $1/(1-m)$"} value={`${fmtCount(Math.round(res.timeConstant))} ${en ? 'steps' : 'pasos'}`} />
          <Readout label={en ? "Age of the oldest key $K/B$" : "Edad de la clave más antigua $K/B$"} value={`${fmtCount(res.oldest)} ${en ? 'steps' : 'pasos'}`} />
          <Readout label={en ? "Queue consistency (mean cosine)" : "Consistencia de la cola (coseno medio)"} value={num(res.meanCos, 3)} emphasis color="var(--viz-2)" />
          <Readout label={en ? "Key trend fidelity (mean cosine)" : "Fidelidad de la clave a la tendencia (coseno medio)"} value={num(res.lagCos, 3)} emphasis color="var(--viz-1)" />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={(en ? `One encoder parameter (coordinate along the trend) at $m = ${mLabel}$: queries $\\theta_q$ and keys $\\theta_k$` : `Un parámetro del codificador (coordenada a lo largo de la tendencia) con $m = ${mLabel}$: consultas $\\theta_q$ y claves $\\theta_k$`)} />
        </div>
        <svg viewBox={`0 0 ${PW} ${PH}`} width={PW} height={PH} role="img" aria-label={en ? "Query and key encoder parameters" : "Parámetros del codificador de consultas y del de claves"} style={{ display: 'block', maxWidth: '100%' }}>
          {xt1.map((t) => (
            <g key={`x${t.v}`}>
              <line x1={sx1(t.v)} x2={sx1(t.v)} y1={mg.t} y2={PH - mg.b} stroke="var(--viz-grid)" />
              <SvgText x={sx1(t.v)} y={PH - mg.b + 14} anchor="middle" size={10} weight={500}>{t.label}</SvgText>
            </g>
          ))}
          {yt1.map((t) => (
            <g key={`y${t.v}`}>
              <line x1={mg.l} x2={PW - mg.r} y1={sy1(t.v)} y2={sy1(t.v)} stroke="var(--viz-grid)" />
              <SvgText x={mg.l - 5} y={sy1(t.v) + 3} anchor="end" size={10} weight={500}>{t.label}</SvgText>
            </g>
          ))}
          <rect x={sx1(t1 - win)} y={mg.t} width={Math.max(2, sx1(t1) - sx1(t1 - win))} height={PH - mg.b - mg.t} fill="var(--viz-2)" opacity={0.12} />
          <SvgText x={sx1(t1) - 4} y={mg.t + 11} anchor="end" size={10} color="var(--ink-2)">{en ? `queue window (${fmtCount(res.oldest)} steps)` : `ventana de la cola (${fmtCount(res.oldest)} pasos)`}</SvgText>
          <polyline points={ser.map((p) => `${sx1(p.t)},${sy1(p.q)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth={1.25} opacity={0.8} />
          <polyline points={ser.map((p) => `${sx1(p.t)},${sy1(p.k)}`).join(' ')} fill="none" stroke="var(--viz-8)" strokeWidth={2.25} />
          <SvgText x={(mg.l + PW - mg.r) / 2} y={PH - 3} anchor="middle" size={10} weight={500}>{en ? 'training step' : 'paso de entrenamiento'}</SvgText>
        </svg>
        <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
          <RichText text={en ? "Queue consistency: cosine between the key stored $a$ steps ago and the one the key encoder produces now" : "Consistencia de la cola: coseno entre la clave guardada hace $a$ pasos y la que daría hoy el codificador de claves"} />
        </div>
        <svg viewBox={`0 0 ${PW} ${PH}`} width={PW} height={PH} role="img" aria-label={en ? "Consistency of stored keys by age" : "Consistencia de las claves almacenadas según su edad"} style={{ display: 'block', maxWidth: '100%' }}>
          {xt2.map((t) => (
            <g key={`x${t.v}`}>
              <line x1={sx2(t.v)} x2={sx2(t.v)} y1={mg.t} y2={PH - mg.b} stroke="var(--viz-grid)" />
              <SvgText x={sx2(t.v)} y={PH - mg.b + 14} anchor="middle" size={10} weight={500}>{t.label}</SvgText>
            </g>
          ))}
          {yt2.map((t) => (
            <g key={`y${t.v}`}>
              <line x1={mg.l} x2={PW - mg.r} y1={sy2(t.v)} y2={sy2(t.v)} stroke="var(--viz-grid)" />
              <SvgText x={mg.l - 5} y={sy2(t.v) + 3} anchor="end" size={10} weight={500}>{minus(t.label)}</SvgText>
            </g>
          ))}
          <line x1={mg.l} x2={PW - mg.r} y1={sy2(res.lagCos)} y2={sy2(res.lagCos)} stroke="var(--viz-1)" strokeWidth={1.5} strokeDasharray="5 3" />
          <SvgText x={PW - mg.r - 2} y={sy2(res.lagCos) - 5} anchor="end" size={10} color="var(--ink-2)">{en ? 'trend fidelity' : 'fidelidad a la tendencia'}</SvgText>
          <polyline points={curve.map((c) => `${sx2(c.age)},${sy2(c.cos)}`).join(' ')} fill="none" stroke="var(--viz-2)" strokeWidth={2.25} strokeLinejoin="round" />
          {curve.map((c) => (
            <circle key={c.age} cx={sx2(c.age)} cy={sy2(c.cos)} r={2.5} fill="var(--viz-2)" />
          ))}
          <SvgText x={(mg.l + PW - mg.r) / 2} y={PH - 3} anchor="middle" size={10} weight={500}>{en ? 'key age a (steps)' : 'edad de la clave a (pasos)'}</SvgText>
        </svg>
        <Legend
          items={[
            { label: (en ? "query $\\theta_q$" : 'consulta $\\theta_q$'), color: 'var(--viz-1)', kind: 'line' },
            { label: (en ? "key $\\theta_k$ (momentum)" : 'clave $\\theta_k$ (momento)'), color: 'var(--viz-8)', kind: 'line' },
            { label: (en ? "queue consistency" : 'consistencia de la cola'), color: 'var(--viz-2)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
