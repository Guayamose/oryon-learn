import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, useWidth, rng } from '@/widgets/kit';
import { clamp, num, px, signed } from './lib';

/*
  Interactivo 3 de m07-l06: «Mentir no compensa».
  Pregunta: si te pagan según lo bien que predices, ¿conviene declarar tu probabilidad verdadera?
  Conoces p = P(Y = 1) y eliges qué q declarar. Se dibuja la pérdida esperada de tres reglas: logarítmica,
  de Brier y lineal (la probabilidad que asignaste a lo ocurrido, 1 − q(y)). Con las dos primeras el mínimo está en
  q = p; con la lineal la pérdida es lineal en q y compensa exagerar hasta 0 o 1. Un botón juega 200 rondas de verdad.
*/

type RuleKey = 'log' | 'brier' | 'lin';
const RULES: { key: RuleKey; name: string; short: string; color: string; ymax: number }[] = [
  { key: 'log', name: 'Logarítmica', short: '−ln q(y)', color: 'var(--viz-1)', ymax: 2.5 },
  { key: 'brier', name: 'Brier', short: '(q − 1[y=1])²', color: 'var(--viz-3)', ymax: 1 },
  { key: 'lin', name: 'Lineal', short: '1 − q(y)', color: 'var(--viz-2)', ymax: 1 },
];
const N_ROUNDS = 200;

/** Pérdida de una regla al declarar q cuando ocurre y ∈ {0, 1}. */
function lossOf(rule: RuleKey, q: number, y: 0 | 1): number {
  const qy = y === 1 ? q : 1 - q;
  if (rule === 'log') return -Math.log(Math.max(qy, 1e-12));
  if (rule === 'brier') return (q - y) ** 2;
  return 1 - qy;
}
/** Pérdida esperada bajo p. */
function expLoss(rule: RuleKey, p: number, q: number): number {
  return p * lossOf(rule, q, 1) + (1 - p) * lossOf(rule, q, 0);
}
function argmin(rule: RuleKey, p: number): number {
  if (rule === 'lin') return p > 0.5 ? 1 : p < 0.5 ? 0 : 0.5;
  return p;
}

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

