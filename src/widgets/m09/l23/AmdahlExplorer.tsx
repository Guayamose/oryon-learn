import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, Button, useWidth, useNarrow, r2, num, pct } from '@/widgets/kit';
import { amdahl, gustafson, karpFlatt, fitAmdahl, heteroSpeedup, capacity, REF } from './lib';

/*
  Interactivo 1 de m09-l23: Amdahl, Gustafson y tus medidas.
  Pregunta: ¿qué speedup cabe esperar con p núcleos y qué fracción secuencial explica el que mides?
  Modo Amdahl: S(p) = 1 / (f + (1 − f)/p) con f ajustable, la asíntota 1/f y los speedups medidos en la ejecución
  de referencia (Monte Carlo y stencil con hilos de Python, Mandelbrot con OpenMP) o los tuyos; «Ajustar» busca
  la f que mejor los explica (mínimos cuadrados en log S). Modo Gustafson: S = p − s(p − 1) frente a Amdahl con el
  mismo número. Modo heterogéneo: 8 núcleos rápidos y 16 lentos de velocidad r, con reparto dinámico (proporcional
  a la velocidad) o estático (partes iguales: manda el más lento). Estado inicial: Amdahl con f = 5 % y los puntos
  de Monte Carlo, que quedan muy por debajo de la curva.
*/

type Mode = 'amdahl' | 'gustafson' | 'hetero';
type Data = 'mc' | 'stencil' | 'mandel' | 'mine' | 'none';

const DATA_LABEL: Record<Exclude<Data, 'none'>, string> = {
  mc: 'Monte Carlo con hilos',
  stencil: 'stencil con hilos',
  mandel: 'Mandelbrot con OpenMP',
  mine: 'tus medidas',
};

