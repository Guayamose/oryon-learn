import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Segmented, Button, Readout, Callout, RichText, ControlGroup, Legend, Player, useStepper, useWidth } from '@/widgets/kit';
import {
  accepts,
  arrowHead,
  bitsOf,
  determinism,
  disagreement,
  edgeGeom,
  loopAngle,
  loopGeom,
  qname,
  r2,
  runAuto,
  svgPoint,
  TARGETS,
  type Auto,
  type Edge,
  type Pt,
  type Sym,
  type TargetKey,
} from './lib';

/*
  Interactivo 1 de m01-l20: diseñador de autómatas.
  Pregunta: ¿qué tiene que recordar un autómata del prefijo leído, y cómo sé que mi autómata es correcto?
  El lector dibuja estados y transiciones (DFA o NFA, con ε), alimenta una cadena paso a paso y ve el conjunto de
  estados activos (uno en un DFA, varios en un NFA). Con un lenguaje objetivo, la herramienta recorre el producto de su
  autómata (determinizado sobre la marcha) con el DFA del objetivo y devuelve la cadena más corta en la que discrepan,
  o certifica que son equivalentes. Empieza con un DFA para «contiene 101» que tiene un error.
*/

const W = 520;
const H = 300;
const MAXN = 8;
const MAXLEN = 16;

type PKey = 'bug101' | 'mod3' | 'end01' | 'union' | 'vacio';
const E = (from: number, to: number, sym: Sym): Edge => ({ from, to, sym });
const PRESETS: Record<PKey, { label: string; auto: Auto; mode: 'dfa' | 'nfa'; target: TargetKey; input: string }> = {
  bug101: {
    label: 'Contiene 101 (con un error)',
    mode: 'dfa',
    target: 'contiene101',
    input: '1101',
    auto: {
      pos: [[70, 200], [200, 95], [330, 200], [430, 95]],
      start: 0,
      accept: [false, false, false, true],
      edges: [E(0, 0, '0'), E(0, 1, '1'), E(1, 2, '0'), E(1, 0, '1'), E(2, 3, '1'), E(2, 0, '0'), E(3, 3, '0'), E(3, 3, '1')],
    },
  },
  mod3: {
    label: 'Múltiplos de 3 (DFA)',
    mode: 'dfa',
    target: 'mod3',
    input: '1001',
    auto: {
      pos: [[100, 160], [260, 160], [420, 160]],
      start: 0,
      accept: [true, false, false],
      edges: [E(0, 0, '0'), E(0, 1, '1'), E(1, 2, '0'), E(1, 0, '1'), E(2, 1, '0'), E(2, 2, '1')],
    },
  },
  end01: {
    label: 'Termina en 01 (NFA)',
    mode: 'nfa',
    target: 'termina01',
    input: '0101',
    auto: {
      pos: [[100, 170], [270, 170], [430, 170]],
      start: 0,
      accept: [false, false, true],
      edges: [E(0, 0, '0'), E(0, 0, '1'), E(0, 1, '0'), E(1, 2, '1')],
    },
  },
  union: {
    label: 'Unión con ε (NFA)',
    mode: 'nfa',
    target: 'par0oMod3',
    input: '0110',
    auto: {
      pos: [[55, 150], [175, 65], [335, 65], [175, 238], [335, 238], [465, 150]],
      start: 0,
      accept: [false, true, false, true, false, false],
      edges: [E(0, 1, 'ε'), E(0, 3, 'ε'), E(1, 2, '0'), E(2, 1, '0'), E(1, 1, '1'), E(2, 2, '1'), E(3, 4, '1'), E(4, 5, '1'), E(5, 3, '1'), E(3, 3, '0'), E(4, 4, '0'), E(5, 5, '0')],
    },
  },
  vacio: {
    label: 'Empezar de cero',
    mode: 'dfa',
    target: 'igual0110',
    input: '0110',
    auto: { pos: [[90, 150]], start: 0, accept: [false], edges: [] },
  },
};

const ACTIVE = 'var(--viz-1)';
const STEP = 'var(--viz-2)';

