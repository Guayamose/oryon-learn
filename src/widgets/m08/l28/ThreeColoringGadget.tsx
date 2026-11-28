import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Legend, Callout, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { G_NAMES, G_POS, G_EDGES, gadgetSearch, gadgetOutColors, px } from './lib';

/*
  Interactivo 2 de m08-l28: el gadget de cláusula de la 3-coloración.
  Pregunta: ¿cómo se fuerza con aristas que «al menos una entrada sea verdadera»?
  El lector fija los colores de las tres entradas (T o F) y el widget busca por fuerza bruta (3^6 casos) una coloración
  del resto del gadget. Solo falla con las tres entradas falsas; entonces muestra el mejor intento, con la arista
  que se viola en rojo. Quitando la obligación de que la salida sea T se ve qué papel hacen las dos aristas finales.
*/

const COLORS = [VIZ(3), VIZ(2), VIZ(7)]; // T aguamarina, F naranja, B violeta
const LETTER = ['T', 'F', 'B'];
type V = '0' | '1'; // 0 = verdadero (T), 1 = falso (F)

export default function ThreeColoringGadget({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [inp, setInp] = useState<[V, V, V]>(['1', '1', '0']);
  const [forceOut, setForceOut] = useState(true);
  const [showBus, setShowBus] = useState(true);
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const arr = inp.map(Number) as [number, number, number];
  const res = useMemo(() => gadgetSearch(arr, forceOut), [inp.join(''), forceOut]);
  const table = useMemo(
    () =>
      Array.from({ length: 8 }, (_, k) => {
        const t: [number, number, number] = [(k >> 2) & 1, (k >> 1) & 1, k & 1];
        return { t, count: gadgetSearch(t, forceOut).count };
      }),
    [forceOut],
  );
  const anyTrue = arr.some((x) => x === 0);
  const outCols = useMemo(() => gadgetOutColors(arr), [inp.join('')]);

  // ---------- geometría ----------
  const H = narrow ? 262 : 312;
  const mx = 26;
  const my = 24;
  const r = narrow ? 15 : 17;
  const P = (i: number): [number, number] => [px(mx + G_POS[i][0] * (W - 2 * mx)), px(my + G_POS[i][1] * (H - 2 * my))];

  const edgePath = (u: number, v: number, kind: string) => {
    const [x1, y1] = P(u);
    const [x2, y2] = P(v);
    if (kind === 'pal' && ((u === 0 && v === 1) || (u === 1 && v === 0))) {
      const cx = Math.min(x1, x2) - 34;
      return `M ${x1} ${y1} Q ${px(cx)} ${px((y1 + y2) / 2)} ${x2} ${y2}`;
    }
    if (kind === 'bus' || kind === 'out') {
      const cx = (x1 + x2) / 2;
      const cy = Math.max(y1, y2) + (v === 2 ? 0 : 0) + 0;
      const bend = kind === 'out' ? (v === 1 ? 64 : -42) : u === 5 ? 36 : u === 11 ? -36 : u === 8 ? -26 : u === 4 ? 14 : u === 3 ? -18 : 0;
      return `M ${x1} ${y1} Q ${px(cx)} ${px((y1 + y2) / 2 + bend + (cy - cy))} ${x2} ${y2}`;
    }
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  };

  const set = (k: number, v: V) => setInp(inp.map((x, i) => (i === k ? v : x)) as [V, V, V]);
  const reset = () => {
    setInp(['1', '1', '0']);
    setForceOut(true);
    setShowBus(true);
  };

  const name = (i: number) => (i < 3 ? LETTER[i] : G_NAMES[i]);
  const inputLetter = (k: number) => (arr[k] === 0 ? 'T' : 'F');
  const listY = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${tr('y', 'and')} ${xs[xs.length - 1]}`);

  let tone: 'info' | 'good' | 'warn' = 'info';
  let text = '';
  if (forceOut) {
    if (res.count > 0) {
      tone = 'good';
      text = locale === 'en' ? `With inputs ${inputLetter(0)}, ${inputLetter(1)}, ${inputLetter(2)}, output $o_2$ can be T: there ${res.count === 1 ? 'is' : 'are'} ${res.count} proper ${res.count === 1 ? 'coloring' : 'colorings'} of the rest of the gadget. At least one input is true.` : `Con entradas ${inputLetter(0)}, ${inputLetter(1)}, ${inputLetter(2)} la salida $o_2$ puede ser T: hay ${res.count} ${res.count === 1 ? 'coloración propia' : 'coloraciones propias'} del resto del gadget. Al menos una entrada es verdadera.`;
    } else {
      tone = 'warn';
      text = locale === 'en' ? `With all three inputs false there is no coloring: the best attempt leaves ${res.viol.length} ${res.viol.length === 1 ? 'edge' : 'edges'} in red. Each OR gate only permits F at its output when both its inputs are F, and $o_2$ is connected to F.` : `Con las tres entradas falsas no existe ninguna coloración: el mejor intento deja ${res.viol.length} ${res.viol.length === 1 ? 'arista' : 'aristas'} en rojo. Cada puerta OR deja a su salida solo el color F cuando sus dos entradas son F, y $o_2$ está unida a F.`;
    }
  } else {
    tone = 'info';
    text = locale === 'en' ? `Without the final edges, output $o_2$ can take ${listY(outCols.map((c) => LETTER[c]))} for these inputs${anyTrue ? '. The gate permits T but does not force it' : ': with all three inputs false it can only be F, and that is precisely what must be forbidden'}. Reconnect $o_2$ to F and B to encode the clause.` : `Sin las aristas finales, la salida $o_2$ puede tomar ${listY(outCols.map((c) => LETTER[c]))} con estas entradas${anyTrue ? '. La puerta permite T, pero no la obliga' : ': con las tres entradas falsas solo puede ser F, y esa es justo la que hay que prohibir'}. Vuelve a conectar $o_2$ a F y a B y la cláusula queda codificada.`;
  }

  const lbl = narrow ? 10.5 : 12;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Cambia los colores de las entradas (verdadero = T, falso = F) y mira si el resto del gadget se puede colorear. Desconecta la salida para ver qué hacen sus dos aristas.", "Change the input colors (true = T, false = F) and see whether the rest of the gadget can be colored. Disconnect the output to see what its two edges do.")}
      controls={
        <>
          {(['a', 'b', 'c'] as const).map((nm, k) => (
            <Segmented<V>
              key={nm}
              label={`${tr('Entrada', 'Input')} ${nm}`}
              value={inp[k]}
              onChange={(v) => set(k, v)}
              options={[
                { value: '0', label: tr("Verdadero", "True") },
                { value: '1', label: tr("Falso", "False") },
              ]}
            />
          ))}
          <Toggle label={tr("Salida unida a F y a B", "Output connected to F and B")} checked={forceOut} onChange={setForceOut} />
          <Toggle label={tr("Mostrar aristas hacia B", "Show edges to B")} checked={showBus} onChange={setShowBus} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Cláusula", "Clause")} value="(a ∨ b ∨ c)" tex={false} />
          <Readout label={tr("Vale", "Value")} value={anyTrue ? tr("verdadera", "true") : tr("falsa", "false")} color={anyTrue ? VIZ(3) : VIZ(8)} emphasis />
          <Readout label={tr("Coloraciones propias", "Proper colorings")} value={`${res.count}`} color={res.count > 0 ? VIZ(3) : VIZ(8)} />
          <Readout label={tr("Aristas violadas en el mejor intento", "Edges violated in the best attempt")} value={`${res.viol.length}`} />
          <Readout label={tr("Vértices y aristas del gadget", "Gadget vertices and edges")} value={tr("6 y 13 (más 3 de unión a B)", "6 and 13 (plus 3 connecting to B)")} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={tr("Gadget de cláusula: paleta T, F, B, tres entradas, dos puertas OR encadenadas y la salida unida a F y B", "Clause gadget: T, F, B palette, three inputs, two cascaded OR gates, and output connected to F and B")} style={{ display: 'block', maxWidth: '100%' }}>
          {G_EDGES.map((e, i) => {
            if (e.kind === 'bus' && !showBus && !res.viol.includes(i)) return null;
            if (e.kind === 'out' && !forceOut) return null;
            const bad = res.viol.includes(i);
            const faint = e.kind === 'bus';
            return <path key={i} d={edgePath(e.u, e.v, e.kind)} fill="none" stroke={bad ? VIZ(8) : e.kind === 'out' ? 'var(--ink-2)' : 'var(--ink-3)'} strokeWidth={bad ? 3.4 : faint ? 1.1 : e.kind === 'out' ? 1.8 : 1.7} strokeDasharray={bad ? '7 4' : e.kind === 'out' ? '2 3' : undefined} opacity={bad ? 1 : faint ? 0.38 : e.kind === 'out' ? 0.85 : 0.9} />;
          })}
          {G_POS.map((_, i) => {
            const [x, y] = P(i);
            const c = res.col[i];
            const isIn = i >= 3 && i <= 5;
            return (
              <g key={i}>
                <circle cx={x} cy={y} r={r} fill={`color-mix(in srgb, ${COLORS[c]} 55%, var(--viz-surface))`} stroke={COLORS[c]} strokeWidth={2.2} />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${lbl}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {name(i)}
                </text>
                {i >= 3 && (
                  <g>
                    <circle cx={px(x + r * 0.78)} cy={px(y - r * 0.78)} r={7.5} fill="var(--viz-surface)" stroke={COLORS[c]} strokeWidth={1.4} />
                    <text x={px(x + r * 0.78)} y={px(y - r * 0.78)} textAnchor="middle" dominantBaseline="central" style={{ font: '700 9px var(--font-sans)', fill: 'var(--ink)', pointerEvents: 'none' }}>
                      {LETTER[c]}
                    </text>
                  </g>
                )}
                {isIn && (
                  <text x={x} y={px(y + r + 13)} textAnchor="middle" style={{ font: `600 ${lbl - 1}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
                    {arr[i - 3] === 0 ? tr("verdadera", "true") : tr("falsa", "false")}
                  </text>
                )}
              </g>
            );
          })}
          <text x={px(mx)} y={14} style={{ font: `700 ${lbl}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
            {tr('paleta', 'palette')}
          </text>
          <text x={px(mx + G_POS[3][0] * (W - 2 * mx) - 4)} y={14} style={{ font: `700 ${lbl}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
            {tr('puerta OR 1', 'OR gate 1')}
          </text>
          <text x={px(mx + G_POS[9][0] * (W - 2 * mx) - 30)} y={px(my + G_POS[9][1] * (H - 2 * my) - r - 12)} style={{ font: `700 ${lbl}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
            {tr('puerta OR 2', 'OR gate 2')}
          </text>
        </svg>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: tr("T (verdadero)", "T (true)"), color: COLORS[0], kind: 'dot' },
            { label: tr("F (falso)", "F (false)"), color: COLORS[1], kind: 'dot' },
            { label: tr("B (base)", "B (base)"), color: COLORS[2], kind: 'dot' },
            { label: tr("o₂ unida a F y a B (fuerza T)", "o₂ connected to F and B (forces T)"), color: 'var(--ink-2)', kind: 'dash' },
            { label: tr("arista violada", "violated edge"), color: VIZ(8), kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0.25rem' }}>
          <RichText text={tr("Coloraciones propias del gadget según las entradas $(a, b, c)$; pulsa una fila para cargarla", "Proper gadget colorings by inputs $(a, b, c)$; select a row to load it")} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(5.6rem, 1fr))', gap: '0.35rem', minWidth: 0 }}>
          {table.map(({ t, count }) => {
            const cur = t.join('') === arr.join('');
            const ok = count > 0;
            return (
              <button
                key={t.join('')}
                type="button"
                onClick={() => setInp(t.map(String) as [V, V, V])}
                aria-label={`${tr('Entradas', 'Inputs')} ${t.map((x) => (x === 0 ? 'T' : 'F')).join(' ')}: ${count} ${tr('coloraciones', 'colorings')}`}
                style={{
                  minWidth: 0,
                  padding: '0.3rem 0.35rem',
                  borderRadius: 8,
                  border: `1.5px solid ${cur ? 'var(--accent)' : 'var(--line-strong)'}`,
                  background: cur ? 'var(--accent-soft)' : 'var(--surface)',
                  color: 'var(--ink)',
                  font: '600 0.78rem var(--font-sans)',
                  cursor: 'pointer',
                  textAlign: 'center',
                }}
              >
                <div style={{ letterSpacing: '0.08em' }}>{t.map((x) => (x === 0 ? 'T' : 'F')).join(' ')}</div>
                <div style={{ color: ok ? 'var(--success-ink)' : 'var(--danger-ink)', fontWeight: 700 }}>{ok ? `${count} ✓` : '0 ✗'}</div>
              </button>
            );
          })}
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Callout tone={tone}>
          <RichText text={text} />
        </Callout>
      </div>
    </Widget>
  );
}