function parsePoints(txt: string): [number, number][] {
  const out: [number, number][] = [];
  for (const tok of txt.split(/[,;\n]+/)) {
    const m = tok.trim().match(/^(\d+(?:\.\d+)?)\s*[:=]\s*(\d+(?:\.\d+)?)$/);
    if (m) {
      const p = Number(m[1]);
      const S = Number(m[2]);
      if (p >= 1 && p <= 64 && S > 0 && S <= 64) out.push([p, S]);
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}

export default function AmdahlExplorer({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const dataLabel = (data: Exclude<Data, 'none'>) => locale === 'en' ? ({ mc: 'Monte Carlo with threads', stencil: 'stencil with threads', mandel: 'Mandelbrot with OpenMP', mine: 'your measurements' })[data] : DATA_LABEL[data];
  const [mode, setMode] = useState<Mode>('amdahl');
  const [f, setF] = useState(0.05);
  const [r, setR] = useState(REF.eSpeed.scalar);
  const [data, setData] = useState<Data>('mc');
  // vacío: los puntos los escribe el lector a partir de su propia ejecución del laboratorio
  const [mine, setMine] = useState('');
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);

  const pMax = mode === 'hetero' ? 24 : 32;
  const H = narrow ? 290 : 340;
  const m = { l: 40, r: 14, t: 14, b: 38 };
  const X = (p: number) => r2(m.l + ((p - 1) / (pMax - 1)) * (w - m.l - m.r));
  const Y = (S: number) => r2(H - m.b - (Math.min(S, pMax) / pMax) * (H - m.t - m.b));
  const ps = useMemo(() => Array.from({ length: 4 * (pMax - 1) + 1 }, (_, i) => 1 + i / 4), [pMax]);
  const path = (fn: (p: number) => number, domain = ps) => domain.map((p, i) => `${i ? 'L' : 'M'}${X(p)},${Y(fn(p))}`).join(' ');
  const intPs = useMemo(() => Array.from({ length: pMax }, (_, i) => i + 1), [pMax]);

  const points: [number, number][] = data === 'none' ? [] : data === 'mine' ? parsePoints(mine) : REF[data];
  const fFit = useMemo(() => fitAmdahl(points), [points]);
  const last = points.length ? points[points.length - 1] : null;

  // modo heterogéneo
  const staticCurve = intPs.map((p) => heteroSpeedup(f, p, r, 'static'));
  const bestStaticP = intPs[staticCurve.indexOf(Math.max(...staticCurve))];

  const xTicks = mode === 'hetero' ? [1, 4, 8, 12, 16, 20, 24] : [1, 4, 8, 12, 16, 20, 24, 28, 32];
  const yTicks = mode === 'hetero' ? [0, 4, 8, 12, 16, 20, 24] : [0, 4, 8, 12, 16, 20, 24, 28, 32];
  const asym = f > 0 ? 1 / f : Infinity;

  const reset = () => {
    setMode('amdahl');
    setF(0.05);
    setR(REF.eSpeed.scalar);
    setData('mc');
  };

  const fLabel = mode === 'gustafson' ? tr("Fracción secuencial $s$ (de la ejecución paralela)", "Sequential fraction $s$ (of the parallel run)") : tr("Fracción secuencial $f$", "Sequential fraction $f$");

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={
        mode === 'amdahl'
          ? tr("Mueve f y compara con los puntos medidos; pulsa «Ajustar» para la f que mejor los explica.", "Move f and compare it with the measured points; press “Fit” to find the f that best explains them.")
          : mode === 'gustafson'
            ? tr("Con el tiempo fijo y el problema creciendo con p, la misma fracción da una recta.", "With fixed time and a problem growing with p, the same fraction gives a straight line.")
            : tr("Baja la velocidad de los núcleos lentos y compara el reparto estático con el dinámico.", "Lower the speed of the slow cores and compare static and dynamic scheduling.")
      }
      controls={
        <>
          <Segmented
            label={tr("Modelo", "Model")}
            value={mode}
            options={[
              { value: 'amdahl', label: 'Amdahl' },
              { value: 'gustafson', label: 'Gustafson' },
              { value: 'hetero', label: tr("Heterogéneo", "Heterogeneous") },
            ]}
            onChange={setMode}
          />
          <Slider label={fLabel} value={f} min={0} max={0.4} step={0.001} onChange={setF} format={(v) => pct(v, 1)} color="var(--viz-2)" />
          {mode === 'hetero' && (
            <Slider label={tr("Velocidad de los 16 núcleos lentos $r$", "Speed of the 16 slow cores $r$")} value={r} min={0.2} max={1} step={0.01} onChange={setR} format={(v) => num(v, 2)} color="var(--viz-3)" />
          )}
          {mode === 'amdahl' && (
            <>
              <Segmented
                label={tr("Puntos medidos", "Measured points")}
                value={data}
                options={[
                  { value: 'mc', label: 'Monte Carlo' },
                  { value: 'stencil', label: 'Stencil' },
                  { value: 'mandel', label: 'OpenMP' },
                  { value: 'mine', label: tr("Tuyos", "Yours") },
                  { value: 'none', label: tr("Ninguno", "None") },
                ]}
                onChange={setData}
              />
              {data === 'mine' && (
                <label style={{ display: 'grid', gap: 4, font: '500 0.8rem var(--font-sans)', color: 'var(--ink-2)', minWidth: 0 }}>
                  Tus speedups como p:S, separados por comas
                  <input
                    value={mine}
                    placeholder={tr("p:S separados por comas, como 2:1.8, 4:3.1", "p:S separated by commas, e.g. 2:1.8, 4:3.1")}
                    onChange={(e) => setMine(e.target.value)}
                    spellCheck={false}
                    style={{ font: '0.85rem var(--font-mono)', padding: '0.35rem 0.5rem', border: '1px solid var(--line)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', minWidth: 0, width: '100%', boxSizing: 'border-box' }}
                  />
                </label>
              )}
              {points.length > 1 && <Button onClick={() => setF(Math.round(fFit * 1000) / 1000)}>{tr("Ajustar f a los puntos", "Fit f to the points")}</Button>}
            </>
          )}
        </>
      }
      readouts={
        mode === 'amdahl' ? (
          <>
            <Readout label={tr("S(24) con esta f", "S(24) with this f")} value={num(amdahl(f, 24), 2)} emphasis />
            <Readout label={tr("Eficiencia con 24", "Efficiency with 24")} value={pct(amdahl(f, 24) / 24, 0)} />
            <Readout label={tr("Límite 1/f con infinitos núcleos", "Limit 1/f with infinitely many cores")} value={f > 0 ? num(asym, 1) : '∞'} />
            {points.length > 1 && <Readout label={tr("f que mejor ajusta los puntos", "f that best fits the points")} value={pct(fFit, 1)} color="var(--viz-5)" />}
            {last && last[0] > 1 && <Readout label={`Karp-Flatt ${tr('con', 'with')} p = ${last[0]}`} value={pct(karpFlatt(last[1], last[0]), 1)} color="var(--viz-5)" />}
          </>
        ) : mode === 'gustafson' ? (
          <>
            <Readout label={tr("Speedup escalado con 24", "Scaled speedup with 24")} value={num(gustafson(f, 24), 2)} emphasis />
            <Readout label={tr("Amdahl con la misma cifra", "Amdahl with the same value")} value={num(amdahl(f, 24), 2)} />
            <Readout label={tr("f de Amdahl equivalente con 24", "Equivalent Amdahl f with 24")} value={pct(f / (f + 24 * (1 - f)), 2)} />
          </>
        ) : (
          <>
            <Readout label={tr("Capacidad C(24) en núcleos rápidos", "Capacity C(24) in fast cores")} value={num(capacity(24, r), 2)} />
            <Readout label={tr("S(24) dinámico", "Dynamic S(24)")} value={num(heteroSpeedup(f, 24, r, 'dynamic'), 2)} emphasis />
            <Readout label={tr("S(24) estático", "Static S(24)")} value={num(heteroSpeedup(f, 24, r, 'static'), 2)} />
            <Readout label={tr("Mejor p con reparto estático", "Best p with static scheduling")} value={`${bestStaticP}`} />
          </>
        )
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={tr("Speedup frente al número de núcleos", "Speedup versus number of cores")} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {yTicks.map((t) => (
            <g key={`y${t}`}>
              <line x1={m.l} x2={w - m.r} y1={Y(t)} y2={Y(t)} stroke="var(--viz-grid)" />
              <text x={m.l - 6} y={Y(t) + 3.5} fontSize={10.5} textAnchor="end" fill="var(--viz-text)">{t}</text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={`x${t}`} x={X(t)} y={H - m.b + 15} fontSize={10.5} textAnchor="middle" fill="var(--viz-text)">{t}</text>
          ))}
          <text x={r2((m.l + w - m.r) / 2)} y={H - 6} fontSize={11} textAnchor="middle" fill="var(--ink-2)">{tr("núcleos p", "cores p")}</text>
          <text x={12} y={r2(m.t + 8)} fontSize={11} fill="var(--ink-2)">S</text>
          {/* ideal */}
          <path d={path((p) => p)} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="5 4" />
          {mode === 'hetero' && (
            <>
              <line x1={X(8)} x2={X(8)} y1={m.t} y2={H - m.b} stroke="var(--ink-3)" strokeDasharray="2 3" />
              <text x={X(8) + 4} y={m.t + 10} fontSize={10.5} fill="var(--viz-text)">{tr("8 rápidos | 16 lentos", "8 fast | 16 slow")}</text>
              <path d={path((p) => capacity(p, r))} fill="none" stroke="var(--viz-3)" strokeWidth={1.4} strokeDasharray="1 3" />
              <path d={path((p) => heteroSpeedup(f, p, r, 'dynamic'))} fill="none" stroke="var(--viz-1)" strokeWidth={2.5} />
              <path d={intPs.map((p, i) => `${i ? 'L' : 'M'}${X(p)},${Y(staticCurve[i])}`).join(' ')} fill="none" stroke="var(--viz-8)" strokeWidth={2.5} />
              {intPs.map((p, i) => (
                <circle key={p} cx={X(p)} cy={Y(staticCurve[i])} r={2.4} fill="var(--viz-8)" />
              ))}
            </>
          )}
          {mode === 'gustafson' && (
            <>
              <path d={path((p) => amdahl(f, p))} fill="none" stroke="var(--viz-1)" strokeWidth={1.6} strokeDasharray="6 4" opacity={0.8} />
              <path d={path((p) => gustafson(f, p))} fill="none" stroke="var(--viz-2)" strokeWidth={2.6} />
            </>
          )}
          {mode === 'amdahl' && (
            <>
              {asym <= pMax && (
                <g>
                  <line x1={m.l} x2={w - m.r} y1={Y(asym)} y2={Y(asym)} stroke="var(--viz-2)" strokeWidth={1.2} strokeDasharray="3 3" />
                  <text x={w - m.r - 4} y={Y(asym) - 5} fontSize={10.5} textAnchor="end" fill="var(--viz-2)">{`1/f = ${num(asym, 1)}`}</text>
                </g>
              )}
              <path d={path((p) => amdahl(f, p))} fill="none" stroke="var(--viz-2)" strokeWidth={2.6} />
              {points.length > 1 && Math.abs(fFit - f) > 0.002 && <path d={path((p) => amdahl(fFit, p))} fill="none" stroke="var(--viz-5)" strokeWidth={1.4} strokeDasharray="4 3" />}
              {points.map(([p, S]) => (
                <circle key={`${p}-${S}`} cx={X(Math.min(p, pMax))} cy={Y(S)} r={4.5} fill="var(--viz-1)" stroke="var(--surface)" strokeWidth={1.5} />
              ))}
            </>
          )}
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={
            mode === 'amdahl'
              ? [
                  { label: 'ideal S = p', color: 'var(--ink-3)', kind: 'dash' },
                  { label: tr("Amdahl con f", "Amdahl with f"), color: 'var(--viz-2)', kind: 'line' },
                  ...(points.length ? [{ label: data === 'none' ? '' : dataLabel(data), color: 'var(--viz-1)', kind: 'dot' as const }] : []),
                  ...(points.length > 1 ? [{ label: tr("Amdahl con la f ajustada", "Amdahl with fitted f"), color: 'var(--viz-5)', kind: 'dash' as const }] : []),
                ]
              : mode === 'gustafson'
                ? [
                    { label: 'ideal S = p', color: 'var(--ink-3)', kind: 'dash' },
                    { label: tr("Gustafson: problema escalado", "Gustafson: scaled problem"), color: 'var(--viz-2)', kind: 'line' },
                    { label: tr("Amdahl: problema fijo", "Amdahl: fixed problem"), color: 'var(--viz-1)', kind: 'dash' },
                  ]
                : [
                    { label: tr("ideal homogéneo S = p", "homogeneous ideal S = p"), color: 'var(--ink-3)', kind: 'dash' },
                    { label: tr("capacidad C(p)", "capacity C(p)"), color: 'var(--viz-3)', kind: 'dash' },
                    { label: tr("reparto dinámico", "dynamic scheduling"), color: 'var(--viz-1)', kind: 'line' },
                    { label: tr("reparto estático", "static scheduling"), color: 'var(--viz-8)', kind: 'line' },
                  ]
          }
        />
      </div>
      {mode === 'amdahl' && points.length > 1 && (
        <Callout tone={fFit > 0.1 ? 'warn' : 'info'}>
          <RichText
            text={locale === 'en' ? `The ${data === 'none' ? '' : dataLabel(data)} points are explained by a sequential fraction of ${pct(fFit, 1)}. ${fFit > 0.1 ? 'No one writes a program with that much sequential work: what Amdahl attributes to f here is the GIL, shared bandwidth, slow cores and synchronization costs.' : 'A small f: there is little sequential work in the schedule and slow cores chiefly set the limit.'}` : `Los puntos de ${data === 'none' ? '' : dataLabel(data)} se explican con una fracción secuencial del ${pct(fFit, 1)}. ${
              fFit > 0.1
                ? 'Nadie escribe un programa con tanta parte secuencial: lo que Amdahl atribuye a f es aquí el GIL, el ancho de banda compartido, los núcleos lentos y el coste de sincronizar.'
                : 'Una f pequeña: el reparto apenas tiene partes secuenciales y el límite lo ponen sobre todo los núcleos lentos.'
            }`}
          />
        </Callout>
      )}
      {mode === 'hetero' && (
        <Callout tone="info">
          <RichText
            text={
              locale === 'en' ? (heteroSpeedup(f, 9, r, 'static') < heteroSpeedup(f, 8, r, 'static') ? `With static scheduling, going from 8 to 9 threads lowers speedup from ${num(heteroSpeedup(f, 8, r, 'static'), 2)} to ${num(heteroSpeedup(f, 9, r, 'static'), 2)}: the ninth thread lands on a slow core and everyone waits for it. With 24 threads, static scheduling performs like 24 slow cores.` : `With $r \\ge 8/9$ the ninth thread no longer slows the others. Lower $r$: as soon as $9r < 8$, static scheduling worsens when the first slow core is added.`) : heteroSpeedup(f, 9, r, 'static') < heteroSpeedup(f, 8, r, 'static')
                ? `Con reparto estático, pasar de 8 a 9 hilos baja el speedup de ${num(heteroSpeedup(f, 8, r, 'static'), 2)} a ${num(heteroSpeedup(f, 9, r, 'static'), 2)}: el noveno hilo cae en un núcleo lento y todos esperan por él. Con 24 hilos, el estático rinde como 24 núcleos lentos.`
                : `Con $r \\ge 8/9$ el noveno hilo ya no frena a los demás. Baja $r$: en cuanto $9r < 8$, el reparto estático empeora al añadir el primer núcleo lento.`
            }
          />
        </Callout>
      )}
    </Widget>
  );
}
