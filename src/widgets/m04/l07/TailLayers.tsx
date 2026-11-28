import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, Legend, RichText, rng } from '@/widgets/kit';
import { type TailKey, clamp, fx, panelTitle, posLaw, r2, svgHalo, svgText, useNarrow, useWidth } from './lib';

/*
  Interactivo 4 de m04-l07: la esperanza como área bajo la cola (fórmula de colas, por Tonelli).
  Pregunta: ¿por qué E[X^p] = ∫ p t^(p−1) P(X > t) dt, y qué pasa cuando esa área es infinita?
  A la izquierda, muestras de X como columnas de altura X_i: cortar con la línea horizontal t* deja arriba una fracción Ŝ_n(t*) de columnas.
  A la derecha, la curva p t^(p−1) S(t) con su área (la esperanza) y la versión empírica con n muestras, cuya área es exactamente la media de
  las X_i^p: calcular por columnas o por capas es intercambiar el orden de integración de una función no negativa.
*/

const MAXCOLS = 60;
const NS = [20, 50, 200, 1000, 5000];
const GRID = 360;

export default function TailLayers({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [key, setKey] = useState<TailKey>('exp');
  const [alpha, setAlpha] = useState(1.5);
  const [p, setP] = useState(1);
  const [n, setN] = useState(50);
  const [tFrac, setTFrac] = useState(0.35);
  const [sorted, setSorted] = useState(false);
  const [seed, setSeed] = useState(7);
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(640, 280);

  const law = useMemo(() => posLaw(key, alpha), [key, alpha]);
  const tmax = key === 'unif' ? 2.1 : law.Q(0.985) * 1.12;
  const tStar = tFrac * tmax;

  const samples = useMemo(() => {
    const g = rng(seed * 104729 + 17);
    return Array.from({ length: NS[NS.length - 1] }, () => law.Q(Math.min(1 - 1e-12, Math.max(1e-12, g.uniform()))));
  }, [law, seed]);
  const used = useMemo(() => samples.slice(0, n), [samples, n]);
  const sortedUsed = useMemo(() => [...used].sort((a, b) => a - b), [used]);

  const cols = useMemo(() => {
    const c = samples.slice(0, Math.min(n, MAXCOLS));
    return sorted ? [...c].sort((a, b) => b - a) : c;
  }, [samples, n, sorted]);

  /* cantidades numéricas */
  const exactMoment = law.moment(p);
  const meanP = used.reduce((s, x) => s + x ** p, 0) / n;
  // área bajo p t^(p−1) Ŝ_n(t) en todo [0, ∞), calculada por capas: Ŝ_n vale (n − k)/n entre x_(k) y x_(k+1),
  // y el tramo aporta (n − k)/n · (x_(k+1)^p − x_(k)^p). No usa la media de las X_i^p: coincide con ella por Tonelli.
  const areaEmp = useMemo(() => {
    let s = 0;
    let prev = 0;
    for (let k = 0; k < sortedUsed.length; k++) {
      const x = sortedUsed[k];
      s += ((sortedUsed.length - k) / sortedUsed.length) * (x ** p - prev ** p);
      prev = x;
    }
    return s;
  }, [sortedUsed, p]);
  const areaTrue = useMemo(() => {
    const top = tmax ** p;
    const M = 3000;
    let s = 0;
    for (let k = 0; k < M; k++) {
      const a = (k / M) * top;
      const b = ((k + 1) / M) * top;
      s += 0.5 * (law.S(a ** (1 / p)) + law.S(b ** (1 / p))) * (b - a);
    }
    return s;
  }, [law, p, tmax]);
  const above = cols.filter((x) => x > tStar).length;
  const sEmp = (t: number) => {
    // fracción de las n muestras que superan t (búsqueda binaria en las ordenadas)
    let lo = 0;
    let hi = sortedUsed.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sortedUsed[mid] > t) hi = mid;
      else lo = mid + 1;
    }
    return (sortedUsed.length - lo) / sortedUsed.length;
  };
  const w = (t: number, S: number) => p * t ** (p - 1) * S;

  /* geometría */
  const colW = narrow ? W : Math.max(220, (W - 16) / 2);
  const H = narrow ? 230 : 270;
  const mg = { l: 36, r: 12, t: 12, b: 30 };
  const iw = colW - mg.l - mg.r;
  const ih = H - mg.t - mg.b;

  // izquierda: columnas
  const m = cols.length;
  const bw = iw / m;
  const yL = (t: number) => mg.t + ih - clamp(t / tmax, 0, 1) * ih;

  // derecha: curvas
  const tg = Array.from({ length: GRID + 1 }, (_, k) => ((k + 0.5) / (GRID + 1)) * tmax);
  const wTrue = tg.map((t) => w(t, law.S(t)));
  const yTop = Math.max(...wTrue.filter((_, k) => tg[k] > 0.04 * tmax)) * 1.2 || 1;
  const xR = (t: number) => mg.l + (t / tmax) * iw;
  const yR = (v: number) => mg.t + ih - clamp(v / yTop, 0, 1) * ih;
  const trueLine = tg.map((t, k) => `${r2(xR(t))},${r2(yR(wTrue[k]))}`).join(' ');
  const empLine = tg.map((t) => `${r2(xR(t))},${r2(yR(w(t, sEmp(t))))}`);
  // área empírica como relleno escalonado
  const empArea = `${r2(xR(0))},${r2(yR(0))} ${empLine.join(' ')} ${r2(xR(tmax))},${r2(yR(0))}`;

  const ticks = (top: number): number[] => {
    const raw = top / 4;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((f) => f * mag).find((s) => s >= raw) ?? raw;
    const out: number[] = [];
    for (let v = 0; v <= top + 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  };
  const tTicks = ticks(tmax);
  const wTicks = ticks(yTop);

  const infinite = !Number.isFinite(exactMoment);
  const status = infinite
    ? { tone: 'warn' as const, text: (en ? `With $p = ${fx(p, 2)} \\ge \\alpha$ the tail decays like $t^{${fx(p - 1 - alpha, 2)}}$ and the area under the curve is infinite: $\\E[X^p] = \\infty$. The sample mean does not stabilize: change $n$ or the seed and watch it jump.` : `Con $p = ${fx(p, 2)} \\ge \\alpha$ la cola decae como $t^{${fx(p - 1 - alpha, 2)}}$ y el área bajo la curva es infinita: $\\E[X^p] = \\infty$. La media muestral no se estabiliza: cambia $n$ o la semilla y mira cómo salta.`) }
    : key === 'pareto' && 2 * p >= alpha
      ? { tone: 'info' as const, text: (en ? `Columns and layers still give the same number. But here $\\E[X^p] = ${fx(exactMoment, 3)}$ is finite and $\\E[X^{2p}] = \\infty$ (because $2p \\ge \\alpha$): variance of $X^p$ is infinite and the sample mean approaches slowly and in jumps. Change the seed at large $n$ and compare.` : `Columnas y capas siguen dando el mismo número. Pero aquí $\\E[X^p] = ${fx(exactMoment, 3)}$ es finita y $\\E[X^{2p}] = \\infty$ (porque $2p \\ge \\alpha$): la varianza de $X^p$ es infinita y la media muestral se acerca muy despacio y a saltos. Cambia la semilla con $n$ grande y compáralo.`) }
      : { tone: 'good' as const, text: (en ? `The two calculations agree: the mean of $X_i^p$ (columns) and the area under $p\\,t^{p-1}\\hat S_n(t)$ (layers) are the same number because this exchanges integration order in the region $\\{(\\omega, t) : t < X(\\omega)\\}$.` : `Las dos cuentas coinciden: la media de las $X_i^p$ (por columnas) y el área bajo $p\\,t^{p-1}\\hat S_n(t)$ (por capas) son el mismo número, porque es intercambiar el orden de integración en la región $\\{(\\omega, t) : t < X(\\omega)\\}$.`) };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setKey('exp');
        setAlpha(1.5);
        setP(1);
        setN(50);
        setTFrac(0.35);
        setSorted(false);
        setSeed(7);
      }}
      hint={en ? "Move $t^*$ to cut the columns, sort them, and increase $p$ and $n$. For Pareto, lower $\\alpha$ below 1 and watch the mean." : "Mueve $t^*$ para cortar las columnas, ordénalas, sube $p$ y $n$. En la Pareto, baja $\\alpha$ por debajo de 1 y mira qué hace la media."}
      controls={
        <>
          <Segmented<TailKey>
            label={en ? "Law of $X \\ge 0$" : "Ley de $X \\ge 0$"}
            value={key}
            onChange={setKey}
            options={[
              { value: 'exp', label: (en ? "exponential" : 'exponencial') },
              { value: 'unif', label: (en ? "uniform" : 'uniforme') },
              { value: 'mixed', label: (en ? "mixed" : 'mixta') },
              { value: 'pareto', label: 'Pareto' },
            ]}
          />
          <Slider label={en ? "Exponent $p$" : "Exponente $p$"} value={p} min={0.5} max={3} step={0.25} onChange={setP} format={(v) => fx(v, 2)} color="var(--viz-1)" />
          <Slider label={en ? "Pareto tail, $\\alpha$" : "Cola de la Pareto, $\\alpha$"} value={alpha} min={0.8} max={3} step={0.1} onChange={setAlpha} format={(v) => fx(v, 1)} color="var(--viz-8)" disabled={key !== 'pareto'} />
          <Slider label={en ? "Level $t^*$" : "Nivel $t^*$"} value={tFrac} min={0} max={1} step={0.01} onChange={setTFrac} format={(v) => fx(v * tmax, 2)} color="var(--viz-5)" />
          <Segmented<string>
            label={en ? "Samples $n$" : "Muestras $n$"}
            value={String(n)}
            onChange={(v) => setN(Number(v))}
            options={NS.map((k) => ({ value: String(k), label: String(k) }))}
          />
          <Toggle label={en ? "Sort columns from highest to lowest" : "Ordenar las columnas de mayor a menor"} checked={sorted} onChange={setSorted} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New samples" : "Nuevas muestras"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\E[X^p]$ exact" : "$\\E[X^p]$ exacta"} value={Number.isFinite(exactMoment) ? fx(exactMoment, 4) : '∞'} emphasis />
          <Readout label={(en ? `Mean of $X_i^p$, $n = ${n}$ (columns)` : `Media de las $X_i^p$, $n = ${n}$ (por columnas)`)} value={fx(meanP, 4)} color="var(--viz-1)" />
          <Readout label={en ? "Total area under $p\\,t^{p-1}\\hat S_n$ (layers)" : "Área total bajo $p\\,t^{p-1}\\hat S_n$ (por capas)"} value={fx(areaEmp, 4)} color="var(--viz-5)" />
          <Readout label={en ? "Exact area under $p\\,t^{p-1}S$ up to $t_{\\max}$" : "Área exacta bajo $p\\,t^{p-1}S$ hasta $t_{\\max}$"} value={fx(areaTrue, 4)} />
          <Readout label={en ? "$\\Pr(X > t^*)$ exact and empirical" : "$\\Pr(X > t^*)$ exacta y empírica"} value={(en ? `${fx(law.S(tStar), 3)} and ${fx(sEmp(tStar), 3)}` : `${fx(law.S(tStar), 3)} y ${fx(sEmp(tStar), 3)}`)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.4rem 0.8rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Columns: the first ${m} samples $X_i$ (height $= X_i$)` : `Columnas: las ${m} primeras muestras $X_i$ (altura $= X_i$)`)} />
          </div>
          <svg width="100%" viewBox={`0 0 ${r2(colW)} ${H}`} role="img" aria-label={en ? "Samples as columns cut by a horizontal level" : "Muestras como columnas cortadas por un nivel horizontal"} style={{ display: 'block' }}>
            {tTicks.map((v) => (
              <g key={v}>
                <line x1={mg.l} x2={r2(colW - mg.r)} y1={r2(yL(v))} y2={r2(yL(v))} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} />
                <text x={mg.l - 5} y={r2(yL(v) + 4)} textAnchor="end" style={svgText}>
                  {fx(v, v < 10 && v % 1 !== 0 ? 1 : 0)}
                </text>
              </g>
            ))}
            {cols.map((x, k) => {
              const clipped = x > tmax;
              const top = yL(x);
              return (
                <g key={k}>
                  <rect x={r2(mg.l + k * bw + bw * 0.1)} y={r2(top)} width={r2(Math.max(0.6, bw * 0.8))} height={r2(Math.max(0, yL(0) - top))} fill={x > tStar ? 'var(--viz-5)' : 'var(--viz-1)'} fillOpacity={x > tStar ? 0.9 : 0.55} />
                  {clipped && <path d={`M${r2(mg.l + k * bw + bw / 2 - 3)} ${r2(mg.t + 7)} L${r2(mg.l + k * bw + bw / 2 + 3)} ${r2(mg.t + 7)} L${r2(mg.l + k * bw + bw / 2)} ${r2(mg.t + 1)} Z`} fill="var(--ink)" />}
                </g>
              );
            })}
            <line x1={mg.l} x2={r2(colW - mg.r)} y1={r2(yL(tStar))} y2={r2(yL(tStar))} stroke="var(--viz-5)" strokeWidth={2} strokeDasharray="6 3" />
            <text x={r2(colW - mg.r - 2)} y={r2(yL(tStar) - 5)} textAnchor="end" style={{ ...svgHalo, fontWeight: 700, fill: 'var(--viz-5)' }}>
              {(en ? `t* = ${fx(tStar, 2)}: ${above} of ${m} columns exceed it` : `t* = ${fx(tStar, 2)}: ${above} de ${m} columnas la superan`)}
            </text>
            <text x={r2(mg.l + iw / 2)} y={H - 6} textAnchor="middle" style={{ ...svgText, fontSize: 10.5, fill: 'var(--ink-3)' }}>
              {sorted ? (en ? "sorted columns: endpoints trace the rotated survival function" : 'columnas ordenadas: los extremos trazan la función de supervivencia girada') : (en ? "sample index" : 'índice de la muestra')}
            </text>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Layers: $p\\,t^{p-1}\\Pr(X > t)$ (area $= \\E[X^p]$), with $p = ${fx(p, 2)}$` : `Capas: $p\\,t^{p-1}\\Pr(X > t)$ (área $= \\E[X^p]$), con $p = ${fx(p, 2)}$`)} />
          </div>
          <svg width="100%" viewBox={`0 0 ${r2(colW)} ${H}`} role="img" aria-label={en ? "Weighted tail curve and its area" : "Curva de cola ponderada y su área"} style={{ display: 'block' }}>
            {wTicks.map((v) => (
              <g key={v}>
                <line x1={mg.l} x2={r2(colW - mg.r)} y1={r2(yR(v))} y2={r2(yR(v))} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} />
                <text x={mg.l - 5} y={r2(yR(v) + 4)} textAnchor="end" style={svgText}>
                  {fx(v, v < 10 && v % 1 !== 0 ? 2 : 0)}
                </text>
              </g>
            ))}
            {tTicks.map((v) => (
              <text key={`x${v}`} x={r2(xR(v))} y={H - 14} textAnchor="middle" style={svgText}>
                {fx(v, v < 10 && v % 1 !== 0 ? 1 : 0)}
              </text>
            ))}
            <polygon points={empArea} fill="var(--viz-5)" fillOpacity={0.22} stroke="none" />
            <polyline points={empLine.join(' ')} fill="none" stroke="var(--viz-5)" strokeWidth={1.8} strokeLinejoin="round" />
            <polyline points={trueLine} fill="none" stroke="var(--ink)" strokeWidth={2.2} strokeDasharray="5 3" strokeLinejoin="round" />
            <line x1={r2(xR(tStar))} x2={r2(xR(tStar))} y1={mg.t} y2={mg.t + ih} stroke="var(--viz-5)" strokeWidth={1.4} strokeDasharray="6 3" />
            <text x={r2(mg.l + iw / 2)} y={H - 1} textAnchor="middle" style={{ ...svgText, fontSize: 10.5, fill: 'var(--ink-3)' }}>
              t
            </text>
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "columns below $t^*$" : 'columnas por debajo de $t^*$'), color: 'var(--viz-1)', kind: 'area' },
          { label: (en ? "columns above $t^*$" : 'columnas por encima de $t^*$'), color: 'var(--viz-5)', kind: 'area' },
          { label: (en ? "$p\\,t^{p-1}\\hat S_n(t)$ (empirical)" : '$p\\,t^{p-1}\\hat S_n(t)$ (empírica)'), color: 'var(--viz-5)', kind: 'line' },
          { label: (en ? "$p\\,t^{p-1}S(t)$ (exact)" : '$p\\,t^{p-1}S(t)$ (exacta)'), color: 'var(--ink)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
