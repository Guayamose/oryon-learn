import type { Locale } from '@/lib/i18n';
import { useRef, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, RichText } from '@/widgets/kit';
import { effRank, num, panelTitle, SvgText, useWidth, useNarrow, p2 } from './lib';

/*
  Interactivo «Rango efectivo» de m12-l23.
  Pregunta: ¿qué mide exp(H(p)) con p_k = σ_k / Σ σ_j, y en qué se diferencia del rango numérico?
  Seis valores singulares que el lector arrastra; se comparan el rango numérico (σ_k > 10⁻⁶ σ_max), el rango efectivo
  y el número de componentes que explican el 90 % de la varianza (Σ σ_k²).
*/

const PRESETS: Record<string, number[]> = {
  sano: [1, 0.85, 0.7, 0.6, 0.5, 0.45],
  dimensional: [1, 0.55, 0.06, 0.03, 0, 0],
  dominante: [1, 0.12, 0.1, 0.08, 0.06, 0.05],
};
const INIT = 'dimensional';

export default function EffectiveRankDial({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [sv, setSv] = useState<number[]>(PRESETS[INIT]);
  const [preset, setPreset] = useState<string>(INIT);
  const [noise, setNoise] = useState(false);
  const [ref, w] = useWidth<HTMLDivElement>(520, 260);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<number | null>(null);

  const eff = sv.map((v) => (noise ? Math.max(v, 1e-4) : v));
  const smax = Math.max(...eff);
  const numRank = eff.filter((v) => smax > 0 && v > 1e-6 * smax).length;
  const er = effRank(eff);
  const tot = eff.reduce((a, b) => a + b, 0);
  const p = eff.map((v) => (tot > 0 ? v / tot : 0));
  const H = -p.reduce((s, q) => (q > 0 ? s + q * Math.log(q) : s), 0);
  const var2 = eff.map((v) => v * v);
  const vt = var2.reduce((a, b) => a + b, 0);
  const sorted = [...var2].sort((a, b) => b - a);
  let k90 = 0;
  let acc = 0;
  for (const v of sorted) {
    if (vt <= 0) break;
    acc += v;
    k90++;
    if (acc >= 0.9 * vt) break;
  }

  const W = Math.max(260, w);
  const Hh = narrow ? 210 : 240;
  const top = 26;
  const bottom = 40;
  const bw = W / sv.length;
  const yOf = (v: number) => p2(Hh - bottom - v * (Hh - top - bottom));
  const valFromEvent = (e: React.PointerEvent) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return null;
    const y = ((e.clientY - r.top) / r.height) * Hh;
    return Math.max(0, Math.min(1, (Hh - bottom - y) / (Hh - top - bottom)));
  };
  const onDown = (i: number) => (e: React.PointerEvent) => {
    drag.current = i;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const v = valFromEvent(e);
    if (v !== null) update(i, v);
  };
  const onMove = (e: React.PointerEvent) => {
    if (drag.current === null) return;
    const v = valFromEvent(e);
    if (v !== null) update(drag.current, v);
  };
  const update = (i: number, v: number) => {
    setSv((s) => s.map((x, j) => (j === i ? Math.round(v * 100) / 100 : x)));
    setPreset('libre');
  };
  const reset = () => {
    setSv(PRESETS[INIT]);
    setPreset(INIT);
    setNoise(false);
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Drag the bars or use the arrow keys with a bar selected. Enable rounding noise and compare how the numerical and effective ranks respond." : "Arrastra las barras (o usa las flechas con una barra seleccionada). Activa el ruido de redondeo y compara cómo reaccionan el rango numérico y el efectivo."}
      controls={
        <>
          <Segmented
            label={en ? "Starting spectrum" : "Espectro de partida"}
            value={preset}
            onChange={(v) => {
              setPreset(v);
              if (PRESETS[v]) setSv(PRESETS[v]);
            }}
            options={[
              { value: 'sano', label: (en ? "Spread out" : 'Repartido') },
              { value: 'dimensional', label: (en ? "Two dominant" : 'Dos dominantes') },
              { value: 'dominante', label: (en ? "One dominant" : 'Uno dominante') },
              { value: 'libre', label: (en ? "Custom" : 'Libre') },
            ]}
          />
          <Toggle label={en ? "Rounding noise: every $\\sigma_k$ is at least $10^{-4}$" : "Ruido de redondeo: ningún $\\sigma_k$ por debajo de $10^{-4}$"} checked={noise} onChange={setNoise} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Effective rank $e^{H(p)}$" : "Rango efectivo $e^{H(p)}$"} value={tot > 0 ? num(er, 3) : (en ? "undefined" : 'indefinido')} emphasis />
          <Readout label={en ? "Entropy $H(p)$" : "Entropía $H(p)$"} value={tot > 0 ? `${num(H, 3)} nats` : (en ? "undefined" : 'indefinida')} />
          <Readout label={en ? "Numerical rank ($\\sigma_k > 10^{-6}\\sigma_{\\max}$)" : "Rango numérico ($\\sigma_k > 10^{-6}\\sigma_{\\max}$)"} value={String(numRank)} />
          <Readout label={en ? "Components for 90% of $\\sum\\sigma_k^2$" : "Componentes para el 90 % de $\\sum\\sigma_k^2$"} value={String(k90)} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Singular values $\\sigma_1, \\dots, \\sigma_6$ of the representation matrix" : "Valores singulares $\\sigma_1, \\dots, \\sigma_6$ de la matriz de representaciones"} />
        </div>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${p2(W)} ${Hh}`}
          width={p2(W)}
          height={Hh}
          role="img"
          aria-label={en ? "Draggable singular values" : "Valores singulares arrastrables"}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'none' }}
          onPointerMove={onMove}
          onPointerUp={() => (drag.current = null)}
          onPointerLeave={() => (drag.current = null)}
        >
          <line x1={0} x2={p2(W)} y1={yOf(0)} y2={yOf(0)} stroke="var(--viz-axis)" />
          {sv.map((v, i) => {
            const ev = eff[i];
            const x = i * bw;
            return (
              <g key={i}>
                <rect
                  x={p2(x + bw * 0.12)}
                  y={top - 6}
                  width={p2(bw * 0.76)}
                  height={p2(Hh - bottom - top + 6)}
                  fill="transparent"
                  style={{ cursor: 'ns-resize' }}
                  onPointerDown={onDown(i)}
                  tabIndex={0}
                  role="slider"
                  aria-label={`sigma ${i + 1}`}
                  aria-valuemin={0}
                  aria-valuemax={1}
                  aria-valuenow={v}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp') update(i, Math.min(1, v + 0.01));
                    if (e.key === 'ArrowDown') update(i, Math.max(0, v - 0.01));
                  }}
                />
                <rect x={p2(x + bw * 0.22)} y={yOf(ev)} width={p2(bw * 0.56)} height={p2(Math.max(0, yOf(0) - yOf(ev)))} fill="var(--viz-1)" opacity={0.85} rx={2} style={{ pointerEvents: 'none' }} />
                <circle cx={p2(x + bw / 2)} cy={yOf(ev)} r={6} fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                <SvgText x={x + bw / 2} y={yOf(ev) - 10} anchor="middle" size={10} weight={500}>
                  {ev > 0 && ev < 0.01 ? '10⁻⁴' : num(ev, 2)}
                </SvgText>
                <SvgText x={x + bw / 2} y={Hh - bottom + 16} anchor="middle" size={11}>{`σ${i + 1}`}</SvgText>
                <SvgText x={x + bw / 2} y={Hh - bottom + 32} anchor="middle" size={10} color="var(--ink-3)">
                  {tot > 0 ? `p = ${num(p[i], 2)}` : 'p = n/d'}
                </SvgText>
              </g>
            );
          })}
        </svg>
      </div>
    </Widget>
  );
}
