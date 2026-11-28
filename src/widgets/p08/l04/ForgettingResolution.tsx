import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Readout, Slider, Segmented, Legend, num, r2, rng, useWidth } from '@/widgets/kit';
import { normCdf } from './lib';

/**
 * Interactivo «¿Cuántas preguntas necesita el umbral?» (p08-l04).
 * Modelo emparejado: cada pregunta general cambia de acertada a fallada con probabilidad (d + δ)/2 y al revés con
 * probabilidad (d − δ)/2. La caída medida es la media de esas diferencias. El lector mueve n, la caída verdadera δ,
 * la tasa de discordancia d y el umbral τ, y ve con qué probabilidad la regla acepta la configuración.
 */

const SIMS = 80;

export default function ForgettingResolution({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [logN, setLogN] = useState(Math.log10(20));
  const [delta, setDelta] = useState(1);
  const [disc, setDisc] = useState(20);
  const [tau, setTau] = useState(2);
  const [rule, setRule] = useState<'punto' | 'ic'>('punto');
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);

  const n = Math.round(10 ** logN);
  const d = Math.max(disc / 100, Math.abs(delta) / 100 + 1e-6);
  const dl = delta / 100;
  const se = Math.sqrt((d - dl * dl) / n) * 100; // en puntos porcentuales
  const half = 1.96 * se;
  const cut = rule === 'punto' ? tau : tau - half;
  const pAccept = normCdf((cut - delta) / se);
  const se0 = Math.sqrt(d / n) * 100;
  const pAcceptIfZero = normCdf((rule === 'punto' ? tau : tau - 1.96 * se0) / se0);

  // experimentos simulados con el modelo discreto exacto
  const sims = useMemo(() => {
    const g = rng(7);
    const pPlus = (d + dl) / 2;
    const pMinus = (d - dl) / 2;
    return Array.from({ length: SIMS }, () => {
      let s = 0;
      for (let i = 0; i < n; i++) {
        const u = g.uniform();
        if (u < pPlus) s += 1;
        else if (u < pPlus + pMinus) s -= 1;
      }
      return (100 * s) / n;
    });
  }, [n, d, dl]);

  const lo = Math.min(delta - 4.2 * se, cut - 1, -2);
  const hi = Math.max(delta + 4.2 * se, tau + 1, 3);
  const H = width < 480 ? 260 : 330;
  const M = { l: 14, r: 14, t: 14, b: 62 };
  const X = (v: number) => r2(M.l + ((v - lo) / (hi - lo)) * (width - M.l - M.r));
  const peak = 1 / (se * Math.sqrt(2 * Math.PI));
  const Y = (p: number) => r2(H - M.b - (p / peak) * (H - M.t - M.b - 20));
  const dens = (x: number) => Math.exp(-0.5 * ((x - delta) / se) ** 2) / (se * Math.sqrt(2 * Math.PI));
  const xs = Array.from({ length: 161 }, (_, i) => lo + ((hi - lo) * i) / 160);
  const curve = xs.map((x) => `${X(x)},${Y(dens(x))}`).join(' ');
  const accXs = xs.filter((x) => x <= cut);
  const area = accXs.length
    ? `${X(accXs[0])},${Y(0)} ${accXs.map((x) => `${X(x)},${Y(dens(x))}`).join(' ')} ${X(Math.min(cut, hi))},${Y(dens(Math.min(cut, hi)))} ${X(Math.min(cut, hi))},${Y(0)}`
    : '';
  const maxTicks = Math.max(4, Math.floor(width / 60));
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((st) => (hi - lo) / st <= maxTicks) ?? 50;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  const accepted = sims.filter((s) => (rule === 'punto' ? s <= tau : s + half <= tau)).length;

  return (
    <Widget
      hint={en ? "Start with 20 questions and a true drop of 1 point. Increase $n$ to see when the rule becomes more reliable than a coin flip." : "Empieza con 20 preguntas y una caída verdadera de 1 punto: la regla acierta casi por azar. Sube $n$ hasta que la decisión deje de ser una moneda."}
      onReset={() => {
        setLogN(Math.log10(20));
        setDelta(1);
        setDisc(20);
        setTau(2);
        setRule('punto');
      }}
      controls={
        <>
          <Slider label={en ? "Questions per task $n$" : "Preguntas por tarea $n$"} value={logN} min={Math.log10(20)} max={Math.log10(10000)} step={0.01} onChange={setLogN} format={() => String(n)} />
          <Slider label={en ? "True drop $\\delta$ (pp)" : "Caída verdadera $\\delta$ (pp)"} value={delta} min={-3} max={8} step={0.5} onChange={setDelta} format={(v) => num(v, 1)} />
          <Slider label={en ? "Discordance $d$ (% that change)" : "Discordancia $d$ (% que cambia)"} value={disc} min={2} max={40} step={1} onChange={setDisc} format={(v) => `${Math.round(v)} %`} />
          <Slider label={en ? "Threshold $\\tau$ (pp)" : "Umbral $\\tau$ (pp)"} value={tau} min={0.5} max={6} step={0.5} onChange={setTau} format={(v) => num(v, 1)} />
          <Segmented
            label={en ? "Rule" : "Regla"}
            value={rule}
            onChange={setRule}
            options={[
              { value: 'punto', label: (en ? "Estimate $\\le \\tau$" : "Estimación $\\le \\tau$") },
              { value: 'ic', label: (en ? "Upper bound $\\le \\tau$" : "Límite superior $\\le \\tau$") },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Standard error of the drop" : "Error típico de la caída"} value={`${num(se, 2)} pp`} />
          <Readout label={en ? "95% CI half-width" : "Semiancho del IC del 95 %"} value={`${num(half, 2)} pp`} />
          <Readout label={en ? "Resolution (one question)" : "Resolución (una pregunta)"} value={`${num(100 / n, 2)} pp`} />
          <Readout label={en ? "P(rule accepts)" : "P(la regla acepta)"} value={`${Math.round(100 * pAccept)} %`} emphasis />
          <Readout label={en ? "P(accepts) if the true drop is zero" : "P(acepta) si no hubiera caída"} value={`${Math.round(100 * pAcceptIfZero)} %`} />
          <Readout label={en ? "Simulations accepted" : "Simulaciones aceptadas"} value={(en ? `${accepted} of ${SIMS}` : `${accepted} de ${SIMS}`)} color="var(--viz-3)" />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={en ? "Measured drop distribution and acceptance region" : "Distribución de la caída medida y zona de aceptación"} style={{ display: 'block' }}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={X(v)} x2={X(v)} y1={M.t} y2={H - M.b} stroke="var(--viz-grid)" />
              <text x={X(v)} y={H - M.b + 14} textAnchor="middle" fontSize={11} fill="var(--viz-text)">{num(v, step < 1 ? 1 : 0)}</text>
            </g>
          ))}
          {area && <polygon points={area} fill="var(--viz-3)" opacity={0.25} />}
          <polyline points={curve} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
          <line x1={X(delta)} x2={X(delta)} y1={M.t} y2={H - M.b} stroke="var(--ink-2)" strokeDasharray="3 3" />
          <line x1={X(tau)} x2={X(tau)} y1={M.t} y2={H - M.b} stroke="var(--viz-8)" strokeWidth={2} />
          <text x={X(tau) + 4} y={M.t + 10} fontSize={11} fill="var(--viz-8)">τ</text>
          {rule === 'ic' && cut > lo && (
            <>
              <line x1={X(cut)} x2={X(cut)} y1={M.t} y2={H - M.b} stroke="var(--viz-8)" strokeWidth={1.2} strokeDasharray="5 4" />
              <text x={X(cut) - 4} y={M.t + 10} fontSize={11} textAnchor="end" fill="var(--viz-8)">τ − 1.96·SE</text>
            </>
          )}
          <line x1={M.l} x2={width - M.r} y1={H - M.b} y2={H - M.b} stroke="var(--viz-axis)" />
          {sims.map((s, i) => {
            const ok = rule === 'punto' ? s <= tau : s + half <= tau;
            return <circle key={i} cx={X(Math.min(hi, Math.max(lo, s)))} cy={r2(H - M.b + 26 + (i % 4) * 5)} r={2.6} fill={ok ? 'var(--viz-3)' : 'var(--viz-8)'} opacity={0.85} />;
          })}
          <text x={(M.l + width - M.r) / 2} y={H - 6} textAnchor="middle" fontSize={12} fill="var(--ink-2)">{en ? "Measured drop on the general task (pp)" : "Caída medida en la tarea general (pp)"}</text>
        </svg>
        <Legend
          items={[
            { label: (en ? "distribution of the measured drop" : "distribución de la caída medida"), color: 'var(--viz-1)', kind: 'line' },
            { label: (en ? "acceptance region" : "zona en que la regla acepta"), color: 'var(--viz-3)', kind: 'area' },
            { label: (en ? "true drop" : "caída verdadera"), color: 'var(--ink-2)', kind: 'dash' },
            { label: (en ? "accepted simulation" : "simulación aceptada"), color: 'var(--viz-3)', kind: 'dot' },
            { label: (en ? "rejected simulation" : "simulación rechazada"), color: 'var(--viz-8)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
