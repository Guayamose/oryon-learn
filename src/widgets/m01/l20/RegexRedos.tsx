import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Select, Segmented, Slider, Readout, Callout, RichText, ControlGroup, LineChart, useWidth } from '@/widgets/kit';
import { backtrack, growth, nfaRun, parseRegex, thompson, RegexError } from './lib';

/*
  Interactivo 3 de m01-l20: ReDoS, retroceso frente a autómata.
  Pregunta: ¿por qué (a+)+b tarda una eternidad en fallar y qué motor no tiene ese problema?
  Se ejecuta el patrón contra unidad^n + final con dos motores escritos aquí desde cero: uno de retroceso con la
  semántica de re de Python (alternativas en orden, cuantificadores voraces) y uno que simula el NFA de Thompson con
  un conjunto de estados. Se cuentan operaciones, no milisegundos, para que la gráfica sea reproducible. El lector
  puede escribir sus propios patrones: el ajuste de la curva dice si el crecimiento es exponencial o polinómico.
*/

const NMAX = 30;
const PER_RUN = 2_000_000;
const TOTAL = 8_000_000;

type PKey = 'nested' | 'fib' | 'word' | 'poly' | 'trailing' | 'atomic' | 'ok' | 'backref';
const PRESETS: Record<PKey, { label: string; pattern: string; unit: string; suffix: string; mode: 'full' | 'search' }> = {
  nested: { label: '(a+)+b: anidados', pattern: '(a+)+b', unit: 'a', suffix: '!', mode: 'full' },
  fib: { label: '(a|aa)*b: se solapan', pattern: '(a|aa)*b', unit: 'a', suffix: '!', mode: 'full' },
  word: { label: String.raw`^(\w+\s?)*$: palabras`, pattern: String.raw`^(\w+\s?)*$`, unit: 'a', suffix: '!', mode: 'full' },
  poly: { label: 'a*a*a*b: polinómico', pattern: 'a*a*a*b', unit: 'a', suffix: '!', mode: 'full' },
  trailing: { label: String.raw`\s+$: espacios finales`, pattern: String.raw`\s+$`, unit: ' ', suffix: '!', mode: 'search' },
  atomic: { label: '(?>a+)+b: atómico', pattern: '(?>a+)+b', unit: 'a', suffix: '!', mode: 'full' },
  ok: { label: '(a+)+b: entrada que encaja', pattern: '(a+)+b', unit: 'a', suffix: 'b', mode: 'full' },
  backref: { label: String.raw`(a*)b\1: retrorreferencia`, pattern: String.raw`(a*)b\1`, unit: 'a', suffix: 'b', mode: 'full' },
};

const BT = 'var(--viz-8)';
const NF = 'var(--viz-1)';

const inputStyle: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.35rem 0.5rem',
  font: '0.95rem var(--font-mono)',
  border: '1px solid var(--line)',
  borderRadius: 6,
  background: 'var(--viz-surface)',
  color: 'var(--ink)',
};

const show = (s: string) => s.replace(/ /g, '␣');
const sup = (n: number) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
// Recuento de operaciones: entero hasta 99 999 y, por encima, notación científica legible (2.0 · 10⁶).
// (fmtCount del kit usa los sufijos ingleses k, M, B, que en español confunden: «B» no es «mil millones».)
const fmtOps = (x: number) => {
  if (Math.abs(x) < 1e5) return String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const e = Math.floor(Math.log10(Math.abs(x)));
  return `${(x / 10 ** e).toFixed(1)} · 10${sup(e)}`;
};

