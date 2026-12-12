import { useState } from 'react';
import { Widget, Select, Segmented, Readout, Callout, RichText, useWidth } from '@/widgets/kit';
import { r2 } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 3 de m01-l21: cadena de reducciones hacia Rice.
  Pregunta: ¿por qué una propiedad de seguridad concreta («llega a ejecutar sink con datos del usuario») es tan
  indecidible como la parada, y por qué «el código contiene eval» no lo es?
  El lector elige una propiedad y una instancia (M, w). La herramienta instancia la plantilla de la reducción
  f(M, w) = M′, muestra el código de M′ (texto construido sin ejecutar M) y la tabla de casos: M′ tiene la
  propiedad si y solo si M para con w (o si y solo si no para, cuando el programa que nunca para ya la tiene).
  Con propiedades sintácticas o de recursos, la plantilla no funciona y el problema es decidible.
*/

type PropKey = 'sink' | 'nonempty' | 'total' | 'equiv' | 'nolog' | 'text' | 'steps';
interface Prop {
  label: string;
  short: string;
  semantic: boolean;
  witness?: string; // programa Q con la propiedad (o sin ella si emptyHas)
  emptyHas?: boolean; // ¿el programa que nunca para tiene la propiedad?
  verdict: string;
  why?: string; // para las no semánticas
}
const PROPS: Record<PropKey, Prop> = {
  sink: {
    label: 'Llega a ejecutar sink con datos del usuario',
    short: 'SINK',
    semantic: true,
    witness: 'def Q(x):\n    sink(x)',
    emptyHas: false,
    verdict: 'Indecidible. Es semidecidible: ejecutando M′ con todas las entradas en paralelo, si llega a sink acabas viéndolo.',
  },
  nonempty: {
    label: 'Acepta alguna entrada ($L(M) \\neq \\varnothing$)',
    short: 'NOVACÍO',
    semantic: true,
    witness: 'def Q(x):\n    return True',
    emptyHas: false,
    verdict: 'Indecidible y semidecidible (busca en paralelo una entrada aceptada).',
  },
  total: {
    label: 'Para con todas las entradas',
    short: 'TOTAL',
    semantic: true,
    witness: 'def Q(x):\n    return True',
    emptyHas: false,
    verdict: 'Indecidible. De hecho no es ni semidecidible ni co-semidecidible: es más difícil que la parada.',
  },
  equiv: {
    label: 'Calcula lo mismo que la versión de referencia R',
    short: 'EQUIV_R',
    semantic: true,
    witness: 'def Q(x):\n    return 2 * x      # Q = R, la referencia',
    emptyHas: false,
    verdict: 'Indecidible: ninguna herramienta comprueba en general que una refactorización conserva el comportamiento.',
  },
  nolog: {
    label: 'Nunca escribe el secreto en el registro',
    short: 'NOFUGA',
    semantic: true,
    witness: 'def Q(x):\n    log(SECRETO)',
    emptyHas: true,
    verdict: 'Indecidible, y ni siquiera semidecidible: se reduce desde el complemento de la parada. Sí es co-semidecidible: una fuga, si la hay, se encuentra ejecutando.',
  },
  text: {
    label: 'El código contiene la cadena eval',
    short: 'TEXTO',
    semantic: false,
    verdict: 'Decidible: basta con buscar la subcadena. Rice no se aplica.',
    why: 'Es una propiedad del texto, no del comportamiento: dos programas que calculan lo mismo pueden diferir en ella. La plantilla falla porque M′ contiene o no eval según el texto de M y de Q, haga M lo que haga.',
  },
  steps: {
    label: 'Para en menos de 1000 pasos con la entrada 0',
    short: 'RÁPIDO',
    semantic: false,
    verdict: 'Decidible: simula 1000 pasos y mira. Rice no se aplica.',
    why: 'Habla de recursos, no de la función calculada: añadir un bucle inútil cambia la respuesta sin cambiar el resultado. Y el presupuesto finito hace que la simulación siempre termine.',
  },
};