export default function ProperScoringGame({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const ruleName = (key: RuleKey) => en ? ({ log: 'Logarithmic', brier: 'Brier', lin: 'Linear' } as const)[key] : RULES.find((r) => r.key === key)!.name;
  const [p, setP] = useState(0.7);
  const [q, setQ] = useState(0.95);
  const [seed, setSeed] = useState(0);
  const [played, setPlayed] = useState(false);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const drag = useRef<{ el: SVGSVGElement } | null>(null);

  const cols = w >= 520 ? 3 : 1;
  const gap = 10;
  const pw = cols === 3 ? Math.floor((w - 2 * gap) / 3) : w;
  const ph = cols === 3 ? 300 : 170;
  const m = { l: 34, r: 12, t: 24, b: 34 };

  const outcomes = useMemo(() => {
    const r = rng(1000 + seed * 31);
    return Array.from({ length: N_ROUNDS }, () => (r.uniform() < p ? 1 : 0)) as (0 | 1)[];
  }, [seed, p]);
  const ones = outcomes.reduce<number>((s, y) => s + y, 0);
  const realized = (rule: RuleKey, qq: number) => outcomes.reduce<number>((s, y) => s + lossOf(rule, qq, y), 0) / N_ROUNDS;

  const setQc = (v: number) => {
    setQ(Math.round(clamp(v, 0.01, 0.99) * 100) / 100);
    setPlayed(false);
  };
  const qFromPointer = (e: PointerEvent<SVGElement>, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect();
    return (e.clientX - r.left - m.l) / (pw - m.l - m.r);
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const st = e.shiftKey ? 0.01 : 0.05;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      setQc(q + st);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      setQc(q - st);
    }
  };

  const X = (v: number) => m.l + v * (pw - m.l - m.r);
  const info = RULES.map((r) => {
    const mine = expLoss(r.key, p, q);
    const honest = expLoss(r.key, p, p);
    const best = argmin(r.key, p);
    return { ...r, mine, honest, best, gain: honest - mine };
  });

  const note = (() => {
    const lin = info[2];
    const lg = info[0];
    const br = info[1];
    if (Math.abs(q - p) < 0.005) return { tone: 'good' as const, text: en ? 'You report the truth: expected loss for all three rules is at the honest point. For logarithmic and Brier scores it is the minimum; for the linear score it is not.' : 'Declaras la verdad: la pérdida esperada de las tres reglas es la de su punto honesto. Para las reglas logarítmica y de Brier, ese es el mínimo; para la lineal, no.' };
    if (lin.gain > 0.0005 && lg.gain < 0 && br.gain < 0)
      return {
        tone: 'warn' as const,
        text: en ? `With $q = ${num(q, 2)}$ you gain ${num(lin.gain, 3)} under the linear rule (exaggeration pays), but lose ${num(-lg.gain, 3)} nats under logarithmic and ${num(-br.gain, 3)} under Brier. Only the latter two are proper.` : `Con $q = ${num(q, 2)}$ ganas ${num(lin.gain, 3)} en la regla lineal (te conviene exagerar), pero pierdes ${num(-lg.gain, 3)} nats en la logarítmica y ${num(-br.gain, 3)} en la de Brier. Solo las dos últimas son propias.`,
      };
    return { tone: 'info' as const, text: en ? `Misreporting costs ${num(-lg.gain, 3)} nats under the logarithmic rule (exactly $\\KL(\\mathrm{Bern}(p)\\,\\|\\,\\mathrm{Bern}(q))$) and ${num(-br.gain, 3)} under Brier ($(p-q)^2$). At this point the linear rule ${lin.gain > 0 ? 'rewards you' : 'does not reward you'}.` : `Mentir te cuesta ${num(-lg.gain, 3)} nats en la regla logarítmica (es exactamente $\\KL(\\mathrm{Bern}(p)\\,\\|\\,\\mathrm{Bern}(q))$) y ${num(-br.gain, 3)} en la de Brier ($(p-q)^2$). La lineal, en este punto, ${lin.gain > 0 ? 'te premia' : 'no te premia'}.` };
  })();

  return (
    <Widget locale={locale}
      onReset={() => {
        setP(0.7);
        setQ(0.95);
        setSeed(0);
        setPlayed(false);
      }}
      hint={en ? 'Set $p$, drag the vertical line (or use arrow keys) to report $q$, and see which rule rewards misreporting. Then play 200 rounds.' : 'Fija $p$, arrastra la línea vertical (o usa las flechas) para declarar $q$, y mira cuál de las tres reglas te deja ganar mintiendo. Después juega 200 rondas.'}
      controls={
        <>
          <Slider label={en ? 'True probability $p$' : 'Probabilidad verdadera $p$'} value={p} min={0.05} max={0.95} step={0.01} onChange={(v) => { setP(v); setPlayed(false); }} color="var(--viz-1)" />
          <Slider label={en ? 'Reported probability $q$' : 'Probabilidad declarada $q$'} value={q} min={0.01} max={0.99} step={0.01} onChange={setQc} color="var(--viz-5)" />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setQc(p)}>{en ? 'Report truth' : 'Decir la verdad'}</Button>
            <Button onClick={() => setQc(p > 0.5 ? 0.99 : 0.01)}>{en ? 'Exaggerate to the extreme' : 'Exagerar al extremo'}</Button>
            <Button
              variant="primary"
              onClick={() => {
                setSeed((s) => s + 1);
                setPlayed(true);
              }}
            >
              {en ? 'Play 200 rounds' : 'Jugar 200 rondas'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          {info.map((r) => (
            <Readout key={r.key} label={en ? `${ruleName(r.key)}: your $q$ / truth` : `${r.name}: tu $q$ / verdad`} value={`${num(r.mine, 3)} / ${num(r.honest, 3)}`} color={r.color} emphasis={r.key === 'log'} />
          ))}
          {played && (
            <>
              <Readout label={en ? 'Rounds with $Y=1$' : 'Rondas con $Y=1$'} value={`${ones} ${en ? 'of' : 'de'} ${N_ROUNDS}`} />
              {RULES.map((r) => (
                <Readout key={r.key} label={en ? `${ruleName(r.key)}, realized mean` : `${r.name}, media real`} value={`${num(realized(r.key, q), 3)} / ${num(realized(r.key, p), 3)}`} color={r.color} />
              ))}
            </>
          )}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: cols === 3 ? 'repeat(3, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap }}>
          {info.map((r) => {
            const Y = (v: number) => m.t + (1 - Math.min(v, r.ymax) / r.ymax) * (ph - m.t - m.b);
            let d = '';
            for (let i = 0; i <= 100; i++) {
              const qq = Math.min(0.995, Math.max(0.005, i / 100));
              d += `${i === 0 ? 'M' : 'L'}${px(X(qq))},${px(Y(expLoss(r.key, p, qq)))}`;
            }
            const yticks = r.ymax === 2.5 ? [0, 1, 2] : [0, 0.5, 1];
            return (
              <svg
                key={r.key}
                width={pw}
                height={ph}
                tabIndex={0}
                role="slider"
                aria-label={en ? `Reported probability q, ${ruleName(r.key)} rule` : `Probabilidad declarada q, regla ${r.name}`}
                aria-valuemin={0.01}
                aria-valuemax={0.99}
                aria-valuenow={q}
                onKeyDown={onKey}
                style={{ display: 'block', touchAction: 'none', maxWidth: '100%', outline: 'none', cursor: 'ew-resize' }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = { el: e.currentTarget };
                  setQc(qFromPointer(e, e.currentTarget));
                }}
                onPointerMove={(e) => {
                  if (drag.current) setQc(qFromPointer(e, drag.current.el));
                }}
                onPointerUp={() => {
                  drag.current = null;
                }}
                onPointerCancel={() => {
                  drag.current = null;
                }}
              >
                <text x={m.l} y={13} style={{ ...txt, fontSize: 12, fontWeight: 700, fill: 'var(--ink)' }}>
                  {ruleName(r.key)}
                </text>
                <text x={pw - m.r} y={13} textAnchor="end" style={txt}>
                  {r.short}
                </text>
                {yticks.map((v) => (
                  <g key={v}>
                    <line x1={m.l} x2={pw - m.r} y1={px(Y(v))} y2={px(Y(v))} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={v === 0 ? 1.5 : 1} />
                    <text x={m.l - 5} y={px(Y(v))} textAnchor="end" dominantBaseline="middle" style={txt}>
                      {num(v, v % 1 === 0 ? 0 : 1)}
                    </text>
                  </g>
                ))}
                {[0, 0.5, 1].map((v) => (
                  <text key={v} x={px(X(v))} y={ph - 18} textAnchor="middle" style={txt}>
                    {num(v, v % 1 === 0 ? 0 : 1)}
                  </text>
                ))}
                <text x={px(X(0.5))} y={ph - 4} textAnchor="middle" style={{ ...txt, fontStyle: 'italic' }}>
                  {en ? 'reported probability q' : 'probabilidad declarada q'}
                </text>
                {/* p verdadero */}
                <line x1={px(X(p))} x2={px(X(p))} y1={m.t} y2={ph - m.b} stroke="var(--viz-1)" strokeWidth={1} strokeDasharray="3 3" opacity={0.8} />
                <path d={d} fill="none" stroke={r.color} strokeWidth={2.75} strokeLinejoin="round" />
                {/* óptimo */}
                <polygon
                  points={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
                    .map((k) => {
                      const ang = (Math.PI * k) / 5 - Math.PI / 2;
                      const rad = k % 2 === 0 ? 6 : 2.6;
                      return `${px(X(r.best) + rad * Math.cos(ang))},${px(Y(expLoss(r.key, p, r.best)) + rad * Math.sin(ang))}`;
                    })
                    .join(' ')}
                  fill="var(--ink)"
                />
                {/* mi q */}
                <line x1={px(X(q))} x2={px(X(q))} y1={m.t} y2={ph - m.b} stroke="var(--viz-5)" strokeWidth={2} />
                <circle cx={px(X(q))} cy={px(Y(r.mine))} r={5} fill="var(--viz-surface)" stroke="var(--viz-5)" strokeWidth={2.25} />
              </svg>
            );
          })}
        </div>
        <ul style={{ display: 'flex', gap: '1.1rem', flexWrap: 'wrap', margin: '0.35rem 0 0 0.25rem', padding: 0, listStyle: 'none', font: '400 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
          <li>
            <span style={{ display: 'inline-block', width: 14, height: 0, borderTop: '2px dashed var(--viz-1)', marginRight: 6, verticalAlign: 'middle' }} aria-hidden="true" />
            <RichText text={en ? 'true $p$' : '$p$ verdadero'} />
          </li>
          <li>
            <span style={{ display: 'inline-block', width: 3, height: 12, background: 'var(--viz-5)', marginRight: 6, verticalAlign: 'middle' }} aria-hidden="true" />
            <RichText text={en ? 'reported $q$' : '$q$ declarado'} />
          </li>
          <li>
            <RichText text={en ? '★ best possible $q$' : '★ mejor $q$ posible'} />
          </li>
          <li>{en ? 'vertical axis: expected loss (lower is better)' : 'eje vertical: pérdida esperada (menos es mejor)'}</li>
        </ul>
      </div>
    </Widget>
  );
}
