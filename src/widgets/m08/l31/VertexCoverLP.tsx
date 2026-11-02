import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { bipartiteVC, completeVC, cycleVC, mixVC, px, randomVC, solveVC, toggleVCEdge, weightedVC, type VCGraph } from './lib';

/*
  Interactivo 1 de m08-l31: la relajación lineal del recubrimiento por vértices.
  Cuatro fotogramas: grafo, óptimo de la relajación (intensidad de color = valor x_v en {0, 1/2, 1}), redondeo (los vértices
  con x_v >= 1/2 pasan a 1) y óptimo entero. Debajo, las cuatro cantidades de la cadena LP* <= OPT <= redondeo <= 2 LP*.
*/

type Preset = 'mezcla' | 'triangulo' | 'pentagono' | 'bipartito' | 'completo' | 'ponderado' | 'azar';
type Thr = 'half' | 'one';

const LABELS = ['grafo', 'óptimo fraccionario', 'redondeo', 'óptimo entero'];
const NAMES = 'abcdefghij';

function build(p: Preset, kn: number, seed: number): VCGraph {
  switch (p) {
    case 'triangulo':
      return completeVC(3);
    case 'pentagono':
      return cycleVC(5);
    case 'bipartito':
      return bipartiteVC();
    case 'completo':
      return completeVC(kn);
    case 'ponderado':
      return weightedVC();
    case 'azar':
      return randomVC(seed);
    default:
      return mixVC();
  }
}

const fmtV = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
const halfSym = (x2: number) => (x2 === 0 ? '0' : x2 === 1 ? '½' : '1');

