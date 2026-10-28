import { useState } from 'react';
import { Widget, Select, Segmented, Readout, Callout, RichText, useWidth } from '@/widgets/kit';
import { r2 } from './lib';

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

export default function ReductionChain() {
  const [pk, setPk] = useState<PropKey>('sink');
  const [ik, setIk] = useState<InstKey>('collatz');
  const [view, setView] = useState<'inst' | 'gen'>('inst');
  const [wref, width] = useWidth<HTMLDivElement>(620);
  const narrow = width < 520;
  const P = PROPS[pk];
  const I = INST[ik];
  const comp = !!P.emptyHas; // se reduce desde el complemento

  const Mtxt = view === 'inst' ? I.M : 'def M(w):\n    ...               # cualquier programa';
  const wtxt = view === 'inst' ? I.w : 'w';
  const mprime = P.semantic
    ? `${Mtxt}\n\n${P.witness}\n\ndef M_prima(x):\n    # 1. simula M con w (puede no terminar)\n    M(${wtxt})\n    # 2. si termina, se comporta como Q\n    return Q(x)`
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
        { x: 134, y: 18, label: comp ? 'co-PARADA' : 'PARADA', sub: comp ? 'no semidecidible' : 'indecidible' },
        { x: 262, y: 18, label: P.short, sub: P.semantic ? 'indecidible' : 'decidible' },
      ]
    : [
        { x: 8, y: 22, label: 'Diagonal', sub: 'Turing, 1936' },
        { x: 224, y: 22, label: comp ? 'co-PARADA' : 'PARADA', sub: comp ? 'no semidecidible' : 'indecidible' },
        { x: 442, y: 22, label: P.short, sub: P.semantic ? 'indecidible' : 'decidible' },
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
      onReset={() => {
        setPk('sink');
        setIk('collatz');
        setView('inst');
      }}
      hint="Elige una propiedad y una instancia de la parada. La reducción solo construye texto: nunca ejecuta M."
      controls={
        <>
          <Select label="Propiedad P del programa" value={pk} options={(Object.keys(PROPS) as PropKey[]).map((k) => ({ value: k, label: PROPS[k].label.replace('($L(M) \\neq \\varnothing$)', '(L(M) no vacío)') }))} onChange={setPk} />
          <Select label="Instancia de la parada (M, w)" value={ik} options={(Object.keys(INST) as InstKey[]).map((k) => ({ value: k, label: INST[k].label }))} onChange={setIk} />
          <Segmented label="Código" value={view} options={[{ value: 'inst', label: 'Instancia' }, { value: 'gen', label: 'Plantilla general' }]} onChange={setView} />
        </>
      }
      readouts={
        <>
          <Readout label="¿Semántica? (depende solo de lo que calcula)" value={P.semantic ? 'sí' : 'no'} emphasis={!P.semantic} />
          {P.semantic && <Readout label="¿No trivial? (Q la tiene y el que nunca para no, o al revés)" value="sí" />}
          {P.semantic && <Readout label="Programa que nunca para ($M_\varnothing$)" value={P.emptyHas ? 'tiene P' : 'no tiene P'} />}
          {P.semantic && <Readout label="$f(\langle M, w\rangle)$ construido sin ejecutar $M$" value={`${flen} caracteres`} />}
          {P.semantic && <Readout label="Esta instancia: ¿$M'$ tiene $P$?" value={has === null ? 'nadie lo sabe' : has ? 'sí' : 'no'} emphasis />}
          <Callout tone={P.semantic ? 'warn' : 'good'}>
            <RichText text={`**Conclusión.** ${P.verdict}`} />
          </Callout>
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${W} ${Hh}`} width="100%" style={{ display: 'block', maxWidth: W, margin: '0 auto' }} role="img" aria-label="Cadena de reducciones desde la diagonal hasta la propiedad elegida">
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
          {arrow(0, 1, narrow ? 'diagonalización' : 'diagonalización (§ parada)', true)}
          {arrow(1, 2, P.semantic ? (narrow ? '≤ₘ con f' : '≤ₘ con f(⟨M, w⟩) = ⟨M′⟩') : 'no hay reducción', P.semantic)}
        </svg>

        {P.semantic ? (
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.8rem', marginTop: '0.4rem', alignItems: 'start' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>
                <RichText text={`El programa $M'$ que fabrica $f$${comp ? ' (con un $Q$ que **no** tiene $P$)' : ' (con un $Q$ que tiene $P$)'}`} />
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
                { cond: 'Si M para con w', then: 'M′ hace lo mismo que Q con cualquier x', res: comp ? 'M′ no tiene P' : 'M′ tiene P', on: I.halts === true },
                { cond: 'Si M no para con w', then: 'M′ no para con ninguna x: se comporta como el programa que nunca para', res: comp ? 'M′ tiene P' : 'M′ no tiene P', on: I.halts === false },
              ].map((r, i) => (
                <div key={i} style={{ padding: '0.5rem 0.6rem', borderRadius: 8, border: `1.5px solid ${r.on ? 'var(--accent)' : 'var(--line)'}`, background: r.on ? 'color-mix(in srgb, var(--accent) 10%, var(--viz-surface))' : 'var(--viz-surface)', font: '0.84rem/1.4 var(--font-sans)', color: 'var(--ink)' }}>
                  <div style={{ fontWeight: 700, color: i === 0 ? 'var(--viz-2)' : 'var(--ink-2)' }}>{r.cond}</div>
                  <div>{r.then}</div>
                  <div style={{ fontWeight: 650, color: 'var(--viz-5)' }}>{`⇒ ${r.res}`}</div>
                </div>
              ))}
              <div style={{ font: '0.82rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }}>
                <RichText
                  text={`${I.note} Por tanto, $M' \\in$ ${P.short} $\\iff$ M ${comp ? '**no** para' : 'para'} con w. Un decisor de ${P.short} decidiría la parada: \`para(M, w) = ${comp ? 'not ' : ''}decide_P(f(M, w))\`.`}
                />
              </div>
            </div>
          </div>
        ) : (
          <div style={{ marginTop: '0.4rem', padding: '0.6rem 0.75rem', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--viz-surface)', font: '0.88rem/1.5 var(--font-sans)', color: 'var(--ink)' }}>
            <RichText text={`**Rice no se aplica.** ${P.why}`} />
          </div>
        )}
      </div>
    </Widget>
  );
}
