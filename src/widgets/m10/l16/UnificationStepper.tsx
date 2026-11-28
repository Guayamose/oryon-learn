import { useEffect, useMemo, useState } from 'react';
import { Widget, Player, useStepper, Readout, Callout, Toggle, Select, useNarrow, useWidth, r2, VIZ } from '@/widgets/kit';
import { parseTerm, mmTrace, show, layoutTerm, deepestAt, samePath, isPrefix, unroll, termSize, isVar, varsOf, type Term, type TreeNode, type MMStep } from './lib';

/*
  Interactivo 2 de m10-l16: unificación paso a paso (Martelli-Montanari).
  Pregunta: ¿cómo se encuentra el unificador más general y qué protege la comprobación de ocurrencia?
  mmTrace (lib.ts) aplica las reglas a la primera ecuación del sistema; cada ecuación guarda su posición en los
  términos de partida, y los árboles resaltan esa posición. El árbol inferior es la instancia común sσ.
*/

type PresetKey = 'enunciado' | 'cadena' | 'ocurrencia' | 'compartida' | 'conflicto' | 'exponencial';
const PRESETS: Record<PresetKey, { label: string; s: string; t: string }> = {
  enunciado: { label: 'f(X, g(Y)) y f(h(Z), g(X))', s: 'f(X, g(Y))', t: 'f(h(Z), g(X))' },
  cadena: { label: 'Cadena de variables', s: 'p(X, Y, Z, a)', t: 'p(Y, Z, W, W)' },
  ocurrencia: { label: 'X y f(X)', s: 'X', t: 'f(X)' },
  compartida: { label: 'p(X, X) y p(Y, f(Y))', s: 'p(X, X)', t: 'p(Y, f(Y))' },
  conflicto: { label: 'Conflicto de símbolos', s: 'q(a, g(X), X)', t: 'q(Y, g(h(Y)), b)' },
  exponencial: { label: 'Crecimiento exponencial', s: 'p(X1, X2, X3, X4)', t: 'p(f(X0, X0), f(X1, X1), f(X2, X2), f(X3, X3))' },
};

const RULE_COLOR: Record<string, string> = {
  'eliminar trivial': VIZ(4),
  descomponer: VIZ(1),
  orientar: VIZ(7),
  'eliminar variable': VIZ(3),
  conflicto: VIZ(8),
  ocurrencia: VIZ(8),
  'ligadura cíclica': VIZ(2),
  inicio: 'var(--ink-3)',
  fin: 'var(--ink-3)',
};

function dagSize(t: Term, seen = new Set<string>()): number {
  const k = show(t);
  if (seen.has(k)) return 0;
  seen.add(k);
  return 1 + (isVar(t) ? 0 : t.a.reduce((s, x) => s + dagSize(x, seen), 0));
}

