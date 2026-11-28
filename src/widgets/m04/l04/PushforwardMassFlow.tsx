import type { Locale } from '@/lib/i18n';
const LABEL_EN: Record<string, string> = {
  "X(ω) = ω: ley uniforme": "X(ω) = ω: uniform law",
  "X(ω) ≈ ω²: masa hacia el 0": "X(ω) ≈ ω²: mass toward 0",
  "Con una meseta: átomo": "With a plateau: atom",
  "Tienda: dos ramas": "Tent: two branches",
  "Escalón: dos átomos": "Step: two atoms"
};
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Segment, PointMark, Polygon, Curve, Slider, Select, Toggle, Readout, Legend, RichText, clamp, type Vec2 } from '@/widgets/kit';
import { PlotText, panelTitle, useNarrow, fx } from './lib';

/*
  Interactivo 4 de m04-l04: la ley como masa transportada.
  Pregunta: ¿cómo se reparte en R la masa uniforme de Ω = [0, 1] cuando X la empuja?
  X es una función a trozos (cuatro tramos lineales) que el lector deforma. A la derecha aparece su ley, la medida
  imagen: donde X es casi plana la masa se amontona (densidad alta, y átomo si es plana del todo) y donde es empinada
  se diluye. La densidad en y es Σ 1/|X'(ω)| sobre las preimágenes de y: la fórmula de cambio de variables.
*/

const PIECES = 4;
const W = 1 / PIECES;
const HX0 = 1.1; // origen del histograma en el eje x del plano
const HW = 0.42; // anchura máxima de las barras
const DCAP = 4; // densidad que ocupa todo el ancho
const BINS = 60;
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];

const PRESETS: Record<string, { label: string; ys: number[]; joined: boolean }> = {
  ident: { label: 'X(ω) = ω: ley uniforme', ys: [0, 0.25, 0.25, 0.5, 0.5, 0.75, 0.75, 1], joined: true },
  square: { label: 'X(ω) ≈ ω²: masa hacia el 0', ys: [0, 0.0625, 0.0625, 0.25, 0.25, 0.5625, 0.5625, 1], joined: true },
  plateau: { label: 'Con una meseta: átomo', ys: [0, 0.3, 0.3, 0.3, 0.3, 0.7, 0.7, 1], joined: true },
  tent: { label: 'Tienda: dos ramas', ys: [0, 0.5, 0.5, 1, 1, 0.5, 0.5, 0], joined: true },
  step: { label: 'Escalón: dos átomos', ys: [0.2, 0.2, 0.2, 0.2, 0.8, 0.8, 0.8, 0.8], joined: false },
};

