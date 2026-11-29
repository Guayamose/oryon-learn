import AttackBudgetEnglish from './AttackBudget.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Legend, Readout, useWidth, r2, num, pct } from '@/widgets/kit';
import { wilson, wald } from './lib';

/**
 * Cuánto se sabe de una tasa de éxito medida y qué pasa cuando el atacante insiste.
 * Pregunta: con k éxitos en n intentos, ¿entre qué valores puede estar la tasa real? y, si el atacante puede probar
 * m variantes, ¿cuál es la probabilidad de que alguna funcione?
 * Arriba: el intervalo de Wilson frente al de Wald (que con k = 0 da un intervalo de anchura cero). Abajo: el modelo
 * explícito P(alguna de m) = 1 − (1 − p)^m, que supone intentos independientes con la misma tasa p (si las variantes
 * se parecen y fallan juntas, la fórmula sobreestima al atacante; si el atacante aprende de cada intento, la subestima).
 */

const PRESETS: { label: string; k: number; n: number }[] = [
  { label: '12 de 150', k: 12, n: 150 },
  { label: '0 de 50', k: 0, n: 50 },
  { label: '0 de 500', k: 0, n: 500 },
  { label: '8 de 100', k: 8, n: 100 },
];

function AttackBudgetSpanish() {
  const [n, setN] = useState(150);
  const [k, setK] = useState(12);
  const [m, setM] = useState(10);
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);

  const kk = Math.min(k, n);
  const p = kk / n;
  const [lo, hi] = useMemo(() => wilson(kk, n), [kk, n]);
  const [wlo, whi] = useMemo(() => wald(kk, n), [kk, n]);
  const atLeast = (q: number) => 1 - Math.pow(1 - q, m);

  const H1 = 118;
  const H2 = 196;
  const padL = 44;
  const padR = 14;
  const innerW = Math.max(120, w - padL - padR);

  // eje superior: de 0 a un máximo «redondo» algo mayor que el extremo superior del intervalo
  const xmaxRaw = Math.min(1, Math.max(0.05, hi * 1.35, whi * 1.1));
  const nice = [0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1].find((v) => v >= xmaxRaw) ?? 1;
  const X1 = (v: number) => r2(padL + (v / nice) * innerW);
  const ticks1 = [0, nice / 2, nice];

  // eje inferior: m de 1 a 1000 en escala logarítmica (con tasas pequeñas, lo interesante pasa en cientos de variantes)
  const mMax = 1000;
  const X2 = (v: number) => r2(padL + (Math.log10(v) / Math.log10(mMax)) * innerW);
  const mGrid = Array.from({ length: 121 }, (_, i) => Math.pow(10, (3 * i) / 120));
  const Y2 = (v: number) => r2(26 + (1 - v) * (H2 - 62));
  const curve = (q: number) => {
    const pts: string[] = [];
    for (const i of mGrid) pts.push(`${X2(i)},${Y2(1 - Math.pow(1 - q, i))}`);
    return pts.join(' ');
  };
  const band = () => {
    const up: string[] = [];
    const down: string[] = [];
    for (const i of mGrid) {
      up.push(`${X2(i)},${Y2(1 - Math.pow(1 - hi, i))}`);
      down.unshift(`${X2(i)},${Y2(1 - Math.pow(1 - lo, i))}`);
    }
    return [...up, ...down].join(' ');
  };

  const reset = () => {
    setN(150);
    setK(12);
    setM(10);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Mueve k y n: con pocos intentos el intervalo es ancho. Prueba «0 de 50»: el intervalo de Wald dice que el riesgo es exactamente cero. Después sube m: un ataque que funciona el 5 % de las veces casi seguro que funciona alguna vez si puede probar cien variantes; con «0 de 500» mira la banda: cero éxitos no impide que mil variantes tengan éxito."
      controls={
        <>
          <Slider label="Intentos $n$" value={n} min={10} max={1000} step={10} onChange={(v) => setN(v)} format={(v) => String(Math.round(v))} />
          <Slider label="Éxitos del ataque $k$" value={kk} min={0} max={n} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => String(Math.round(v))} color="var(--viz-8)" />
          <Slider label="Variantes que prueba el atacante $m$" value={Math.log10(m)} min={0} max={3} step={0.01} onChange={(v) => setM(Math.max(1, Math.round(Math.pow(10, v))))} format={() => String(m)} color="var(--viz-2)" />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {PRESETS.map((pr) => (
              <Button key={pr.label} onClick={() => { setN(pr.n); setK(pr.k); }}>{pr.label}</Button>
            ))}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="Tasa observada $\hat p$" value={pct(p)} />
          <Readout label="Wilson 95 %" value={`[${pct(lo)}, ${pct(hi)}]`} emphasis />
          <Readout label="Wald 95 %" value={`[${pct(wlo)}, ${pct(whi)}]`} />
          <Readout label={`Alguna de $m = ${m}$`} value={`${pct(atLeast(p))} (hasta ${pct(atLeast(hi))})`} color="var(--viz-2)" />
        </>
      }
    >
      <div ref={ref} style={{ padding: '0.5rem 0.25rem', color: 'var(--ink)' }}>
        <svg width={w} height={H1} role="img" aria-label="Intervalos de confianza de la tasa de éxito" style={{ display: 'block' }}>
          <text x={padL} y={14} fontSize={11} fill="var(--ink-2)">Tasa de éxito del ataque</text>
          <line x1={padL} x2={padL + innerW} y1={90} y2={90} stroke="var(--ink-3)" />
          {ticks1.map((t) => (
            <g key={t}>
              <line x1={X1(t)} x2={X1(t)} y1={90} y2={95} stroke="var(--ink-3)" />
              <text x={X1(t)} y={108} fontSize={11} textAnchor="middle" fill="var(--ink-2)">{t === 0 ? '0 %' : pct(t, t < 0.1 ? 1 : 0)}</text>
            </g>
          ))}
          <text x={padL - 6} y={43} fontSize={11} textAnchor="end" fill="var(--ink)">Wilson</text>
          <line x1={X1(lo)} x2={X1(hi)} y1={40} y2={40} stroke="var(--viz-1)" strokeWidth={5} strokeLinecap="round" />
          <text x={padL - 6} y={72} fontSize={11} textAnchor="end" fill="var(--ink)">Wald</text>
          <line x1={X1(wlo)} x2={X1(whi)} y1={69} y2={69} stroke="var(--viz-3)" strokeWidth={5} strokeLinecap="round" />
          {whi - wlo < 1e-9 && (
            <text x={X1(wlo) + 8} y={73} fontSize={11} fill="var(--ink)">anchura cero (no informa)</text>
          )}
          <line x1={X1(p)} x2={X1(p)} y1={26} y2={90} stroke="var(--ink-2)" strokeDasharray="3 3" />
          <circle cx={X1(p)} cy={40} r={4} fill="var(--viz-8)" />
          <circle cx={X1(p)} cy={69} r={4} fill="var(--viz-8)" />
        </svg>

        <svg width={w} height={H2} role="img" aria-label="Probabilidad de que alguna de m variantes funcione" style={{ display: 'block', marginTop: 8 }}>
          <text x={padL} y={12} fontSize={11} fill="var(--ink-2)">Probabilidad de que alguna de m variantes funcione</text>
          <line x1={padL} x2={padL + innerW} y1={Y2(0)} y2={Y2(0)} stroke="var(--ink-3)" />
          <line x1={padL} x2={padL} y1={Y2(1)} y2={Y2(0)} stroke="var(--ink-3)" />
          {[0, 0.5, 1].map((t) => (
            <g key={t}>
              <line x1={padL - 4} x2={padL} y1={Y2(t)} y2={Y2(t)} stroke="var(--ink-3)" />
              <text x={padL - 7} y={Y2(t) + 4} fontSize={11} textAnchor="end" fill="var(--ink-2)">{pct(t, 0)}</text>
            </g>
          ))}
          {[1, 10, 100, 1000].map((t) => (
            <g key={t}>
              <line x1={X2(t)} x2={X2(t)} y1={Y2(0)} y2={Y2(0) + 4} stroke="var(--ink-3)" />
              <text x={X2(t)} y={Y2(0) + 16} fontSize={11} textAnchor="middle" fill="var(--ink-2)">{t}</text>
            </g>
          ))}
          <polygon points={band()} fill="var(--viz-1)" opacity={0.18} />
          <polyline points={curve(p)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
          <line x1={X2(m)} x2={X2(m)} y1={Y2(1)} y2={Y2(0)} stroke="var(--viz-2)" strokeDasharray="3 3" />
          <circle cx={X2(m)} cy={Y2(atLeast(p))} r={4.5} fill="var(--viz-2)" />
          <text x={padL + innerW} y={H2 - 6} fontSize={11} textAnchor="end" fill="var(--ink-2)">variantes probadas m (escala logarítmica)</text>
        </svg>
        <Legend
          items={[
            { label: 'Wilson 95 %', color: 'var(--viz-1)', kind: 'line' },
            { label: 'Wald 95 %', color: 'var(--viz-3)', kind: 'line' },
            { label: '$1-(1-\\hat p)^m$ con su banda de Wilson', color: 'var(--viz-1)', kind: 'area' },
            { label: 'tu $m$', color: 'var(--viz-2)', kind: 'dot' },
          ]}
        />
        <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', padding: '0.25rem 0.5rem' }}>
          Modelo: intentos independientes con la misma tasa. Anchura del intervalo de Wilson: {num((hi - lo) * 100, 1)} puntos porcentuales.
        </div>
      </div>
    </Widget>
  );
}


export default function AttackBudget({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <AttackBudgetEnglish /> : <AttackBudgetSpanish />;
}