export default function VertexCoverLP() {
  const [preset, setPreset] = useState<Preset>('mezcla');
  const [kn, setKn] = useState(7);
  const [seed, setSeed] = useState(4);
  const [g, setG] = useState<VCGraph>(() => mixVC());
  const [thr, setThr] = useState<Thr>('half');
  const [edit, setEdit] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();
  // empieza en el último paso (la cadena LP* <= OPT <= redondeo <= 2 LP* completa); «reproducir» anima desde el grafo
  const stepper = useStepper(4, { interval: 1700, startAtEnd: true });
  const s = stepper.step;
  const toEnd = () => {
    stepper.setPlaying(false);
    stepper.setStep(3);
  };

  const sol = useMemo(() => solveVC(g), [g]);
  const inS = useMemo(() => (thr === 'half' ? sol.round : sol.x2.map((t) => t === 2)), [sol, thr]);
  const costS = inS.reduce((a, t, i) => a + (t ? g.w[i] : 0), 0);
  const uncovered = useMemo(() => g.edges.filter(([u, v]) => !inS[u] && !inS[v]), [g, inS]);
  const weighted = g.w.some((w) => w !== 1);

  const load = (p: Preset, k = kn, sd = seed) => {
    setPreset(p);
    setG(build(p, k, sd));
    setSel(null);
    toEnd();
  };
  const reset = () => {
    setThr('half');
    setEdit(false);
    setKn(7);
    setSeed(4);
    load('mezcla', 7, 4);
  };

  // ---------- geometría ----------
  const H = narrow ? 300 : 296;
  const mx = narrow ? 26 : 40;
  const my = 30;
  const rad = narrow ? 13 : 17;
  const P = g.pos.map(([x, y]): [number, number] => [px(mx + x * (W - 2 * mx)), px(my + y * (H - 2 * my))]);
  const showSums = s === 1 && g.edges.length <= 14;

  const edges: ReactElement[] = [];
  const labels: ReactElement[] = [];
  g.edges.forEach(([u, v], k) => {
    const a = P[u];
    const b = P[v];
    const bad = s >= 2 && !inS[u] && !inS[v];
    const tight = s === 1 && sol.x2[u] + sol.x2[v] === 2;
    edges.push(
      <line
        key={`e${k}`}
        x1={a[0]}
        y1={a[1]}
        x2={b[0]}
        y2={b[1]}
        stroke={bad ? VIZ(8) : tight ? 'var(--ink-2)' : 'var(--ink-3)'}
        strokeWidth={bad ? 3.2 : tight ? 2 : 1.4}
        strokeOpacity={bad ? 1 : tight ? 0.85 : 0.5}
        strokeDasharray={bad ? '6 4' : undefined}
        strokeLinecap="round"
      />,
    );
    if (showSums) {
      const sum2 = sol.x2[u] + sol.x2[v];
      labels.push(
        <g key={`l${k}`} transform={`translate(${px((a[0] + b[0]) / 2)}, ${px((a[1] + b[1]) / 2)})`}>
          <rect x={-11} y={-8} width={22} height={16} rx={8} fill="var(--viz-surface)" stroke="var(--line)" strokeWidth={0.8} />
          <text textAnchor="middle" dominantBaseline="central" style={{ font: '600 10px var(--font-sans)', fill: sum2 === 2 ? 'var(--ink)' : 'var(--ink-3)' }}>
            {sum2 === 2 ? '1' : sum2 === 3 ? '1½' : '2'}
          </text>
        </g>,
      );
    }
  });

  const verts = g.pos.map((_, i) => {
    const x2 = sol.x2[i];
    const showX = s >= 1;
    const rounded = s >= 2;
    const level = rounded ? (inS[i] ? 2 : 0) : showX ? x2 : -1;
    const pct = level === 2 ? 84 : level === 1 ? 36 : 0;
    const fill = level < 0 ? 'var(--viz-surface)' : pct === 0 ? 'var(--viz-surface)' : `color-mix(in srgb, ${VIZ(1)} ${pct}%, var(--viz-surface))`;
    // el número es siempre x_v (desde el paso 1); el relleno y el anillo naranja dicen si el redondeo lo incluyó
    const txt = level < 0 ? NAMES[i] : halfSym(x2);
    const white = level === 2;
    const selected = edit && sel === i;
    return (
      <g
        key={`v${i}`}
        transform={`translate(${P[i][0]}, ${P[i][1]})`}
        style={{ cursor: edit ? 'pointer' : 'default' }}
        onClick={() => {
          if (!edit) return;
          if (sel === null) setSel(i);
          else if (sel === i) setSel(null);
          else {
            setG(toggleVCEdge(g, sel, i));
            setSel(null);
            toEnd();
          }
        }}
        role={edit ? 'button' : undefined}
        tabIndex={edit ? 0 : undefined}
        aria-label={edit ? `Vértice ${NAMES[i]}: elegir para añadir o quitar una arista` : undefined}
        onKeyDown={(e) => {
          if (edit && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            (e.currentTarget as SVGGElement).dispatchEvent(new MouseEvent('click', { bubbles: true }));
          }
        }}
      >
        {s >= 3 && sol.optSet[i] && <circle r={rad + 9} fill="none" stroke={VIZ(3)} strokeWidth={2.4} strokeDasharray="5 3" />}
        {s >= 2 && inS[i] && <circle r={rad + 4.5} fill="none" stroke={VIZ(2)} strokeWidth={3} />}
        {selected && <circle r={rad + 7} fill="none" stroke={VIZ(5)} strokeWidth={2.4} strokeDasharray="4 3" />}
        <circle r={rad} fill={fill} stroke={VIZ(1)} strokeWidth={2} style={{ transition: 'fill 520ms ease' }} />
        <text textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${level < 0 ? 13 : 15}px var(--font-sans)`, fill: white ? 'var(--viz-surface)' : 'var(--ink)', pointerEvents: 'none', transition: 'fill 520ms ease' }}>
          {txt}
        </text>
        {level >= 0 && (
          <text y={-rad - (s >= 3 ? 14 : s >= 2 ? 10 : 6)} textAnchor="middle" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-3)', pointerEvents: 'none' }}>
            {NAMES[i]}
          </text>
        )}
        {weighted && (
          <text y={rad + 13} textAnchor="middle" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-2)', pointerEvents: 'none' }}>
            w = {g.w[i]}
          </text>
        )}
      </g>
    );
  });

  // ---------- barras de la cadena de desigualdades ----------
  const bars: Array<{ label: string; v: number; color: string; show: boolean; dashed?: boolean }> = [
    { label: 'LP*', v: sol.lp, color: VIZ(1), show: s >= 1 },
    { label: 'OPT', v: sol.opt, color: VIZ(3), show: s >= 3 },
    { label: 'redondeo', v: costS, color: VIZ(2), show: s >= 2 },
    { label: '2 · LP*', v: 2 * sol.lp, color: 'var(--ink-3)', show: s >= 2, dashed: true },
  ];
  const vmax = Math.max(...bars.map((b) => b.v), 1);
  const bx0 = narrow ? 70 : 82;
  const bw = W - bx0 - (narrow ? 44 : 54);
  const rowH = 21;
  const BH = bars.length * rowH + 8;

  const explain = (() => {
    if (edit) return 'Modo edición: pulsa un vértice y después otro para añadir o quitar esa arista. Las cantidades se recalculan al instante.';
    if (s === 0) return `Un grafo de ${g.n} vértices y ${g.edges.length} aristas${weighted ? ', con pesos' : ''}. Se quiere el recubrimiento por vértices de ${weighted ? 'peso' : 'tamaño'} mínimo: una variable $x_v \\in \\{0, 1\\}$ por vértice y la restricción $x_u + x_v \\ge 1$ en cada arista. Pulsa «paso siguiente» para relajar $x_v \\in \\{0, 1\\}$ a $0 \\le x_v \\le 1$.`;
    if (s === 1)
      return `Óptimo de la relajación: $\\mathrm{LP}^* = ${fmtV(sol.lp)}$. Todo vértice del poliedro vale $0$, $\\tfrac12$ o $1$ (la intensidad del color es $x_v$). ${sol.integral ? 'Aquí la solución es entera: la relajación no pierde nada.' : `Hay ${sol.halves} vértices a $\\tfrac12$.`} Las aristas en trazo grueso son las ajustadas ($x_u + x_v = 1$).`;
    if (s === 2) {
      if (thr === 'one')
        return `Umbral equivocado: solo pasan a 1 los vértices con $x_v = 1$. ${uncovered.length ? `Quedan **${uncovered.length} aristas sin cubrir** (en rojo): dos vértices a $\\tfrac12$ no suman 1 una vez redondeados a 0.` : 'En este grafo no falla ninguna arista, pero en cuanto haya dos vértices a $\\tfrac12$ unidos, sí.'}`;
      return `Redondeo: $S = \\{v : x_v \\ge \\tfrac12\\}$. Cada arista tenía $x_u + x_v \\ge 1$, así que uno de sus extremos vale al menos $\\tfrac12$ y entra: $S$ es un recubrimiento. Su coste es ${fmtV(costS)}, y como $1 \\le 2 x_v$ en $S$, nunca supera $2\\,\\mathrm{LP}^* = ${fmtV(2 * sol.lp)}$.`;
    }
    if (thr === 'one' && uncovered.length > 0)
      return `El óptimo entero (trazo discontinuo aguamarina) cuesta $\\mathrm{OPT} = ${fmtV(sol.opt)}$. El «redondeo» con umbral 1 cuesta ${fmtV(costS)}, que parece mejor que el óptimo, pero no es un recubrimiento: deja ${uncovered.length} aristas sin cubrir. Una cota de coste solo vale para soluciones factibles.`;
    return `El óptimo entero (trazo discontinuo aguamarina) cuesta $\\mathrm{OPT} = ${fmtV(sol.opt)}$. La cadena $\\mathrm{LP}^* \\le \\mathrm{OPT} \\le \\text{redondeo} \\le 2\\,\\mathrm{LP}^*$ se cumple: ${fmtV(sol.lp)} $\\le$ ${fmtV(sol.opt)} $\\le$ ${fmtV(costS)} $\\le$ ${fmtV(2 * sol.lp)}. La brecha $\\mathrm{OPT}/\\mathrm{LP}^*$ es ${(sol.opt / sol.lp).toFixed(3)}: ningún análisis basado solo en $\\mathrm{LP}^*$ puede garantizar menos que eso.`;
  })();

  return (
    <Widget
      onReset={reset}
      hint="Avanza por los cuatro pasos. Cambia de grafo, pulsa «Umbral = 1» para ver cómo falla un redondeo sin comprobar, o edita las aristas."
      controls={
        <>
          <Segmented<Preset>
            label="Grafo"
            value={preset}
            onChange={(p) => {
              setEdit(false);
              load(p, kn, p === 'azar' ? seed + 1 : seed);
              if (p === 'azar') setSeed(seed + 1);
            }}
            options={[
              { value: 'mezcla', label: 'Mezcla' },
              { value: 'triangulo', label: 'Triángulo' },
              { value: 'pentagono', label: 'Pentágono' },
              { value: 'bipartito', label: 'Bipartito' },
              { value: 'completo', label: 'Completo' },
              { value: 'ponderado', label: 'Ponderado' },
              { value: 'azar', label: 'Al azar' },
            ]}
          />
          {preset === 'completo' && <Slider label="Vértices $n$ de $K_n$" value={kn} min={3} max={10} step={1} onChange={(k) => { setKn(k); load('completo', k); }} format={(v) => String(v)} />}
          <Segmented<Thr>
            label="Redondeo"
            value={thr}
            onChange={setThr}
            options={[
              { value: 'half', label: 'Umbral ½' },
              { value: 'one', label: 'Umbral = 1' },
            ]}
          />
          <Toggle label="Editar aristas" checked={edit} onChange={(v) => { setEdit(v); setSel(null); }} color={VIZ(5)} />
        </>
      }
      readouts={
        <>
          <Readout label="Óptimo fraccionario $\mathrm{LP}^*$" value={fmtV(sol.lp)} tex color={VIZ(1)} emphasis />
          <Readout label="Redondeo" value={`${fmtV(costS)}${uncovered.length && s >= 2 ? ' (no factible)' : ''}`} color={uncovered.length && s >= 2 ? VIZ(8) : VIZ(2)} />
          <Readout label="Óptimo entero" value={fmtV(sol.opt)} color={VIZ(3)} />
          <Readout label="Redondeo / $\mathrm{LP}^*$" value={(costS / sol.lp).toFixed(2)} tex />
          <Readout label="Brecha $\mathrm{OPT} / \mathrm{LP}^*$" value={(sol.opt / sol.lp).toFixed(3)} tex />
          <Readout label="Aristas sin cubrir" value={s >= 2 ? String(uncovered.length) : '·'} color={uncovered.length && s >= 2 ? VIZ(8) : undefined} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label="Grafo con la solución fraccionaria de la relajación lineal y su redondeo" style={{ display: 'block', maxWidth: '100%' }}>
          {edges}
          {labels}
          {verts}
        </svg>
        <Legend
          items={[
            { label: s >= 2 ? 'número = $x_v$; relleno = vértice incluido' : 'intensidad de azul = $x_v$ (0, ½, 1)', color: VIZ(1), kind: 'dot' },
            { label: 'en el redondeo', color: VIZ(2), kind: 'line' },
            { label: 'en el óptimo entero', color: VIZ(3), kind: 'dash' },
            { label: 'arista sin cubrir', color: VIZ(8), kind: 'dash' },
          ]}
        />
        <svg width={W} height={BH} role="img" aria-label="Comparación de LP*, óptimo entero, redondeo y dos veces LP*" style={{ display: 'block', maxWidth: '100%', marginTop: 8 }}>
          {bars.map((b, i) => {
            const y = 4 + i * rowH;
            const len = px((b.v / vmax) * bw);
            return (
              <g key={b.label} opacity={b.show ? 1 : 0.18} style={{ transition: 'opacity 300ms' }}>
                <text x={bx0 - 8} y={y + 9.5} textAnchor="end" dominantBaseline="central" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
                  {b.label}
                </text>
                <rect x={bx0} y={y + 1} width={Math.max(len, 1)} height={15} rx={3} fill={b.dashed ? 'none' : `color-mix(in srgb, ${b.color} 78%, var(--viz-surface))`} stroke={b.color} strokeWidth={b.dashed ? 1.5 : 0} strokeDasharray={b.dashed ? '5 3' : undefined} />
                <text x={bx0 + len + 6} y={y + 9.5} dominantBaseline="central" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink)' }}>
                  {b.show ? fmtV(b.v) : ''}
                </text>
              </g>
            );
          })}
        </svg>
        {!edit && (
          <div style={{ marginTop: '0.45rem' }}>
            <Player stepper={stepper} label={(k) => LABELS[k]} />
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '6.4em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
      </div>
    </Widget>
  );
}