function englishRegexMessage(message: string): string {
  const messages: Record<string, string> = {
    'escape incompleto': 'incomplete escape',
    'escape incompleto al final': 'incomplete escape at the end',
    'solo se admiten los grupos (…), (?:…) y (?>…)': 'only (…), (?:…) and (?>…) groups are supported',
    'en {m,n} debe ser m ≤ n': 'in {m,n}, m must be ≤ n',
    'las repeticiones {m,n} admiten como mucho 30': 'repetitions {m,n} are limited to 30',
    'los cuantificadores perezosos (*?, +?) no están admitidos aquí': 'lazy quantifiers (*?, +?) are not supported here',
    'el autómata saldría demasiado grande': 'the automaton would be too large',
    'los grupos atómicos y los cuantificadores posesivos cambian el resultado según el orden de exploración; un autómata no tiene orden': 'atomic groups and possessive quantifiers depend on exploration order, which an automaton does not have',
    'una retrorreferencia exige recordar una subcadena arbitrariamente larga: el lenguaje deja de ser regular': 'a backreference requires remembering an arbitrarily long substring, so the language is no longer regular',
  };
  if (messages[message]) return messages[message];
  return message
    .replace(/^se esperaba «(.*)» en la posición (\d+)$/, 'expected “$1” at position $2')
    .replace(/^rango inválido (.*)$/, 'invalid range $1')
    .replace(/^paréntesis «\)» sin abrir en la posición (\d+)$/, 'unmatched closing parenthesis at position $1')
    .replace(/^cuantificador «(.*)» sin nada que repetir en la posición (\d+)$/, 'quantifier “$1” has nothing to repeat at position $2')
    .replace(/^llave «\{» mal formada en la posición (\d+)$/, 'malformed opening brace at position $1');
}