export default function PushforwardMassFlow({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [preset, setPreset] = useState('plateau');
  const [ys, setYs] = useState<number[]>(PRESETS.plateau.ys);
  const [joined, setJoined] = useState(true);
  const [probe, setProbe] = useState(0.5);
  const [flow, setFlow] = useState(true);
  const narrow = useNarrow();

  const setY = (idx: number, raw: number) => {
    const next = [...ys];
    let v = clamp(raw, 0, 1);
    const partner = idx % 2 === 0 ? idx + 1 : idx - 1;
    if (Math.abs(v - next[partner]) < 0.025) v = next[partner];
    if (Math.abs(v) < 0.02) v = 0;
    if (Math.abs(v - 1) < 0.02) v = 1;
    next[idx] = v;
    if (joined) {
      if (idx % 2 === 1 && idx < 2 * PIECES - 1) next[idx + 1] = v;
      if (idx % 2 === 0 && idx > 0) next[idx - 1] = v;
    }
    setYs(next);
    setPreset('custom');
  };
  const load = (k: string) => {
    setYs([...PRESETS[k].ys]);
    setJoined(PRESETS[k].joined);
    setPreset(k);
  };

  const X = (w: number) => {
    const p = Math.min(PIECES - 1, Math.max(0, Math.floor(w / W)));
    return ys[2 * p] + ((ys[2 * p + 1] - ys[2 * p]) * (w - p * W)) / W;
  };

  // ley exacta: cada tramo lineal reparte su masa 1/4 de forma uniforme en [lo, hi] (o la concentra si es plano)
  const law = useMemo(() => {
    const pieces = Array.from({ length: PIECES }, (_, p) => {
      const y0 = ys[2 * p];
      const y1 = ys[2 * p + 1];
      const d = Math.abs(y1 - y0);
      return { p, lo: Math.min(y0, y1), hi: Math.max(y0, y1), flat: d < 1e-9, dens: d < 1e-9 ? 0 : W / d, slope: (y1 - y0) / W };
    });
    // átomos: tramos planos agrupados por altura
    const atoms: { y: number; mass: number; from: number[] }[] = [];
    for (const pc of pieces) {
      if (!pc.flat) continue;
      const a = atoms.find((t) => Math.abs(t.y - pc.lo) < 1e-6);
      if (a) {
        a.mass += W;
        a.from.push(pc.p);
      } else atoms.push({ y: pc.lo, mass: W, from: [pc.p] });
    }
    const bw = 1 / BINS;
    const bars = Array.from({ length: BINS }, (_, b) => {
      const a0 = b * bw;
      const a1 = a0 + bw;
      return pieces.map((pc) => (pc.flat ? 0 : (pc.dens * Math.max(0, Math.min(a1, pc.hi) - Math.max(a0, pc.lo))) / bw));
    });
    const dens = (y: number) => pieces.reduce((s, pc) => s + (!pc.flat && y > pc.lo && y < pc.hi ? pc.dens : 0), 0);
    const cdf = (y: number) =>
      pieces.reduce((s, pc) => {
        if (pc.flat) return s + (pc.lo <= y ? W : 0);
        const t = clamp((y - pc.lo) / (pc.hi - pc.lo), 0, 1);
        return s + W * t;
      }, 0);
    const acMass = pieces.reduce((s, pc) => s + (pc.flat ? 0 : W), 0);
    return { pieces, atoms, bars, dens, cdf, acMass };
  }, [ys]);

  const pre = law.pieces
    .filter((pc) => !pc.flat && probe > pc.lo && probe < pc.hi)
    .map((pc) => ({ p: pc.p, w: pc.p * W + (W * (probe - ys[2 * pc.p])) / (ys[2 * pc.p + 1] - ys[2 * pc.p]), slope: pc.slope }));
  const probeAtom = law.atoms.find((a) => Math.abs(a.y - probe) < 1e-6);

  const flowIds = Array.from({ length: narrow ? 20 : 32 }, (_, i) => (i + 0.5) / (narrow ? 20 : 32));
  const margin = { left: 34, right: 10, top: 10, bottom: 10 };

  const atomsText = law.atoms.length ? law.atoms.map((a) => `${fx(a.y, 2)} (${fx(a.mass, 2)})`).join(',  ') : (en ? "none" : 'ninguno');

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => load('plateau')}
      hint={en ? "Drag the endpoints of the four segments vertically. Flatten a segment to create an atom; Join moves adjacent endpoints together. The probe reads the density at $y^*$." : "Arrastra los extremos de los cuatro tramos (solo en vertical). Aplana un tramo para crear un átomo; con «Unir» las juntas se mueven a la vez. La sonda lee la densidad en $y^*$."}
      controls={
        <>
          <Select label={en ? "Example" : "Ejemplo"} value={preset} options={[...Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: en ? (LABEL_EN[v.label] ?? v.label) : v.label })), ...(preset === 'custom' ? [{ value: 'custom', label: (en ? "Your function" : 'Tu función') }] : [])]} onChange={(k) => k !== 'custom' && load(k)} />
          <Slider label={en ? "Probe $y^*$" : "Sonda $y^*$"} value={probe} min={0.01} max={0.99} step={0.01} onChange={setProbe} />
          <Toggle label={en ? "Join endpoints (continuous X)" : "Unir las juntas (X continua)"} checked={joined} onChange={setJoined} />
          <Toggle label={en ? "Show the mass flow" : "Mostrar el flujo de masa"} checked={flow} onChange={setFlow} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Atoms: position (mass)" : "Átomos: posición (masa)"} value={atomsText} />
          <Readout label={en ? "Mass with a density" : "Masa con densidad"} value={fx(law.acMass, 2)} />
          <Readout label={en ? "Preimages of $y^*$" : "Preimágenes de $y^*$"} value={probeAtom ? en ? `whole segment (atom of mass ${fx(probeAtom.mass, 2)})` : `todo un tramo (átomo de masa ${fx(probeAtom.mass, 2)})` : pre.length ? pre.map((q) => fx(q.w, 3)).join(',  ') : (en ? "none" : 'ninguna')} />
          <Readout label={en ? "Density $\\sum 1/\\abs{X'(\\omega)}$ at $y^*$" : "Densidad $\\sum 1/\\abs{X'(\\omega)}$ en $y^*$"} value={probeAtom ? (en ? "∞ (atom)" : '∞ (átomo)') : pre.length ? pre.map((q) => `1/${fx(Math.abs(q.slope), 2)}`).join(' + ') + ` = ${fx(law.dens(probe), 3)}` : '0'} emphasis />
          <Readout label="$\Pr(X \le y^*)$" value={fx(law.cdf(probe), 3)} />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Left: $X(\\omega)$ on $\\Omega = [0, 1]$ with uniform mass. Right: its law, with mass stacked by origin" : "A la izquierda, $X(\\omega)$ sobre $\\Omega = [0, 1]$ con masa uniforme. A la derecha, su ley: la masa de cada origen, apilada"} />
        </div>
        <Plot x={[0, HX0 + HW + 0.06]} y={[-0.16, 1.05]} equal={false} height={narrow ? 300 : 360} grid={false} ticks={false} margin={margin} ariaLabel={en ? "Function X from Omega to R and its law" : "Función X de Omega en R y su ley"}>
          {/* rejilla y etiquetas del plano de la gráfica */}
          {[0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <Segment from={[t, 0]} to={[t, 1]} color="var(--viz-grid)" width={1} />
              <Segment from={[0, t]} to={[1, t]} color="var(--viz-grid)" width={1} />
              <PlotText at={[t, 0]} offset={[0, 14]} style={{ fontWeight: 400, fontSize: 11 }}>{fx(t, 2)}</PlotText>
              {/* dentro del área de dibujo: a la izquierda del eje lo recortaría el Plot */}
              <PlotText at={[0, t]} offset={[5, t === 1 ? 9 : -8]} anchor="start" style={{ fontWeight: 400, fontSize: 11 }}>{fx(t, 2)}</PlotText>
            </g>
          ))}
          <PlotText at={[1, 0]} offset={[22, 14]} anchor="start" style={{ fontWeight: 400, fontSize: 11 }}>ω</PlotText>
          {/* eje de llegada de la ley */}
          <Segment from={[HX0, 0]} to={[HX0, 1]} color="var(--ink-3)" width={1.5} />
          <PlotText at={[HX0 + HW / 2, 1.03]} style={{ fontWeight: 400, fontSize: 11 }}>{en ? "law of X" : "ley de X"}</PlotText>
          {/* Ω con sus cuatro tramos, coloreados por origen */}
          {COLORS.map((c, p) => (
            <Segment key={p} from={[p * W + 0.004, -0.115]} to={[(p + 1) * W - 0.004, -0.115]} color={c} width={7} />
          ))}
          {/* flujo: de ω a X(ω) y de ahí al eje de llegada */}
          {flow &&
            flowIds.map((w, i) => {
              const y = X(w);
              const c = COLORS[Math.min(PIECES - 1, Math.floor(w / W))];
              return (
                <g key={i} opacity={0.32}>
                  <Segment from={[w, -0.115]} to={[w, y]} color={c} width={1} />
                  <Segment from={[w, y]} to={[HX0, y]} color={c} width={1} />
                </g>
              );
            })}
          {/* la gráfica de X */}
          {Array.from({ length: PIECES }, (_, p) => (
            <Curve key={p} points={[[p * W, ys[2 * p]], [(p + 1) * W, ys[2 * p + 1]]] as Vec2[]} color={COLORS[p]} width={3} />
          ))}
          {/* ley: densidad exacta apilada por origen */}
          {law.bars.map((row, b) => {
            let acc = 0;
            return row.map((d, p) => {
              if (d <= 0) return null;
              const x0 = HX0 + Math.min(HW, (acc / DCAP) * HW);
              acc += d;
              const x1 = HX0 + Math.min(HW, (acc / DCAP) * HW);
              if (x1 - x0 < 1e-6) return null;
              const y0 = b / BINS;
              const y1 = (b + 1) / BINS;
              return <Polygon key={`${b}-${p}`} points={[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]} fill={COLORS[p]} fillOpacity={0.85} width={0} />;
            });
          })}
          {law.atoms.map((a, i) => (
            <g key={i}>
              <Segment from={[HX0, a.y]} to={[HX0 + HW, a.y]} color="var(--ink)" width={1.5} dashed />
              <PointMark at={[HX0, a.y]} color="var(--ink)" r={5.5} />
              <PlotText at={[HX0 + HW + 0.005, a.y]} anchor="end" offset={[0, -10]} style={{ fontWeight: 600, fontSize: 11 }}>{`${en ? "atom" : "átomo"} ${fx(a.mass, 2)}`}</PlotText>
            </g>
          ))}
          {/* sonda y* */}
          <Segment from={[0, probe]} to={[HX0 + HW, probe]} color="var(--ink-2)" width={1.25} dashed />
          {pre.map((q, i) => (
            <PointMark key={i} at={[q.w, probe]} color="var(--ink)" r={4.5} />
          ))}
          {/* asas */}
          {Array.from({ length: PIECES }, (_, p) =>
            [0, 1].map((e) => (
              <Draggable
                key={`${p}-${e}`}
                value={[(p + e) * W, ys[2 * p + e]]}
                onChange={(pt) => setY(2 * p + e, pt[1])}
                constrain={(pt) => [(p + e) * W, pt[1]]}
                color={COLORS[p]}
                r={5.5}
                name={en ? `${e === 0 ? 'start' : 'end'} of segment ${p + 1}` : `${e === 0 ? 'inicio' : 'fin'} del tramo ${p + 1}`}
              />
            )),
          )}
        </Plot>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: en ? 'segment 1' : 'tramo 1', color: COLORS[0], kind: 'line' },
            { label: en ? 'segment 2' : 'tramo 2', color: COLORS[1], kind: 'line' },
            { label: en ? 'segment 3' : 'tramo 3', color: COLORS[2], kind: 'line' },
            { label: en ? 'segment 4' : 'tramo 4', color: COLORS[3], kind: 'line' },
            { label: (en ? "preimages of $y^*$" : 'preimágenes de $y^*$'), color: 'var(--ink)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
