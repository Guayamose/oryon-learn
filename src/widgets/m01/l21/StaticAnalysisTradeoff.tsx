import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, Callout, RichText, Legend, useWidth } from '@/widgets/kit';
import {
  TOY,
  adversary,
  hitsByInput,
  truthFromHits,
  execute,
  soundAnalyzer,
  boundedAnalyzer,
  grepAnalyzer,
  showProg,
  grp,
  r2,
  INPUTS,
  INPUT_ORDER,
  type ToyProg,
  type SoundLevel,
  type Verdict,
} from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 4 de m01-l21: sólido, completo o acotado.
  Pregunta: ¿puede un analizador de contaminación (taint) no dar ni falsas alarmas ni falsos negativos?
  Quince programas de juguete con su verdad calculada (se ejecutan las 64 entradas posibles) y tres familias de
  analizadores implementados de verdad: interpretación abstracta sólida (tres precisiones), ejecución acotada
  (K entradas, B pasos) y un patrón sintáctico. Para cada configuración se construye además el programa adversario
  que la hace fallar: es el contenido del teorema de Rice (para todo analizador existe un programa).
*/

type Kind = 'sound' | 'bounded' | 'grep';
interface Cfg {
  kind: Kind;
  level: SoundLevel;
  K: number;
  B: number;
}
interface RowR {
  p: ToyProg;
  truth: boolean;
  v: Verdict;
}

const OUT = {
  TP: { label: 'acierto', color: 'var(--viz-3)' },
  TN: { label: 'acierto', color: 'var(--ink-3)' },
  FP: { label: 'falsa alarma', color: 'var(--viz-4)' },
  FN: { label: 'falso negativo', color: 'var(--viz-8)' },
};
const outcome = (truth: boolean, flag: boolean) => (truth ? (flag ? 'TP' : 'FN') : flag ? 'FP' : 'TN');