type InstKey = 'collatz' | 'loop' | 'perfect';
const INST: Record<InstKey, { label: string; M: string; w: string; halts: boolean | null; note: string }> = {
  collatz: {
    label: 'Collatz desde 27',
    M: 'def M(w):\n    n = int(w)\n    while n != 1:\n        n = n // 2 if n % 2 == 0 else 3 * n + 1',
    w: '"27"',
    halts: true,
    note: 'M para con w: la sucesión de 27 llega a 1 en 111 pasos.',
  },
  loop: {
    label: 'Bucle sin salida',
    M: 'def M(w):\n    while w:\n        pass',
    w: '"x"',
    halts: false,
    note: 'M no para con w: la cadena "x" es verdadera para siempre.',
  },
  perfect: {
    label: 'Busca un perfecto impar',
    M: 'def M(w):\n    n = 1\n    while sum(d for d in range(1, n) if n % d == 0) != n:\n        n += 2',
    w: '""',
    halts: null,
    note: 'M para si y solo si existe un número perfecto impar: es un problema abierto desde hace más de dos mil años.',
  },
};

export default function ReductionChain({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [pk, setPk] = useState<PropKey>('sink');
  const [ik, setIk] = useState<InstKey>('collatz');
  const [view, setView] = useState<'inst' | 'gen'>('inst');
  const [wref, width] = useWidth<HTMLDivElement>(620);
  const narrow = width < 520;
  const propertiesEn: Record<PropKey, Partial<Prop>> = {
    sink: { label: 'Reaches sink with user data', short: 'SINK', verdict: 'Undecidable. It is semidecidable: run M′ on all inputs in parallel, and if it reaches sink you will eventually see it.' },
    nonempty: { label: 'Accepts some input (L(M) nonempty)', short: 'NONEMPTY', verdict: 'Undecidable and semidecidable (search for an accepted input in parallel).' },
    total: { label: 'Halts on every input', verdict: 'Undecidable. In fact it is neither semidecidable nor co-semidecidable: it is harder than halting.' },
    equiv: { label: 'Computes the same as reference version R', verdict: 'Undecidable: no tool can generally verify that a refactoring preserves behavior.' },
    nolog: { label: 'Never writes the secret to the log', short: 'NOLEAK', verdict: 'Undecidable and not even semidecidable: it is reduced from the complement of halting. It is co-semidecidable: a leak, if present, can be found by running it.' },
    text: { label: 'The code contains the string eval', short: 'TEXT', verdict: 'Decidable: search for the substring. Rice does not apply.', why: 'This is a property of text, not behavior: two programs that compute the same function can differ in it. The template fails because M′ contains eval or not depending on the text of M and Q, regardless of what M does.' },
    steps: { label: 'Halts in fewer than 1,000 steps on input 0', short: 'FAST', verdict: 'Decidable: simulate 1,000 steps and inspect the result. Rice does not apply.', why: 'It concerns resources, not the function computed: adding a useless loop changes the answer without changing the result. The finite budget also ensures the simulation always ends.' },
  };
  const instanceEn: Record<InstKey, { label: string; note: string }> = {
    collatz: { label: 'Collatz from 27', note: 'M halts on w: the sequence from 27 reaches 1 in 111 steps.' },
    loop: { label: 'Infinite loop', note: 'M does not halt on w: the string \"x\" is always true.' },
    perfect: { label: 'Search for an odd perfect number', note: 'M halts if and only if an odd perfect number exists: this problem has been open for over two thousand years.' },
  };
  const P = english ? { ...PROPS[pk], ...propertiesEn[pk] } : PROPS[pk];
  const I = english ? { ...INST[ik], ...instanceEn[ik] } : INST[ik];
  const comp = !!P.emptyHas; // se reduce desde el complemento
  const traceProperty = pk === 'sink' || pk === 'nolog';

  const Mtxt = view === 'inst' ? I.M : english ? 'def M(w):\n    ...               # any program' : 'def M(w):\n    ...               # cualquier programa';
  const wtxt = view === 'inst' ? I.w : 'w';
  const mprime = P.semantic
    ? `${Mtxt}\n\n${english ? P.witness?.replace('la referencia', 'the reference').replace('SECRETO', 'SECRET') : P.witness}\n\ndef M_prima(x):\n    # ${english ? '1. simulate M on w (may not terminate)' : '1. simula M con w (puede no terminar)'}\n    ${traceProperty ? `simulate_isolated(M, ${wtxt})` : `M(${wtxt})`}\n    # ${english ? '2. if it terminates, behave like Q' : '2. si termina, se comporta como Q'}\n    return Q(x)`
    : '';
  const flen = mprime.length;

  // resultado de la instancia
  const has = I.halts === null ? null : comp ? !I.halts : I.halts;

  // diagrama de la cadena
  const W = narrow ? 372 : 600;
  const Hh = narrow ? 150 : 132;
  const nodeW = narrow ? 104 : 150;
  const nodes = narrow
    ? [
        { x: 6, y: 18, label: 'Diagonal', sub: 'Turing, 1936' },
        { x: 134, y: 18, label: comp ? (english ? 'co-HALT' : 'co-PARADA') : (english ? 'HALT' : 'PARADA'), sub: comp ? (english ? 'not semidecidable' : 'no semidecidible') : (english ? 'undecidable' : 'indecidible') },
        { x: 262, y: 18, label: P.short, sub: P.semantic ? (english ? 'undecidable' : 'indecidible') : (english ? 'decidable' : 'decidible') },
      ]
    : [
        { x: 8, y: 22, label: 'Diagonal', sub: 'Turing, 1936' },
        { x: 224, y: 22, label: comp ? (english ? 'co-HALT' : 'co-PARADA') : (english ? 'HALT' : 'PARADA'), sub: comp ? (english ? 'not semidecidable' : 'no semidecidible') : (english ? 'undecidable' : 'indecidible') },
        { x: 442, y: 22, label: P.short, sub: P.semantic ? (english ? 'undecidable' : 'indecidible') : (english ? 'decidable' : 'decidible') },
      ];
  const nh = 54;
  const arrow = (a: number, b: number, label: string, ok: boolean) => {
    const x1 = r2(nodes[a].x + nodeW + 3);
    const x2 = r2(nodes[b].x - 5);
    const y = r2(nodes[a].y + nh / 2);
    const mx = r2((x1 + x2) / 2);
    return (
      <g>
        <line x1={x1} y1={y} x2={r2(x2 - 6)} y2={y} stroke={ok ? 'var(--ink-2)' : 'var(--ink-3)'} strokeWidth={1.8} strokeDasharray={ok ? undefined : '4 4'} />
        <path d={`M ${r2(x2 - 8)} ${r2(y - 5)} L ${x2} ${y} L ${r2(x2 - 8)} ${r2(y + 5)} Z`} fill={ok ? 'var(--ink-2)' : 'var(--ink-3)'} />
        <text x={mx} y={r2(y + nh / 2 + 22)} textAnchor="middle" style={{ font: `500 ${narrow ? 10 : 11.5}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
          {label}
        </text>
        {!ok && (
          <text x={mx} y={r2(y + 6)} textAnchor="middle" style={{ font: '800 18px var(--font-sans)', fill: 'var(--viz-8)' }}>
            ✗
          </text>
        )}
      </g>
    );
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setPk('sink');
        setIk('collatz');
        setView('inst');
      }}
      hint={english ? 'Choose a property and a halting instance. The reduction only constructs text: it never runs M.' : 'Elige una propiedad y una instancia de la parada. La reducción solo construye texto: nunca ejecuta M.'}
      controls={
        <>
          <Select label={english ? 'Program property P' : 'Propiedad P del programa'} value={pk} options={(Object.keys(PROPS) as PropKey[]).map((k) => ({ value: k, label: english ? propertiesEn[k].label! : PROPS[k].label.replace('($L(M) \\neq \\varnothing$)', '(L(M) no vacío)') }))} onChange={setPk} />
          <Select label={english ? 'Halting instance (M, w)' : 'Instancia de la parada (M, w)'} value={ik} options={(Object.keys(INST) as InstKey[]).map((k) => ({ value: k, label: english ? instanceEn[k].label : INST[k].label }))} onChange={setIk} />
          <Segmented label={english ? 'Code' : 'Código'} value={view} options={[{ value: 'inst', label: english ? 'Instance' : 'Instancia' }, { value: 'gen', label: english ? 'General template' : 'Plantilla general' }]} onChange={setView} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Extensional? (depends only on the computed function)' : '¿Extensional? (depende solo de la función calculada)'} value={P.semantic && !traceProperty ? (english ? 'yes' : 'sí') : 'no'} emphasis={!P.semantic || traceProperty} />
          {traceProperty && <Callout tone="warn"><RichText text={english ? 'This is a trace property, so Rice does not apply directly. The separate reduction simulates M internally without emitting its side effects; simulate_isolated is explanatory pseudocode, not an executed function.' : 'Es una propiedad de traza, así que Rice no se aplica directamente. La reducción separada simula M internamente sin emitir sus efectos externos; simulate_isolated es pseudocódigo explicativo, no una función ejecutada.'} /></Callout>}
          {P.semantic && <Readout label={english ? 'Nontrivial? (Q has it and the never-halting program does not, or vice versa)' : '¿No trivial? (Q la tiene y el que nunca para no, o al revés)'} value={english ? 'yes' : 'sí'} />}
          {P.semantic && <Readout label={english ? 'Never-halting program ($M_\\varnothing$)' : 'Programa que nunca para ($M_\\varnothing$)'} value={P.emptyHas ? (english ? 'has P' : 'tiene P') : (english ? 'does not have P' : 'no tiene P')} />}
          {P.semantic && <Readout label={english ? '$f(\\langle M, w\\rangle)$ constructed without running $M$' : '$f(\\langle M, w\\rangle)$ construido sin ejecutar $M$'} value={`${flen} ${english ? 'characters' : 'caracteres'}`} />}
          {P.semantic && <Readout label={english ? 'This instance: does $M\\prime$ have $P$?' : "Esta instancia: ¿$M'$ tiene $P$?"} value={has === null ? (english ? 'unknown' : 'nadie lo sabe') : has ? (english ? 'yes' : 'sí') : 'no'} emphasis />}
          <Callout tone={P.semantic ? 'warn' : 'good'}>
            <RichText text={`**${english ? 'Conclusion' : 'Conclusión'}.** ${P.verdict}`} />
          </Callout>
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${W} ${Hh}`} width="100%" style={{ display: 'block', maxWidth: W, margin: '0 auto' }} role="img" aria-label={english ? 'Chain of reductions from diagonalization to the chosen property' : 'Cadena de reducciones desde la diagonal hasta la propiedad elegida'}>
          {nodes.map((nd, i) => {
            const bad = i < 2 || P.semantic;
            const col = i === 2 ? (P.semantic ? 'var(--viz-8)' : 'var(--viz-3)') : 'var(--viz-8)';
            return (
              <g key={i}>
                <rect x={nd.x} y={nd.y} width={nodeW} height={nh} rx={9} fill="var(--viz-surface)" stroke={col} strokeWidth={bad ? 2 : 2.4} />
                <text x={r2(nd.x + nodeW / 2)} y={r2(nd.y + 23)} textAnchor="middle" style={{ font: `700 ${narrow ? 12 : 14}px var(--font-mono)`, fill: 'var(--ink)' }}>
                  {nd.label}
                </text>
                <text x={r2(nd.x + nodeW / 2)} y={r2(nd.y + 42)} textAnchor="middle" style={{ font: `500 ${narrow ? 10 : 11}px var(--font-sans)`, fill: col }}>
                  {nd.sub}
                </text>
              </g>
            );
          })}
          {arrow(0, 1, english ? (narrow ? 'diagonalization' : 'diagonalization (§ halting)') : (narrow ? 'diagonalización' : 'diagonalización (§ parada)'), true)}
          {arrow(1, 2, P.semantic ? (narrow ? (english ? '≤ₘ with f' : '≤ₘ con f') : (english ? '≤ₘ with f(⟨M, w⟩) = ⟨M′⟩' : '≤ₘ con f(⟨M, w⟩) = ⟨M′⟩')) : (english ? 'no reduction' : 'no hay reducción'), P.semantic)}
        </svg>

        {P.semantic ? (
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.8rem', marginTop: '0.4rem', alignItems: 'start' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>
                <RichText text={english ? `The program $M'$ constructed by $f$${comp ? ' (with a $Q$ that does **not** have $P$)' : ' (with a $Q$ that has $P$)'}` : `El programa $M'$ que fabrica $f$${comp ? ' (con un $Q$ que **no** tiene $P$)' : ' (con un $Q$ que tiene $P$)'}`} />
              </div>
              <pre style={{ margin: 0, padding: '0.55rem 0.7rem', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8, fontFamily: 'var(--font-mono)', fontSize: narrow ? 11 : 12, lineHeight: 1.45, color: 'var(--ink)', overflowX: 'auto', whiteSpace: 'pre', fontVariantLigatures: 'none' }}>
                {mprime.split('\n').map((ln, i) => (
                  <div key={i} style={{ color: ln.trimStart().startsWith('#') ? 'var(--ink-3)' : ln.includes('M(') && !ln.startsWith('def') ? 'var(--viz-2)' : ln.includes('Q(x)') && !ln.startsWith('def') ? 'var(--viz-5)' : undefined, fontWeight: ln.startsWith('def M_prima') ? 700 : undefined }}>
                    {ln || ' '}
                  </div>
                ))}
              </pre>
            </div>
            <div style={{ minWidth: 0, display: 'grid', gap: '0.45rem' }}>
              {[
                { cond: english ? 'If M halts on w' : 'Si M para con w', then: english ? 'M′ does the same as Q on any x' : 'M′ hace lo mismo que Q con cualquier x', res: comp ? (english ? 'M′ does not have P' : 'M′ no tiene P') : (english ? 'M′ has P' : 'M′ tiene P'), on: I.halts === true },
                { cond: english ? 'If M does not halt on w' : 'Si M no para con w', then: english ? 'M′ never halts on any x: it behaves like the never-halting program' : 'M′ no para con ninguna x: se comporta como el programa que nunca para', res: comp ? (english ? 'M′ has P' : 'M′ tiene P') : (english ? 'M′ does not have P' : 'M′ no tiene P'), on: I.halts === false },
              ].map((r, i) => (
                <div key={i} style={{ padding: '0.5rem 0.6rem', borderRadius: 8, border: `1.5px solid ${r.on ? 'var(--accent)' : 'var(--line)'}`, background: r.on ? 'color-mix(in srgb, var(--accent) 10%, var(--viz-surface))' : 'var(--viz-surface)', font: '0.84rem/1.4 var(--font-sans)', color: 'var(--ink)' }}>
                  <div style={{ fontWeight: 700, color: i === 0 ? 'var(--viz-2)' : 'var(--ink-2)' }}>{r.cond}</div>
                  <div>{r.then}</div>
                  <div style={{ fontWeight: 650, color: 'var(--viz-5)' }}>{`⇒ ${r.res}`}</div>
                </div>
              ))}
              <div style={{ font: '0.82rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }}>
                <RichText
                  text={english ? `${I.note} Therefore $M' \\in$ ${P.short} $\\iff$ M ${comp ? 'does **not** halt' : 'halts'} on w. A decider for ${P.short} would decide halting: \`halts(M, w) = ${comp ? 'not ' : ''}decide_P(f(M, w))\`.` : `${I.note} Por tanto, $M' \\in$ ${P.short} $\\iff$ M ${comp ? '**no** para' : 'para'} con w. Un decisor de ${P.short} decidiría la parada: \`para(M, w) = ${comp ? 'not ' : ''}decide_P(f(M, w))\`.`}
                />
              </div>
            </div>
          </div>
        ) : (
          <div style={{ marginTop: '0.4rem', padding: '0.6rem 0.75rem', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--viz-surface)', font: '0.88rem/1.5 var(--font-sans)', color: 'var(--ink)' }}>
            <RichText text={`**${english ? 'Rice does not apply' : 'Rice no se aplica'}.** ${P.why}`} />
          </div>
        )}
      </div>
    </Widget>
  );
}