function TermTree({ t, width, highlight, color, title, maxHeight = 190, locale = 'es' }: { t: Term; width: number; highlight: number[] | null; color: string; title: string; maxHeight?: number; locale?: 'es' | 'en' }) {
  const { root, leaves, depth } = layoutTerm(t);
  const narrow = width < 330;
  const dx = Math.min(54, (width - 24) / leaves);
  const dy = Math.min(42, (maxHeight - 34) / Math.max(1, depth));
  const H = 30 + depth * dy + 14;
  const fs = Math.max(8, Math.min(narrow ? 11 : 12.5, dx * 0.42 + 3));
  const tiny = dx < 18; // demasiados nodos: puntos sin etiqueta
  const off = (width - dx * leaves) / 2 + dx / 2;
  const X = (n: TreeNode) => r2(off + n.x * dx);
  const Y = (n: TreeNode) => r2(18 + n.depth * dy);
  const nodes: TreeNode[] = [];
  const walk = (n: TreeNode) => {
    nodes.push(n);
    n.children.forEach(walk);
  };
  walk(root);
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2, fontFamily: 'var(--font-mono)', overflowWrap: 'anywhere' }}>{title}</div>
      <svg width={width} height={r2(H)} viewBox={`0 0 ${r2(width)} ${r2(H)}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={locale === 'en' ? `Tree of term ${show(t)}` : `Árbol del término ${show(t)}`}>
        {nodes.flatMap((n) =>
          n.children.map((c, i) => (
            <line key={`${n.path.join('.')}-${i}`} x1={X(n)} y1={Y(n)} x2={X(c)} y2={Y(c)} stroke={highlight && isPrefix(highlight, c.path) ? color : 'var(--ink-3)'} strokeWidth={highlight && isPrefix(highlight, c.path) ? 2 : 1} opacity={0.8} />
          )),
        )}
        {nodes.map((n) => {
          const hi = highlight && isPrefix(highlight, n.path);
          const top = highlight && samePath(highlight, n.path);
          return (
            <g key={n.path.join('.') || 'r'}>
              <circle cx={X(n)} cy={Y(n)} r={tiny ? r2(Math.max(2, dx * 0.32)) : r2(fs * 0.95)} fill={hi ? `color-mix(in srgb, ${color} ${top ? 40 : 20}%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={n.isVar ? VIZ(2) : hi ? color : 'var(--ink-3)'} strokeWidth={n.isVar ? 1.8 : top ? 2.2 : 1} />
              {!tiny && (<text x={X(n)} y={r2(Y(n) + fs * 0.36)} textAnchor="middle" fontSize={fs} fontFamily="var(--font-mono)" fill={n.isVar ? VIZ(2) : 'var(--ink)'} fontWeight={n.isVar ? 700 : 500}>
                {n.label}
              </text>)}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function UnificationStepper({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const rulesEn: Record<string, string> = { 'eliminar trivial': 'delete trivial', descomponer: 'decompose', orientar: 'orient', 'eliminar variable': 'eliminate variable', conflicto: 'conflict', ocurrencia: 'occurs check', 'ligadura cíclica': 'cyclic binding', inicio: 'start', fin: 'end' };
  const presetsEn: Record<PresetKey, string> = { enunciado: 'f(X, g(Y)) and f(h(Z), g(X))', cadena: 'Variable chain', ocurrencia: 'X and f(X)', compartida: 'p(X, X) and p(Y, f(Y))', conflicto: 'Symbol conflict', exponencial: 'Exponential growth' };
  const [preset, setPreset] = useState<PresetKey>('enunciado');
  const [sTxt, setS] = useState(PRESETS.enunciado.s);
  const [tTxt, setT] = useState(PRESETS.enunciado.t);
  const [occ, setOcc] = useState(true);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);

  const parsed = useMemo(() => {
    try {
      return { s: parseTerm(sTxt), t: parseTerm(tTxt), err: null as string | null };
    } catch (e) {
      return { s: null, t: null, err: (e as Error).message };
    }
  }, [sTxt, tTxt]);
  const steps: MMStep[] = useMemo(() => (parsed.s && parsed.t ? mmTrace(parsed.s, parsed.t, occ, 60, locale) : []), [parsed, occ, locale]);
  const stepper = useStepper(Math.max(1, steps.length), { interval: 1100 });
  const { setStep, setPlaying } = stepper;
  useEffect(() => {
    setPlaying(false);
    setStep(Math.max(0, steps.length - 1));
  }, [steps, setStep, setPlaying]);

  const choose = (k: PresetKey) => {
    setPreset(k);
    setS(PRESETS[k].s);
    setT(PRESETS[k].t);
  };
  const reset = () => {
    choose('enunciado');
    setOcc(true);
  };

  const st = steps[Math.min(stepper.step, steps.length - 1)];
  const last = steps[steps.length - 1];
  const half = narrow ? width : (width - 16) / 2;
  const focusS = st?.focus && parsed.s ? deepestAt(parsed.s, st.focus.path) : null;
  const focusT = st?.focus && parsed.t ? deepestAt(parsed.t, st.focus.path) : null;
  const ruleColor = st ? RULE_COLOR[st.rule] : VIZ(1);

  // instancia común: s con la sustitución final (si hay ligaduras cíclicas, desplegadas)
  let common: Term | null = null;
  if (parsed.s && last && last.status !== 'fallo') {
    const sig = new Map(last.sigma);
    const cyc = new Set(last.sigma.filter(([v, u]) => varsOf(u).includes(v)).map(([v]) => v));
    const subst = (u: Term, d: number): Term => {
      if (isVar(u)) {
        if (!sig.has(u)) return u;
        const b = sig.get(u)!;
        if (cyc.has(u)) return unroll(u, b, 4);
        return d > 50 ? '…' : subst(b, d + 1);
      }
      return { f: u.f, a: u.a.map((x) => subst(x, d)) };
    };
    common = subst(parsed.s, 0);
  }

  const inputStyle = { fontFamily: 'var(--font-mono)', fontSize: narrow ? 12.5 : 13.5, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--viz-grid)', background: 'var(--viz-surface)', color: 'var(--ink)', minWidth: 0, width: '100%' } as const;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Enter two terms (variables in uppercase) or choose an example, and step through the rules. Disable the occurs check with X and f(X).' : 'Escribe dos términos (variables en mayúscula) o elige un ejemplo, y recorre las reglas. Desactiva la comprobación de ocurrencia con X y f(X).'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${Math.min(s, steps.length - 1)} / ${Math.max(0, steps.length - 1)}`} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'center' }}>
            <Select label={en ? 'Example' : 'Ejemplo'} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? presetsEn[k] : PRESETS[k].label }))} onChange={choose} />
            <Toggle label={en ? 'Occurs check' : 'Comprobación de ocurrencia'} checked={occ} onChange={setOcc} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Rule' : 'Regla'} value={st ? (en ? rulesEn[st.rule] : st.rule) : '·'} color={ruleColor} emphasis />
          <Readout label={en ? 'Bindings in σ' : 'Ligaduras en σ'} value={st ? `${st.sigma.length}` : '0'} />
          <Readout label={en ? 'Common instance: tree · distinct subterms' : 'Instancia común: árbol · subtérminos distintos'} value={!common ? (en ? 'none' : 'no existe') : last?.status === 'sin terminar' ? (en ? 'infinite (cyclic)' : 'infinita (cíclica)') : `${termSize(common)} · ${dagSize(common)}`} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'grid', gap: 10 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
          <label style={{ display: 'grid', gap: 2, minWidth: 0, font: '12px var(--font-sans)', color: 'var(--ink-2)' }}>
            {en ? 'term s' : 'término s'}
            <input value={sTxt} spellCheck={false} onChange={(e) => setS(e.target.value)} style={inputStyle} aria-label={en ? 'First term' : 'Primer término'} />
          </label>
          <label style={{ display: 'grid', gap: 2, minWidth: 0, font: '12px var(--font-sans)', color: 'var(--ink-2)' }}>
            {en ? 'term t' : 'término t'}
            <input value={tTxt} spellCheck={false} onChange={(e) => setT(e.target.value)} style={inputStyle} aria-label={en ? 'Second term' : 'Segundo término'} />
          </label>
        </div>
        {parsed.err ? (
          <Callout tone="warn">{en ? 'Could not parse the term; check its syntax.' : `No se puede leer: ${parsed.err}`}</Callout>
        ) : (
          st && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16 }}>
                <TermTree locale={locale} t={parsed.s!} width={half} highlight={focusS} color={ruleColor} title={`s = ${show(parsed.s!)}`} maxHeight={narrow ? 150 : 170} />
                <TermTree locale={locale} t={parsed.t!} width={half} highlight={focusT} color={ruleColor} title={`t = ${show(parsed.t!)}`} maxHeight={narrow ? 150 : 170} />
              </div>
              <Callout tone={st.status === 'fallo' || st.status === 'sin terminar' ? 'warn' : st.status === 'éxito' ? 'good' : 'info'}>
                <span style={{ fontWeight: 600, color: ruleColor }}>{en ? rulesEn[st.rule] : st.rule}. </span>
                {st.text}
              </Callout>
              <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12, font: `${narrow ? 12 : 13}px var(--font-mono)` }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 3 }}>{en ? 'Pending equations E' : 'Ecuaciones pendientes E'}</div>
                  {st.eqs.length === 0 && <div style={{ color: 'var(--ink-3)' }}>∅</div>}
                  {st.eqs.map((e, i) => (
                    <div key={i} style={{ overflowWrap: 'anywhere', color: i === 0 ? 'var(--ink)' : 'var(--ink-2)', fontWeight: i === 0 ? 600 : 400 }}>
                      {show(e.l)} ≐ {show(e.r)}
                    </div>
                  ))}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 3 }}>{en ? 'Solved substitution σ' : 'Sustitución resuelta σ'}</div>
                  {st.sigma.length === 0 && <div style={{ color: 'var(--ink-3)' }}>{'{ }'}</div>}
                  {st.sigma.map(([v, u]) => (
                    <div key={v} style={{ overflowWrap: 'anywhere' }}>
                      <span style={{ color: VIZ(2), fontWeight: 700 }}>{v}</span> ↦ {show(u)}
                    </div>
                  ))}
                </div>
              </div>
              {common && stepper.step >= steps.length - 1 && (
                <div>
                  <TermTree locale={locale} t={common} width={width} highlight={null} color={VIZ(5)} title={`sσ = tσ = ${show(common).length > 90 ? show(common).slice(0, 90) + '…' : show(common)}`} maxHeight={narrow ? 170 : 210} />
                </div>
              )}
              {last && last !== st && <div style={{ font: '12px var(--font-sans)', color: 'var(--ink-3)' }}>{en ? 'Final result: ' : 'Resultado final: '}{last.status === 'éxito' ? (en ? 'a most general unifier exists' : 'hay unificador más general') : last.status === 'fallo' ? (en ? 'not unifiable' : 'no unificables') : (en ? 'no finite unifier' : 'sin unificador finito')}.</div>}
            </>
          )
        )}
      </div>
    </Widget>
  );
}