export default function StaticAnalysisTradeoff({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [kind, setKind] = useState<Kind>('sound');
  const [level, setLevel] = useState<SoundLevel>('fs');
  const [K, setK] = useState(8);
  const [logB, setLogB] = useState(3);
  const [withAdv, setWithAdv] = useState(true);
  const [sel, setSel] = useState('muerto');
  const [wref, width] = useWidth<HTMLDivElement>(620);
  const narrow = width < 520;
  const B = Math.round(Math.pow(10, logB));

  // verdad y pasos hasta el sumidero de cada programa con cada entrada (se calcula una vez)
  const base = useMemo(() => TOY.map((p) => ({ p, hits: hitsByInput(p) })), []);
  const advSound = useMemo(() => {
    const p = adversary('sound', 0);
    return { p, hits: hitsByInput(p) };
  }, []);
  const advGrep = useMemo(() => {
    const p = adversary('grep', 0);
    return { p, hits: hitsByInput(p) };
  }, []);

  const evaluate = (cfg: Cfg, adv: boolean): RowR[] => {
    const verdict = (p: ToyProg, hits: number[]): Verdict =>
      cfg.kind === 'sound' ? soundAnalyzer(p.body, cfg.level) : cfg.kind === 'grep' ? grepAnalyzer(p.body) : boundedAnalyzer(hits, cfg.K, cfg.B);
    const rows: RowR[] = base.map(({ p, hits }) => ({ p, truth: truthFromHits(hits), v: verdict(p, hits) }));
    if (adv) {
      if (cfg.kind === 'bounded') {
        const p = adversary('bounded', cfg.B);
        // verdad: ejecutado hasta el final (tarda unos 2B pasos); veredicto: las K entradas con presupuesto B
        const truth = Number.isFinite(execute(p.body, 0, 2 * cfg.B + 50).hit);
        const hits = Array.from({ length: INPUTS }, () => Infinity);
        for (let i = 0; i < cfg.K; i++) hits[INPUT_ORDER[i]] = execute(p.body, INPUT_ORDER[i], cfg.B).hit;
        rows.push({ p, truth, v: boundedAnalyzer(hits, cfg.K, cfg.B) });
      } else {
        const a = cfg.kind === 'sound' ? advSound : advGrep;
        rows.push({ p: a.p, truth: truthFromHits(a.hits), v: verdict(a.p, a.hits) });
      }
    }
    return rows;
  };
  const rates = (rows: RowR[]) => {
    let fp = 0;
    let fn = 0;
    let ns = 0;
    let nv = 0;
    for (const r of rows) {
      if (r.truth) {
        nv++;
        if (!r.v.flag) fn++;
      } else {
        ns++;
        if (r.v.flag) fp++;
      }
    }
    return { fp, fn, ns, nv };
  };

  const cfg: Cfg = { kind, level, K, B };
  const rows = evaluate(cfg, withAdv);
  const st = rates(rows);

  // configuraciones de referencia para el mapa
  const refs = useMemo(() => {
    const list: { name: string; cfg: Cfg }[] = [
      { name: 'sin orden', cfg: { kind: 'sound', level: 'fi', K: 0, B: 0 } },
      { name: 'con orden', cfg: { kind: 'sound', level: 'fs', K: 0, B: 0 } },
      { name: 'constantes', cfg: { kind: 'sound', level: 'cp', K: 0, B: 0 } },
      { name: 'patrón', cfg: { kind: 'grep', level: 'fs', K: 0, B: 0 } },
      { name: 'K=2, B=100', cfg: { kind: 'bounded', level: 'fs', K: 2, B: 100 } },
      { name: 'K=8, B=1000', cfg: { kind: 'bounded', level: 'fs', K: 8, B: 1000 } },
      { name: 'K=64, B=10⁴', cfg: { kind: 'bounded', level: 'fs', K: 64, B: 10000 } },
    ];
    return list.map((r) => ({ ...r, ...rates(evaluate(r.cfg, withAdv)) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [withAdv, base]);

  const selRow = rows.find((r) => r.p.id === sel) ?? rows[0];
  const lines = showProg(selRow.p.body);
  const titlesEn: Record<string, string> = { directo: 'Direct', saneado: 'Sanitized', resaneado: 'Sanitized in place', indirecto: 'Indirect', concat: 'Concatenated', sobrescrito: 'Overwritten', muerto: 'Dead branch', imposible: 'Impossible condition', rango: 'Range check', rama: 'Partially sanitized', raro: 'Rare trigger', anidado: 'Nested trigger', lento: 'Long loop', 'bucle-saneo': 'Sanitizing loop', infinito: 'Never terminates', adv: 'Adversary' };
  const whyEn: Record<string, string> = {
    directo: 'User data reaches the sink unchanged.', saneado: 'Only the sanitized version reaches the sink.',
    resaneado: 'x is sanitized before reaching the sink.', indirecto: 'Data passes through two variables but reaches the sink.',
    concat: 'The query is built by concatenating the data.', sobrescrito: 'x is overwritten with a constant before the sink.',
    muerto: 'debug is 0, so the sink branch never executes.', imposible: 'A square is never 2 modulo 4, so the branch is unreachable.',
    rango: 'input() is always less than 64, so it is always sanitized.', rama: 'With x ≥ 60 (4 of 64 inputs), data arrives unsanitized.',
    raro: 'Only input 37 reaches the sink.', anidado: 'Inputs 56 and 63 reach it: 2 of 64.', lento: 'The sink is reached, but only after about 4,000 steps.',
    'bucle-saneo': 'The loop runs 3 times and sanitizes s before the sink.', infinito: 'k ≥ 1 always (an invariant), so the loop never ends and the sink is unreachable.',
    adv: kind === 'bounded' ? `It terminates and reaches the sink, but after more than ${grp(B)} steps: just after the budget runs out.` : kind === 'grep' ? 'An intermediate variable is enough for the pattern to miss it.' : 'k is a power of 3, never 0: the loop never ends and the sink is unreachable. Seeing this requires proving nontermination.',
  };
  const reasonEn = (reason: string) => reason
    .replace(/^El patrón ve sink\((.*?)\) y (.*?) = input\(\) en el texto, sin mirar el orden ni las condiciones\.$/, 'The pattern sees sink($1) and $2 = input() in the text, without checking order or conditions.')
    .replace('Ningún sink recibe una variable asignada directamente desde input().', 'No sink receives a variable assigned directly from input().')
    .replace(/^Alguna asignación contamina (.*?) y el análisis no mira el orden: lo considera contaminado en todo el programa\.$/, 'An assignment taints $1, and the analysis ignores order: it considers it tainted throughout the program.')
    .replace('Ninguna asignación puede contaminar lo que llega a sink.', 'No assignment can taint what reaches sink.')
    .replace(/^Hay un camino abstracto en el que (.*?) llega contaminado a sink: las constantes no bastan para descartarlo\.$/, 'There is an abstract path where $1 reaches sink tainted: constants are insufficient to rule it out.')
    .replace(/^Siguiendo el orden de las sentencias, pero suponiendo que toda rama y toda salida de bucle es posible, (.*?) puede llegar contaminado a sink\.$/, 'Following statement order, but assuming every branch and loop exit is possible, $1 may reach sink tainted.')
    .replace('En todos los caminos que las constantes dejan abiertos, lo que llega a sink está limpio o no se llega.', 'On all paths left open by constants, what reaches sink is clean or sink is not reached.')
    .replace('Por cualquier camino, lo que llega a sink está limpio.', 'On every path, what reaches sink is clean.')
    .replace(/^Con la entrada (.*?) el dato llega a sink en el paso (.*?): es un testigo concreto, no puede ser una falsa alarma\.$/, 'With input $1, data reaches sink at step $2: this concrete witness cannot be a false alarm.')
    .replace(/^Ninguna de las (.*?) entradas probadas llega a sink en (.*?) pasos\. Eso no demuestra que no haya otra entrada que llegue, ni que no llegue más tarde\.$/, 'None of the $1 tested inputs reaches sink within $2 steps. This does not prove that another input cannot reach it, or that one cannot reach it later.');

  // mapa FP frente a FN
  const MW = narrow ? 340 : 300;
  const MH = narrow ? 210 : 230;
  const m = { l: 38, r: 12, t: 12, b: 34 };
  const X = (f: number) => r2(m.l + f * (MW - m.l - m.r));
  const Y = (f: number) => r2(MH - m.b - f * (MH - m.t - m.b));
  const cur = { x: st.ns ? st.fp / st.ns : 0, y: st.nv ? st.fn / st.nv : 0 };

  const colorOf = (k: Kind) => (k === 'sound' ? 'var(--viz-1)' : k === 'bounded' ? 'var(--viz-2)' : 'var(--viz-7)');

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setKind('sound');
        setLevel('fs');
        setK(8);
        setLogB(3);
        setWithAdv(true);
        setSel('muerto');
      }}
      hint={english ? 'Configure the analyzer and see where it lands on the map. Click a program to see its code, ground truth, and why the analyzer gives its verdict.' : 'Configura el analizador y mira dónde cae en el mapa. Pulsa un programa para ver su código, su verdad y por qué el analizador dice lo que dice.'}
      controls={
        <>
          <Segmented label={english ? 'Analyzer' : 'Analizador'} value={kind} options={[{ value: 'sound', label: english ? 'Sound' : 'Sólido' }, { value: 'bounded', label: english ? 'Bounded' : 'Acotado' }, { value: 'grep', label: english ? 'Pattern' : 'Patrón' }]} onChange={setKind} />
          {kind === 'sound' && (
            <Segmented label={english ? 'Sound analysis precision' : 'Precisión del análisis sólido'} value={level} options={[{ value: 'fi', label: english ? 'Order ignored' : 'Sin orden' }, { value: 'fs', label: english ? 'Order tracked' : 'Con orden' }, { value: 'cp', label: english ? 'Constants' : 'Constantes' }]} onChange={setLevel} />
          )}
          {kind === 'bounded' && (
            <>
              <Slider label={english ? 'Tested inputs $K$ (of 64)' : 'Entradas probadas $K$ (de 64)'} value={K} min={1} max={64} step={1} onChange={setK} format={(v) => String(v)} />
              <Slider label={english ? 'Budget $B$ (steps per input)' : 'Presupuesto $B$ (pasos por entrada)'} value={logB} min={1} max={4} step={0.25} onChange={setLogB} format={(v) => grp(Math.round(Math.pow(10, v)))} />
            </>
          )}
          <Toggle label={english ? 'Include the adversarial program' : 'Incluir el programa adversario'} checked={withAdv} onChange={setWithAdv} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'False alarms (safe programs flagged)' : 'Falsas alarmas (programas seguros marcados)'} value={`${st.fp} ${english ? 'of' : 'de'} ${st.ns}`} color="var(--viz-4)" emphasis={st.fp > 0} />
          <Readout label={english ? 'False negatives (vulnerable programs missed)' : 'Falsos negativos (vulnerables no marcados)'} value={`${st.fn} ${english ? 'of' : 'de'} ${st.nv}`} color="var(--viz-8)" emphasis={st.fn > 0} />
          <Callout tone={st.fp + st.fn === 0 ? 'good' : 'info'}>
            <RichText
              text={
                st.fp + st.fn === 0
                  ? (english ? 'Zero and zero on this finite set. Enable the adversary: for this specific configuration there is a program that breaks it.' : 'Cero y cero en este conjunto finito. Activa el adversario: para esta configuración concreta hay un programa que la rompe.')
                  : kind === 'sound'
                    ? (english ? 'Sound: it never misses a real vulnerability (0 false negatives), at the cost of false alarms. More precision removes some, never all.' : 'Sólido: nunca deja escapar una vulnerabilidad real (0 falsos negativos), a cambio de falsas alarmas. Más precisión quita algunas, nunca todas.')
                    : kind === 'bounded'
                      ? (english ? 'Bounded: each alarm comes with an input that proves it (0 false alarms), but it misses what it does not test or what takes more than $B$ steps. Increasing $K$ and $B$ only pushes the adversary farther away.' : 'Acotado: cada alarma viene con una entrada que la demuestra (0 falsas alarmas), pero lo que no prueba o tarda más que $B$ se le escapa. Subir $K$ y $B$ solo mueve al adversario más lejos.')
                      : (english ? 'Pattern: cheap and fast, but fails in both directions. Neither sound nor complete.' : 'Patrón: barato y rápido, pero falla en las dos direcciones. Ni sólido ni completo.')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, 1fr) ${MW}px`, gap: '0.8rem', alignItems: 'start' }}>
          {/* lista de programas */}
          <div style={{ minWidth: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 74px 112px', gap: 6, font: '600 0.7rem var(--font-sans)', color: 'var(--ink-3)', padding: '0 0.4rem' }}>
              <span>{english ? 'program' : 'programa'}</span>
              <span>{english ? 'truth' : 'verdad'}</span>
              <span>{english ? 'analyzer' : 'analizador'}</span>
            </div>
            {rows.map((r) => {
              const o = outcome(r.truth, r.v.flag);
              const isSel = r.p.id === selRow.p.id;
              return (
                <button
                  key={r.p.id}
                  type="button"
                  onClick={() => setSel(r.p.id)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) 74px 112px',
                    gap: 6,
                    alignItems: 'center',
                    textAlign: 'left',
                    padding: '0.22rem 0.4rem',
                    borderRadius: 6,
                    cursor: 'pointer',
                    borderStyle: 'solid',
                    borderWidth: isSel ? 2 : 1,
                    borderColor: isSel ? 'var(--ink)' : 'var(--line)',
                    background: r.p.id === 'adv' ? 'color-mix(in srgb, var(--viz-8) 8%, var(--surface))' : 'var(--surface)',
                    font: '0.8rem var(--font-sans)',
                    color: 'var(--ink)',
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: r.p.id === 'adv' ? 700 : 500 }}>{english ? titlesEn[r.p.id] : r.p.title}</span>
                  <span style={{ color: r.truth ? 'var(--viz-8)' : 'var(--ink-2)', fontWeight: 600, whiteSpace: 'nowrap' }}>{r.truth ? 'vulnerable' : (english ? 'safe' : 'segura')}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: OUT[o].color, fontWeight: 700, whiteSpace: 'nowrap' }}>
                    <span style={{ width: 9, height: 9, borderRadius: 9, flex: 'none', background: r.v.flag ? OUT[o].color : 'transparent', border: `2px solid ${OUT[o].color}` }} />
                    {o === 'TP' || o === 'TN' ? (r.v.flag ? (english ? 'alarm ✓' : 'alarma ✓') : (english ? 'none ✓' : 'nada ✓')) : (english ? (o === 'FP' ? 'false alarm' : 'false negative') : OUT[o].label)}
                  </span>
                </button>
              );
            })}
          </div>
          {/* mapa y código */}
          <div style={{ minWidth: 0, display: 'grid', gap: '0.6rem' }}>
            <svg viewBox={`0 0 ${MW} ${MH}`} width="100%" style={{ display: 'block', maxWidth: MW, background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8 }} role="img" aria-label={english ? 'Map of false-alarm rates versus false-negative rates' : 'Mapa de tasas de falsas alarmas frente a falsos negativos'}>
              {[0, 0.5, 1].map((f) => (
                <g key={f}>
                  <line x1={X(f)} y1={Y(0)} x2={X(f)} y2={Y(1)} stroke="var(--viz-grid)" />
                  <line x1={X(0)} y1={Y(f)} x2={X(1)} y2={Y(f)} stroke="var(--viz-grid)" />
                  <text x={X(f)} y={r2(Y(0) + 17)} textAnchor="middle" style={{ font: '10px var(--font-sans)', fill: 'var(--viz-text)' }}>
                    {f}
                  </text>
                  <text x={r2(X(0) - 10)} y={r2(Y(f) + 3.5)} textAnchor="end" style={{ font: '10px var(--font-sans)', fill: 'var(--viz-text)' }}>
                    {f}
                  </text>
                </g>
              ))}
              <text x={r2((X(0) + X(1)) / 2)} y={MH - 4} textAnchor="middle" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
                {english ? 'false-alarm rate' : 'tasa de falsas alarmas'}
              </text>
              <text transform={`translate(11 ${r2((Y(0) + Y(1)) / 2)}) rotate(-90)`} textAnchor="middle" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
                {english ? 'false-negative rate' : 'tasa de falsos negativos'}
              </text>
              <circle cx={X(0)} cy={Y(0)} r={7} fill="none" stroke="var(--ink-3)" strokeWidth={1.4} strokeDasharray="2 2" />
              <text x={r2(X(0) + 10)} y={r2(Y(0) - 8)} style={{ font: 'italic 9.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {withAdv ? (english ? 'none reaches (0, 0)' : 'nadie llega a (0, 0)') : '(0, 0)'}
              </text>
              {refs.map((r) => (
                <circle key={r.name} cx={X(r.ns ? r.fp / r.ns : 0)} cy={Y(r.nv ? r.fn / r.nv : 0)} r={4} fill={colorOf(r.cfg.kind)} opacity={0.4}>
                  <title>{english ? ({ 'sin orden': 'order ignored', 'con orden': 'order tracked', constantes: 'constants', patrón: 'pattern' } as Record<string, string>)[r.name] ?? r.name : r.name}</title>
                </circle>
              ))}
              <circle cx={X(cur.x)} cy={Y(cur.y)} r={7} fill={colorOf(kind)} stroke="var(--bg)" strokeWidth={2} />
            </svg>
            <Legend
              items={[
                { label: english ? 'sound' : 'sólido', color: 'var(--viz-1)', kind: 'dot' },
                { label: english ? 'bounded' : 'acotado', color: 'var(--viz-2)', kind: 'dot' },
                { label: english ? 'pattern' : 'patrón', color: 'var(--viz-7)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ marginTop: '0.7rem', display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.9fr) minmax(0, 1.1fr)', gap: '0.7rem', alignItems: 'start' }}>
          <pre style={{ margin: 0, padding: '0.55rem 0.7rem', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8, fontFamily: 'var(--font-mono)', fontSize: narrow ? 11.5 : 12.5, lineHeight: 1.5, color: 'var(--ink)', overflowX: 'auto', whiteSpace: 'pre', fontVariantLigatures: 'none' }}>
            {lines.map((l, i) => (
              <div key={i} style={{ color: l.sink ? 'var(--viz-8)' : undefined, fontWeight: l.sink ? 700 : undefined }}>
                {'    '.repeat(l.indent) + l.text}
              </div>
            ))}
          </pre>
          <div style={{ font: '0.84rem/1.45 var(--font-sans)', color: 'var(--ink)', display: 'grid', gap: '0.35rem' }}>
            <div>
              <strong>{english ? titlesEn[selRow.p.id] : selRow.p.title}</strong>
              {`: ${selRow.truth ? 'vulnerable' : (english ? 'safe' : 'segura')}. ${english ? whyEn[selRow.p.id] : selRow.p.why}`}
            </div>
            <div style={{ color: OUT[outcome(selRow.truth, selRow.v.flag)].color, fontWeight: 650 }}>
              {(() => {
                const o = outcome(selRow.truth, selRow.v.flag);
                return o === 'FP' ? (english ? 'False alarm.' : 'Falsa alarma.') : o === 'FN' ? (english ? 'False negative.' : 'Falso negativo.') : (english ? 'Correct.' : 'Acierto.');
              })()}
            </div>
            <div style={{ color: 'var(--ink-2)' }}>
              <RichText text={english ? reasonEn(selRow.v.reason) : selRow.v.reason} />
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}