const ENGLISH_PRESETS: Record<PKey, string> = {
  bug101: 'Contains 101 (with a mistake)',
  mod3: 'Multiples of 3 (DFA)',
  end01: 'Ends in 01 (NFA)',
  union: 'Union with ε (NFA)',
  vacio: 'Start from scratch',
};

const ENGLISH_TARGETS: Record<TargetKey, string> = {
  contiene101: 'Contains 101',
  mod3: 'Binary multiples of 3',
  termina01: 'Ends in 01',
  tercero: 'The third symbol from the end is 1',
  par0oMod3: 'Even number of zeros or a multiple of 3 ones',
  igual0110: 'Equal numbers of 01 and 10',
  ninguno: 'No target language',
};

export default function AutomatonDesigner({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PKey | 'custom'>('bug101');
  const [auto, setAuto] = useState<Auto>(PRESETS.bug101.auto);
  const [mode, setMode] = useState<'dfa' | 'nfa'>('dfa');
  const [sym, setSym] = useState<Sym>('1');
  const [sel, setSel] = useState<number | null>(null);
  const [target, setTarget] = useState<TargetKey>('contiene101');
  const [input, setInput] = useState(PRESETS.bug101.input);
  const stepper = useStepper(input.length + 1, { interval: 750, startAtEnd: true });
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; x0: number; y0: number; moved: boolean } | null>(null);
  const [wrapRef, width] = useWidth<HTMLDivElement>(560);
  const narrow = width < 470;
  const R = narrow ? 25 : 19;
  const fs = narrow ? 1.3 : 1;

  const n = auto.pos.length;
  const runs = useMemo(() => runAuto(auto, input), [auto, input]);
  const k = Math.min(stepper.step, input.length);
  const cur = runs[k] ?? 0;
  const prev = k > 0 ? runs[k - 1] : 0;
  const det = useMemo(() => determinism(auto), [auto]);
  const tgt = TARGETS[target];
  const targetTex = en
    ? tgt.tex.replace(' contiene ', ' contains ').replace(' termina en ', ' ends in ').replace(' par o ', ' even or ')
    : tgt.tex;
  const verdict = useMemo(() => (tgt.dfa ? disagreement(auto, tgt.dfa) : undefined), [auto, tgt]);
  const finalAcc = accepts(auto, runs[input.length] ?? 0);

  // al cambiar la cadena, se muestra el resultado final (el reproductor permite rehacer el recorrido)
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(input.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input]);

  const custom = () => setPreset('custom');

  const load = (key: PKey) => {
    const p = PRESETS[key];
    setPreset(key);
    setAuto(p.auto);
    setMode(p.mode);
    setSym(p.mode === 'dfa' && sym === 'ε' ? '1' : sym);
    setSel(null);
    setTarget(p.target);
    setInput(p.input);
  };

  const toggleEdge = (from: number, to: number) => {
    setAuto((a) => {
      const has = a.edges.some((e) => e.from === from && e.to === to && e.sym === sym);
      let edges = a.edges.filter((e) => !(e.from === from && e.to === to && e.sym === sym));
      if (!has) {
        // en un DFA cada (estado, símbolo) tiene un único destino: la nueva transición sustituye a la anterior
        if (mode === 'dfa') edges = edges.filter((e) => !(e.from === from && e.sym === sym));
        edges = [...edges, { from, to, sym }];
      }
      return { ...a, edges };
    });
    custom();
  };

  const removeState = (v: number) => {
    setAuto((a) => {
      const keep = (i: number) => i !== v;
      const idx = (i: number) => (i > v ? i - 1 : i);
      return {
        pos: a.pos.filter((_, i) => keep(i)),
        accept: a.accept.filter((_, i) => keep(i)),
        start: a.start === v ? (a.pos.length > 1 ? 0 : -1) : idx(a.start),
        edges: a.edges.filter((e) => e.from !== v && e.to !== v).map((e) => ({ ...e, from: idx(e.from), to: idx(e.to) })),
      };
    });
    setSel(null);
    custom();
  };

  const clampPt = (p: Pt): Pt => [r2(Math.min(W - R - 4, Math.max(R + 22, p[0]))), r2(Math.min(H - R - 4, Math.max(R + 4, p[1])))];

  const onBgDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.target !== e.currentTarget && !(e.target as Element).hasAttribute('data-bg')) return;
    if (sel !== null) {
      setSel(null);
      return;
    }
    if (n >= MAXN || !svgRef.current) return;
    const p = clampPt(svgPoint(svgRef.current, e.clientX, e.clientY));
    if (auto.pos.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 2.6 * R)) return;
    setAuto((a) => ({ ...a, pos: [...a.pos, p], accept: [...a.accept, false], start: a.start < 0 ? a.pos.length : a.start }));
    custom();
  };

  const onNodeDown = (i: number) => (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!svgRef.current) return;
    const p = svgPoint(svgRef.current, e.clientX, e.clientY);
    drag.current = { i, x0: p[0], y0: p[1], moved: false };
    svgRef.current.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !svgRef.current) return;
    const p = svgPoint(svgRef.current, e.clientX, e.clientY);
    if (!d.moved && Math.hypot(p[0] - d.x0, p[1] - d.y0) < 4) return;
    d.moved = true;
    setAuto((a) => ({ ...a, pos: a.pos.map((q, j) => (j === d.i ? clampPt(p) : q)) }));
  };
  const clickNode = (i: number) => {
    if (sel === null) setSel(i);
    else {
      toggleEdge(sel, i);
      setSel(null);
    }
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) clickNode(d.i);
    else custom();
  };

  /* ---------- dibujo ---------- */
  const center: Pt = n ? [auto.pos.reduce((s, p) => s + p[0], 0) / n, auto.pos.reduce((s, p) => s + p[1], 0) / n] : [W / 2, H / 2];
  const groups = new Map<string, { from: number; to: number; syms: Sym[] }>();
  for (const e of auto.edges) {
    const key = `${e.from}>${e.to}`;
    const g = groups.get(key) ?? { from: e.from, to: e.to, syms: [] };
    if (!g.syms.includes(e.sym)) g.syms.push(e.sym);
    groups.set(key, g);
  }
  const symOrder: Sym[] = ['0', '1', 'ε'];
  const taken = (g: { from: number; to: number; syms: Sym[] }) => {
    if (k === 0) return g.syms.includes('ε') && (cur >> g.from) & 1 && (cur >> g.to) & 1;
    const c = input[k - 1] as Sym;
    if (g.syms.includes(c) && (prev >> g.from) & 1 && (cur >> g.to) & 1) return true;
    return g.syms.includes('ε') && (cur >> g.from) & 1 && (cur >> g.to) & 1;
  };

  const edgeEls = [...groups.values()].map((g) => {
    const p = auto.pos[g.from];
    const q = auto.pos[g.to];
    if (!p || !q) return null;
    const label = [...g.syms].sort((a, b) => symOrder.indexOf(a) - symOrder.indexOf(b)).join(',');
    const hot = taken(g);
    const color = hot ? STEP : 'var(--ink-3)';
    let geo: { d: string; tip: Pt; dir: Pt; lab: Pt };
    if (g.from === g.to) {
      let ang = loopAngle(p, center);
      if (g.from === auto.start && Math.abs(Math.abs(ang) - Math.PI) < 0.1) ang = -Math.PI / 2;
      const lg = loopGeom(p, R, ang);
      geo = { d: lg.d, tip: lg.tip, dir: lg.dir, lab: [lg.label[0], r2(lg.label[1] + 4 * fs)] };
    } else {
      const rev = groups.has(`${g.to}>${g.from}`);
      const eg = edgeGeom(p, q, R + 1, R + 3, rev ? 20 : 0);
      const off = rev ? 9 * fs : 10 * fs;
      geo = { d: eg.d, tip: eg.tip, dir: eg.dir, lab: [r2(eg.mid[0] + eg.normal[0] * off), r2(eg.mid[1] + eg.normal[1] * off + 4 * fs)] };
    }
    return (
      <g key={`${g.from}>${g.to}`}>
        <path d={geo.d} fill="none" stroke={color} strokeWidth={hot ? 3 : 1.7} />
        <polygon points={arrowHead(geo.tip, geo.dir, hot ? 11 : 9)} fill={color} />
        <text
          x={geo.lab[0]}
          y={geo.lab[1]}
          textAnchor="middle"
          style={{ font: `650 ${r2(13 * fs)}px var(--font-mono)`, fill: hot ? 'var(--ink)' : 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 4, cursor: 'pointer' }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            setAuto((a) => ({ ...a, edges: a.edges.filter((e) => !(e.from === g.from && e.to === g.to)) }));
            custom();
          }}
        >
          <title>{en ? `Remove transitions ${qname(auto, g.from)} → ${qname(auto, g.to)}` : `Quitar las transiciones ${qname(auto, g.from)} → ${qname(auto, g.to)}`}</title>
          {label}
        </text>
      </g>
    );
  });

  const nodeEls = auto.pos.map((p, i) => {
    const on = (cur >> i) & 1;
    const isSel = sel === i;
    return (
      <g
        key={`n${i}`}
        onPointerDown={onNodeDown(i)}
        style={{ cursor: 'pointer' }}
        tabIndex={0}
        role="button"
        aria-label={en
          ? `state ${qname(auto, i)}${auto.accept[i] ? ', accepting' : ''}${on ? ', active' : ''}`
          : `estado ${qname(auto, i)}${auto.accept[i] ? ', de aceptación' : ''}${on ? ', activo' : ''}`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            clickNode(i);
          }
        }}
      >
        <circle cx={p[0]} cy={p[1]} r={R} fill={on ? ACTIVE : 'var(--viz-surface)'} fillOpacity={on ? 0.28 : 1} stroke={isSel ? 'var(--accent)' : on ? ACTIVE : 'var(--ink-2)'} strokeWidth={isSel ? 3.5 : on ? 2.8 : 1.8} />
        {auto.accept[i] && <circle cx={p[0]} cy={p[1]} r={R - 4.5} fill="none" stroke={on ? ACTIVE : 'var(--ink-2)'} strokeWidth={1.6} />}
        <text x={p[0]} y={r2(p[1] + 4.6 * fs)} textAnchor="middle" style={{ font: `650 ${r2(13.5 * fs)}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
          {qname(auto, i)}
        </text>
      </g>
    );
  });

  const startEl = (() => {
    const p = auto.pos[auto.start];
    if (!p) return null;
    const tip: Pt = [r2(p[0] - R - 2), p[1]];
    return (
      <g style={{ pointerEvents: 'none' }}>
        <line x1={r2(tip[0] - 26)} y1={p[1]} x2={tip[0]} y2={p[1]} stroke="var(--ink-2)" strokeWidth={1.8} />
        <polygon points={arrowHead(tip, [1, 0], 9)} fill="var(--ink-2)" />
      </g>
    );
  })();

  const setName = (m: number) => (m === 0 ? '∅' : `{${bitsOf(m).map((i) => qname(auto, i)).join(', ')}}`);

  /* ---------- lecturas ---------- */
  const issues = en ? det.issues.map((issue) => {
    if (issue === 'tiene transiciones ε') return 'has ε transitions';
    const match = /^(.*) tiene (\d+) transiciones con (.*)$/.exec(issue);
    return match ? `${match[1]} has ${match[2]} transitions for ${match[3]}` : issue;
  }) : det.issues;
  const typeText = det.det
    ? det.complete
      ? (en ? 'Complete DFA' : 'DFA completo')
      : (en ? 'Partial DFA: missing transitions lead to an implicit sink' : 'DFA parcial: lo que falta va a un sumidero implícito')
    : `NFA (${issues.slice(0, 2).join('; ')}${issues.length > 2 ? '…' : ''})`;

  const verdictEl = (() => {
    if (!tgt.dfa || verdict === undefined) return null;
    if (verdict && 'error' in verdict) return <Callout tone="warn">{en ? 'Set an initial state.' : verdict.error}</Callout>;
    if (verdict === null)
      return (
        <Callout tone="good">
          <RichText text={en
            ? `Your automaton recognizes exactly $L = ${targetTex}$. This is not sampling: all reachable pairs (active set, state of $L$) have been explored.`
            : `Tu autómata reconoce exactamente $L = ${targetTex}$. No es un muestreo: se han recorrido todos los pares (conjunto activo, estado de $L$) alcanzables.`} />
        </Callout>
      );
    const w = verdict.w;
    const shown = w === '' ? (en ? 'ε (the empty string)' : 'ε (la cadena vacía)') : `«${w}»`;
    return (
      <Callout tone="warn">
        <RichText
          text={en
            ? `Shortest counterexample: ${shown}. Your automaton ${verdict.autoAccepts ? 'accepts' : 'rejects'} it, but it ${verdict.autoAccepts ? 'does not belong' : 'belongs'} to $L = ${targetTex}$.`
            : `Cadena más corta en la que te equivocas: ${shown}. Tu autómata la ${verdict.autoAccepts ? 'acepta' : 'rechaza'}, pero ${verdict.autoAccepts ? 'no pertenece' : 'pertenece'} a $L = ${targetTex}$.`}
        />
        <div style={{ marginTop: '0.4rem' }}>
          <Button
            onClick={() => {
              setInput(w);
              stepper.setStep(0);
            }}
          >
            {en ? 'Run it step by step' : 'Ejecutarla paso a paso'}
          </Button>
        </div>
      </Callout>
    );
  })();

  const tape = (
    <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', alignItems: 'center', minWidth: 0 }} aria-label={en ? 'Input tape' : 'Cinta de entrada'}>
      {input.length === 0 && <span style={{ font: '0.85rem var(--font-sans)', color: 'var(--ink-3)' }}>{en ? 'empty string ε' : 'cadena vacía ε'}</span>}
      {[...input].map((c, i) => {
        const done = i < k;
        const next = i === k;
        return (
          <span
            key={i}
            style={{
              width: 24,
              height: 28,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 5,
              font: '650 0.95rem var(--font-mono)',
              border: next ? `2px solid ${STEP}` : '1px solid var(--line)',
              background: done ? 'var(--accent-soft)' : 'var(--viz-surface)',
              color: done ? 'var(--ink)' : 'var(--ink-2)',
            }}
          >
            {c}
          </span>
        );
      })}
    </div>
  );

  return (
    <Widget
      locale={locale}
      onReset={() => load('bug101')}
      hint={en ? 'Click the background to create a state. Click a state and then another state (or itself) to add or remove a transition with the selected symbol. Click an edge label to remove those transitions.' : 'Pulsa el fondo para crear un estado. Pulsa un estado y después otro (o el mismo) para poner o quitar la transición con el símbolo elegido. Pulsa una etiqueta para borrar esas transiciones.'}
      controls={
        <>
          <Select
            label={en ? 'Starting automaton' : 'Autómata de partida'}
            value={preset}
            options={[...(Object.keys(PRESETS) as PKey[]).map((key) => ({ value: key, label: en ? ENGLISH_PRESETS[key] : PRESETS[key].label })), ...(preset === 'custom' ? [{ value: 'custom' as const, label: en ? 'Your modified automaton' : 'Modificado por ti' }] : [])]}
            onChange={(key) => key !== 'custom' && load(key)}
          />
          <Segmented
            label={en ? 'Type' : 'Tipo'}
            value={mode}
            options={[
              { value: 'dfa', label: 'DFA' },
              { value: 'nfa', label: 'NFA' },
            ]}
            onChange={(m) => {
              setMode(m);
              if (m === 'dfa' && sym === 'ε') setSym('0');
            }}
          />
          <Segmented
            label={en ? 'Symbol for the next transition' : 'Símbolo de la próxima transición'}
            value={sym}
            options={(mode === 'dfa' ? ['0', '1'] : ['0', '1', 'ε']).map((s) => ({ value: s as Sym, label: s }))}
            onChange={setSym}
          />
          {sel !== null && (
            <ControlGroup title={`${en ? 'State' : 'Estado'} ${qname(auto, sel)}`}>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <Button
                  onClick={() => {
                    setAuto((a) => ({ ...a, accept: a.accept.map((f, i) => (i === sel ? !f : f)) }));
                    custom();
                  }}
                >
                  {auto.accept[sel] ? (en ? 'Remove accepting status' : 'Quitar aceptación') : (en ? 'Make accepting' : 'Hacer de aceptación')}
                </Button>
                <Button
                  onClick={() => {
                    setAuto((a) => ({ ...a, start: sel }));
                    custom();
                  }}
                  disabled={auto.start === sel}
                >
                  {en ? 'Make initial' : 'Hacer inicial'}
                </Button>
                <Button onClick={() => removeState(sel)}>{en ? 'Delete' : 'Borrar'}</Button>
              </div>
            </ControlGroup>
          )}
          <ControlGroup title={en ? 'Input string' : 'Cadena de entrada'}>
            <input
              type="text"
              inputMode="numeric"
              value={input}
              aria-label={en ? 'Input string over 0 and 1' : 'Cadena de entrada sobre 0 y 1'}
              placeholder={en ? 'empty' : 'vacía'}
              onChange={(e) => setInput(e.target.value.replace(/[^01]/g, '').slice(0, MAXLEN))}
              style={{ width: '100%', boxSizing: 'border-box', padding: '0.35rem 0.5rem', font: '0.95rem var(--font-mono)', border: '1px solid var(--line)', borderRadius: 6, background: 'var(--viz-surface)', color: 'var(--ink)' }}
            />
          </ControlGroup>
          <Select
            label={en ? 'Target language L' : 'Lenguaje objetivo L'}
            value={target}
            options={(Object.keys(TARGETS) as TargetKey[]).map((key) => ({ value: key, label: en ? ENGLISH_TARGETS[key] : TARGETS[key].label }))}
            onChange={setTarget}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Automaton type' : 'Tipo de autómata'} value={typeText} />
          <Readout label={en ? `Active after reading «${input.slice(0, k) || 'ε'}»` : `Activos tras leer «${input.slice(0, k) || 'ε'}»`} value={setName(cur)} emphasis />
          <Readout label={en ? 'Number of active states' : 'Número de estados activos'} value={String(bitsOf(cur).length)} />
          <Readout label={en ? `Verdict on «${input || 'ε'}»` : `Veredicto sobre «${input || 'ε'}»`} value={en ? (finalAcc ? 'accepts' : 'rejects') : (finalAcc ? 'acepta' : 'rechaza')} emphasis={k === input.length} />
          {verdictEl}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          style={{ display: 'block', maxHeight: 360, touchAction: 'none', userSelect: 'none', background: 'var(--viz-surface)', borderRadius: 8, border: '1px solid var(--line)' }}
          onPointerDown={onBgDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => (drag.current = null)}
          role="img"
          aria-label={en ? 'Editable state diagram' : 'Diagrama de estados editable'}
        >
          <rect data-bg="1" x={0} y={0} width={W} height={H} fill="transparent" />
          {edgeEls}
          {startEl}
          {nodeEls}
          {n === 0 && (
            <text x={W / 2} y={H / 2} textAnchor="middle" style={{ font: '14px var(--font-sans)', fill: 'var(--ink-3)', pointerEvents: 'none' }}>
              {en ? 'Click here to create states' : 'Pulsa aquí para crear estados'}
            </text>
          )}
        </svg>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.5rem', marginTop: '0.5rem' }}>
          {tape}
          <Player locale={locale} stepper={stepper} label={(s) => `${Math.min(s, input.length)} / ${input.length} ${en ? 'symbols' : 'símbolos'}`} />
          <Legend
            items={[
              { label: en ? 'active state' : 'estado activo', color: ACTIVE, kind: 'dot' },
              { label: en ? 'transition just used' : 'transición recién usada', color: STEP, kind: 'arrow' },
              { label: en ? 'double circle: accepting; incoming arrow: initial' : 'doble círculo: aceptación; flecha libre: inicial', color: 'var(--ink-2)', kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