export default function RegexRedos({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const englishPresets: Record<PKey, string> = {
    nested: '(a+)+b: nested',
    fib: '(a|aa)*b: overlapping',
    word: String.raw`^(\w+\s?)*$: words`,
    poly: 'a*a*a*b: polynomial',
    trailing: String.raw`\s+$: trailing spaces`,
    atomic: '(?>a+)+b: atomic',
    ok: '(a+)+b: matching input',
    backref: String.raw`(a*)b\1: backreference`,
  };
  const [preset, setPreset] = useState<PKey | 'custom'>('nested');
  const [pattern, setPattern] = useState(PRESETS.nested.pattern);
  const [unit, setUnit] = useState('a');
  const [suffix, setSuffix] = useState('!');
  const [mode, setMode] = useState<'full' | 'search'>('full');
  // n inicial por debajo del corte del retroceso con (a+)+b (n = 18), para que las dos lecturas tengan valor
  const [n, setN] = useState(16);

  const load = (k: PKey) => {
    const p = PRESETS[k];
    setPreset(k);
    setPattern(p.pattern);
    setUnit(p.unit);
    setSuffix(p.suffix);
    setMode(p.mode);
  };

  const res = useMemo(() => {
    let parsed: ReturnType<typeof parseRegex>;
    try {
      parsed = parseRegex(pattern);
    } catch (e) {
      return { error: e instanceof RegexError ? e.message : String(e) };
    }
    const nfa = thompson(parsed.ast);
    const bt: ({ steps: number; matched: boolean } | null)[] = [];
    const nf: { steps: number; matched: boolean }[] = [];
    let spent = 0;
    let capped = false;
    for (let k = 1; k <= NMAX; k++) {
      const s = (unit || 'a').repeat(k) + suffix;
      if (!capped) {
        const budget = Math.min(PER_RUN, TOTAL - spent);
        const r = budget > 0 ? backtrack(parsed.ast, parsed.groups, s, mode, budget) : { matched: null, steps: 0 };
        spent += r.steps;
        if (r.matched === null) {
          capped = true;
          bt.push(null);
        } else bt.push({ steps: r.steps, matched: r.matched });
      } else bt.push(null);
      if ('states' in nfa) {
        const r = nfaRun(nfa, s, mode);
        nf.push({ steps: r.steps, matched: r.matched === true });
      }
    }
    return { bt, nf, nfa, capAt: bt.findIndex((x) => x === null) + 1 };
  }, [pattern, unit, suffix, mode]);

  const [chartRef, chartW] = useWidth<HTMLDivElement>(640);
  const ok = !('error' in res);
  const btPts: [number, number][] = ok ? res.bt.flatMap((x, i) => (x ? [[i + 1, x.steps] as [number, number]] : [])) : [];
  const nfPts: [number, number][] = ok ? res.nf.map((x, i) => [i + 1, x.steps] as [number, number]) : [];
  const gB = growth(btPts);
  const gN = growth(nfPts);
  const unsupported = ok && 'unsupported' in res.nfa ? res.nfa.unsupported : null;
  const nStates = ok && 'states' in res.nfa ? res.nfa.states.length : 0;
  const atN = ok ? res.bt[n - 1] : null;
  const atNf = ok ? res.nf[n - 1] : undefined;

  const growthText = (g: ReturnType<typeof growth>) => {
    if (!g) return en ? 'too little data' : 'pocos datos';
    if (g.kind === 'exp') return `≈ ${g.base.toFixed(2)}ⁿ`;
    const d = Math.max(0, g.degree);
    if (d < 1.25) return en ? 'linear' : 'lineal';
    return `≈ n^${d.toFixed(1)}`;
  };

  const verdict = (() => {
    if (!ok || !gB) return null;
    if (gB.kind === 'exp') {
      const last = btPts[btPts.length - 1];
      const at = 50;
      const est = last[1] * gB.base ** (at - last[0]);
      const secs = est / 1e8;
      const when = secs > 3.15e7 ? `${(secs / 3.15e7).toPrecision(2)} ${en ? 'years' : 'años'}` : secs > 86400 ? `${(secs / 86400).toPrecision(2)} ${en ? 'days' : 'días'}` : secs > 3600 ? `${(secs / 3600).toPrecision(2)} ${en ? 'hours' : 'horas'}` : `${secs.toPrecision(2)} s`;
      return (
        <Callout tone="warn">
          <RichText
            text={en ? `Vulnerable: each additional ${show(unit)} multiplies backtracking work by ${gB.base.toFixed(2)}. Extrapolating to $n = 50$ gives about ${fmtOps(est)} operations: ${when} at $10^8$ operations per second.${unsupported ? '' : ' For $n = 30$, the automaton solves it in ' + fmtOps(res.nf[NMAX - 1].steps) + ' operations.'}` : `Vulnerable: cada ${show(unit)} más multiplica el trabajo del retroceso por ${gB.base.toFixed(2)}. Extrapolando, con $n = 50$ serían unas ${fmtOps(est)} operaciones: ${when} a $10^8$ operaciones por segundo.${unsupported ? '' : ' Para $n = 30$, el autómata lo resuelve con ' + fmtOps(res.nf[NMAX - 1].steps) + ' operaciones.'}`}
          />
        </Callout>
      );
    }
    if (gB.degree >= 1.6)
      return (
        <Callout tone="warn">
          <RichText text={en ? `Superlinear: backtracking grows as $n^{${Math.max(0, gB.degree).toFixed(1)}}$. Although it is slower than exponential growth, inputs of tens of thousands of characters can overwhelm a service.` : `Superlineal: el retroceso crece como $n^{${Math.max(0, gB.degree).toFixed(1)}}$. No es catastrófico como el exponencial, pero con entradas de decenas de miles de caracteres basta para tumbar un servicio.`} />
        </Callout>
      );
    return (
      <Callout tone="good">
        <RichText text={en ? 'For this input, backtracking grows linearly. Try another ending or matching mode.' : 'Con esta entrada el retroceso crece linealmente: no hay explosión. Prueba otro final, o la otra semántica.'} />
      </Callout>
    );
  })();

  return (
    <Widget
      locale={locale}
      onReset={() => {
        load('nested');
        setN(16);
      }}
      hint={en ? 'Choose a pattern or write your own. The input consists of the unit repeated n times followed by the ending.' : 'Elige un patrón o escribe el tuyo. La entrada es la unidad repetida n veces seguida del final.'}
      controls={
        <>
          <Select
            label={en ? 'Starting pattern' : 'Patrón de partida'}
            value={preset}
            options={[...(Object.keys(PRESETS) as PKey[]).map((k) => ({ value: k, label: en ? englishPresets[k] : PRESETS[k].label })), ...(preset === 'custom' ? [{ value: 'custom' as const, label: en ? 'Custom' : 'Escrito por ti' }] : [])]}
            onChange={(k) => k !== 'custom' && load(k)}
          />
          <ControlGroup title={en ? 'Pattern' : 'Patrón'}>
            <input
              type="text"
              value={pattern}
              spellCheck={false}
              aria-label={en ? 'Pattern' : 'Patrón'}
              onChange={(e) => {
                setPattern(e.target.value.slice(0, 60));
                setPreset('custom');
              }}
              style={inputStyle}
            />
          </ControlGroup>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem' }}>
            <ControlGroup title={en ? 'Unit' : 'Unidad'}>
              <input
                type="text"
                value={unit}
                spellCheck={false}
                aria-label={en ? 'Repeated unit' : 'Unidad que se repite'}
                onChange={(e) => {
                  setUnit(e.target.value.slice(0, 4));
                  setPreset('custom');
                }}
                style={inputStyle}
              />
            </ControlGroup>
            <ControlGroup title={en ? 'Ending' : 'Final'}>
              <input
                type="text"
                value={suffix}
                spellCheck={false}
                aria-label={en ? 'End of input' : 'Final de la cadena'}
                onChange={(e) => {
                  setSuffix(e.target.value.slice(0, 4));
                  setPreset('custom');
                }}
                style={inputStyle}
              />
            </ControlGroup>
          </div>
          <Segmented
            label={en ? 'Matching mode' : 'Semántica'}
            value={mode}
            options={[
              { value: 'full', label: 'fullmatch' },
              { value: 'search', label: 'search' },
            ]}
            onChange={(m) => {
              setMode(m);
              setPreset('custom');
            }}
          />
          <Slider label={en ? '$n$ (repetitions)' : '$n$ (repeticiones)'} value={n} min={1} max={NMAX} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(v)} />
        </>
      }
      readouts={
        ok ? (
          <>
            <Readout label={en ? 'Input' : 'Entrada'} value={`«${show(unit || 'a')}»${sup(n)} + «${show(suffix)}»`} />
            <Readout label={en ? 'Backtracking: operations' : 'Retroceso: operaciones'} value={atN ? fmtOps(atN.steps) : `> ${fmtOps(PER_RUN)}`} color={BT} emphasis />
            <Readout label={en ? 'Automaton: operations' : 'Autómata: operaciones'} value={atNf ? fmtOps(atNf.steps) : (en ? 'not applicable' : 'no aplica')} color={NF} emphasis />
            <Readout label={en ? 'Match? (backtracking / automaton)' : '¿Encaja? (retroceso / autómata)'} value={`${atN ? (atN.matched ? (en ? 'yes' : 'sí') : 'no') : '?'} / ${atNf ? (atNf.matched ? (en ? 'yes' : 'sí') : 'no') : '?'}`} />
            <Readout label={en ? 'Backtracking growth' : 'Crecimiento del retroceso'} value={growthText(gB)} />
            <Readout label={en ? 'Automaton growth' : 'Crecimiento del autómata'} value={unsupported ? (en ? 'not applicable' : 'no aplica') : growthText(gN)} />
            {!unsupported && <Readout label={en ? 'Thompson NFA states' : 'Estados del NFA de Thompson'} value={String(nStates)} />}
            {unsupported && (
              <Callout tone="info">
                <RichText text={en ? `No automaton: ${englishRegexMessage(unsupported)}.` : `Sin autómata: ${unsupported}.`} />
              </Callout>
            )}
            {verdict}
          </>
        ) : (
          <Callout tone="warn">{en ? `Invalid pattern: ${englishRegexMessage(res.error ?? '')}.` : `Patrón no válido: ${res.error}.`}</Callout>
        )
      }
    >
      <div ref={chartRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' }}>
          <RichText text={en ? `Operations to decide whether ${mode === 'full' ? 'the entire string matches' : 'any substring matches'} (logarithmic scale)` : `Operaciones para decidir si ${mode === 'full' ? 'la cadena entera encaja' : 'algún trozo encaja'} (escala logarítmica)`} />
        </div>
        <LineChart
          height={chartW < 480 ? 300 : 440}
          series={[
            { name: en ? 'backtracking (Python re, PCRE, Java, JavaScript)' : 'retroceso (re de Python, PCRE, Java, JavaScript)', points: btPts, color: BT },
            ...(nfPts.length ? [{ name: en ? 'NFA simulation (RE2, Go, Rust)' : 'simulación del NFA (RE2, Go, Rust)', points: nfPts, color: NF }] : []),
          ]}
          x={{ label: 'n', domain: [1, NMAX] }}
          y={{ label: en ? 'operations' : 'operaciones', log: true, domain: [1, 1e7] }}
          marker={n}
        />
        {ok && res.capAt > 0 && (
          <div style={{ font: '0.8rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.25rem' }}>
            {en ? `Backtracking stops at n = ${res.capAt} after exceeding ${fmtOps(PER_RUN)} operations, which is why the red curve ends there.` : `El retroceso se corta en n = ${res.capAt}: superó ${fmtOps(PER_RUN)} operaciones (por eso la curva roja se detiene ahí).`}
          </div>
        )}
      </div>
    </Widget>
  );
}
