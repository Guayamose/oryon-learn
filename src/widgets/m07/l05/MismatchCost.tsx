import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Widget, Select, Readout, Callout, RichText, useWidth, useNarrow } from '@/widgets/kit';
import { crossBits, entBits, klBits, log2, num, px, setMass } from './lib';

/*
  Interactivo 3 de m07-l05: «Pagar por el modelo equivocado».
  Pregunta: si los datos vienen de p pero el código se diseñó para q (longitudes −log q), ¿cuántos bits de más se pagan?
  Arriba, dos histogramas editables de 4 símbolos (p azul, q naranja) con la longitud ideal −log2 q de cada símbolo.
  Debajo, la longitud media H(p, q) como barra apilada: entropía H(p) (lo que costaría el modelo correcto) más D(p‖q)
  (el exceso). Con q = p la barra roja desaparece; con q casi nula en un símbolo frecuente se dispara.
  Se muestra también el coste con longitudes enteras ⌈−log2 q⌉, que queda entre H(p, q) y H(p, q) + 1.
*/

const N = 4;
const LETTERS = ['a', 'b', 'c', 'd'];
type PresetKey = 'base' | 'same' | 'reversed' | 'zero' | 'exercise';

const PRESETS: Record<PresetKey, { label: string; p: number[]; q: number[] }> = {
  base: { label: 'Modelo uniforme', p: [0.5, 0.25, 0.125, 0.125], q: [0.25, 0.25, 0.25, 0.25] },
  same: { label: 'Modelo correcto, q = p', p: [0.5, 0.25, 0.125, 0.125], q: [0.5, 0.25, 0.125, 0.125] },
  reversed: { label: 'Modelo invertido', p: [0.5, 0.25, 0.125, 0.125], q: [0.125, 0.125, 0.25, 0.5] },
  zero: { label: 'q(a) casi nula', p: [0.5, 0.25, 0.125, 0.125], q: [0.01, 0.33, 0.33, 0.33] },
  exercise: { label: 'Ejercicio (3 símbolos)', p: [0.25, 0.25, 0.5, 0], q: [0.5, 0.25, 0.25, 0] },
};

const C_P = 'var(--viz-1)';
const C_Q = 'var(--viz-2)';
const C_EXC = 'var(--viz-8)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

export default function MismatchCost({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState<number[]>(PRESETS.base.p);
  const [q, setQ] = useState<number[]>(PRESETS.base.q);
  const [preset, setPreset] = useState<PresetKey | 'custom'>('base');
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();
  const svgTop = useRef<SVGSVGElement>(null);
  const drag = useRef<{ s: 'p' | 'q'; i: number } | null>(null);

  const H = entBits(p);
  const D = klBits(p, q);
  const X = crossBits(p, q);
  // longitudes enteras ⌈−log2 q⌉ (∞ si q = 0)
  const ints = q.map((x) => (x > 0 ? Math.ceil(-log2(x) - 1e-9) : Infinity));
  const Lint = p.reduce((s, a, i) => (a > 0 ? s + a * ints[i] : s), 0);
  const hasInf = !Number.isFinite(X);

  // ---------- panel superior ----------
  const padL = 34;
  const padR = 10;
  const cw = (w - padL - padR) / N;
  const colX = (i: number) => padL + cw * (i + 0.5);
  const bw = Math.min(cw * 0.3, 34);
  const H1 = 230;
  const top1 = 14;
  const base1 = 148;
  const yMax = 1;
  const y1 = (v: number) => base1 - (v / yMax) * (base1 - top1);
  const inv1 = (py: number) => ((base1 - py) / (base1 - top1)) * yMax;
  const ticks1 = [0, 0.25, 0.5, 0.75, 1];

  const setSeries = (s: 'p' | 'q', i: number, v: number) => {
    const vv = Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
    if (s === 'p') setP((old) => setMass(old, i, vv));
    else setQ((old) => setMass(old, i, vv));
    setPreset('custom');
  };
  const fromPointer = (e: PointerEvent<SVGElement>) => {
    const r = svgTop.current!.getBoundingClientRect();
    return inv1(e.clientY - r.top);
  };
  const onDown = (s: 'p' | 'q', i: number) => (e: PointerEvent<SVGRectElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { s, i };
    setSeries(s, i, fromPointer(e));
  };
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const d = drag.current;
    if (d) setSeries(d.s, d.i, fromPointer(e));
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (s: 'p' | 'q', i: number) => (e: KeyboardEvent<SVGGElement>) => {
    const cur = (s === 'p' ? p : q)[i];
    const st = e.shiftKey ? 0.01 : 0.05;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      setSeries(s, i, cur + st);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setSeries(s, i, cur - st);
    }
  };

  // ---------- barra apilada ----------
  const H2 = 92;
  const bx0 = 12;
  const bx1 = w - 12;
  const domain = Number.isFinite(X) ? Math.min(8, Math.max(3, Math.ceil(X + 1.001))) : 4;
  const sx = (v: number) => bx0 + (Math.min(v, domain) / domain) * (bx1 - bx0);
  const barY = 26;
  const barH = 26;
  const xH = sx(H);
  const xX = Number.isFinite(X) ? sx(X) : bx1;
  const tick2 = Array.from({ length: domain + 1 }, (_, i) => i);

  const pick = (k: PresetKey) => {
    setP(PRESETS[k].p);
    setQ(PRESETS[k].q);
    setPreset(k);
  };

  const same = p.every((a, i) => Math.abs(a - q[i]) < 1e-9);
  const status = (() => {
    if (hasInf) {
      const j = p.findIndex((a, i) => a > 0 && q[i] <= 0);
      return { tone: 'warn' as const, text: en ? `$q$ assigns probability 0 to symbol **${LETTERS[j]}**, which the source produces: the $q$ code has no word for it and cost is $\\infty$. Raise $q(${LETTERS[j]})$ slightly.` : `$q$ da probabilidad 0 al símbolo **${LETTERS[j]}**, que la fuente sí produce: el código de $q$ no tiene palabra para él y el coste es $\\infty$. Sube un poco $q(${LETTERS[j]})$.` };
    }
    if (same) return { tone: 'good' as const, text: en ? '$q = p$: excess is 0. With lengths $-\\log p(x)$ one cannot pay less than entropy $\\Ent(p)$.' : '$q = p$: el exceso es 0. Con longitudes $-\\log p(x)$ no se puede pagar menos que la entropía $\\Ent(p)$.' };
    if (D < 0.005) return { tone: 'good' as const, text: en ? `$q$ is nearly $p$: excess is only ${num(D, 3)} bits. (It is 0 only if $q = p$.)` : `$q$ es casi $p$: el exceso es solo ${num(D, 3)} bits. (Es 0 únicamente si $q = p$.)` };
    return { tone: 'info' as const, text: en ? `You pay $H(p, q) = ${num(H, 3)} + ${num(D, 3)} = ${num(X, 3)}$ bits per symbol. The extra ${num(D, 3)} is the price of using ideal $q$ lengths instead of $p$ lengths.` : `Pagas $H(p, q) = ${num(H, 3)} + ${num(D, 3)} = ${num(X, 3)}$ bits por símbolo. Los ${num(D, 3)} de más son el precio de usar las longitudes ideales de $q$ en lugar de las de $p$.` };
  })();

  return (
    <Widget locale={locale}
      onReset={() => pick('base')}
      hint={en ? 'Drag the $p$ (blue) and $q$ (orange) bars: the others rescale to sum to 1. Lower $q$ to 0 for a symbol produced by $p$.' : 'Arrastra las barras de $p$ (azul) y de $q$ (naranja): el resto se reescala para sumar 1. Baja $q$ a 0 en un símbolo que $p$ produce.'}
      controls={
        <Select
          label={en ? 'Example' : 'Ejemplo'}
          value={preset}
          options={[...(preset === 'custom' ? [{ value: 'custom' as PresetKey | 'custom', label: en ? 'Custom' : 'Personalizado' }] : []), ...(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k as PresetKey | 'custom', label: en ? ({ base: 'Uniform model', same: 'Correct model, q = p', reversed: 'Reversed model', zero: 'q(a) almost zero', exercise: 'Exercise (3 symbols)' } as const)[k] : PRESETS[k].label }))]}
          onChange={(k) => {
            if (k !== 'custom') pick(k);
          }}
        />
      }
      readouts={
        <>
          <Readout label={en ? '$\\Ent(p)$ (correct model)' : '$\\Ent(p)$ (modelo correcto)'} value={`${num(H, 3)} bits`} color={C_P} />
          <Readout label={en ? '$\\KL(p\\,\\|\\,q)$ (excess)' : '$\\KL(p\\,\\|\\,q)$ (exceso)'} value={`${num(D, 3)} bits`} color={C_EXC} emphasis />
          <Readout label="$H(p, q) = \Ent(p) + \KL(p\,\|\,q)$" value={`${num(X, 3)} bits`} emphasis />
          <Readout label={en ? 'With integer lengths $\\lceil -\\log q \\rceil$' : 'Con longitudes enteras $\\lceil -\\log q \\rceil$'} value={`${num(Lint, 3)} bits`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}><RichText text={en ? 'Source $p$ and model $q$ over 4 symbols' : 'Fuente $p$ y modelo $q$ sobre 4 símbolos'} /></div>
        <svg ref={svgTop} width={w} height={H1} role="group" aria-label={en ? 'Histograms of p and q with ideal q lengths' : 'Histogramas de p y q con las longitudes ideales de q'} style={{ display: 'block', touchAction: 'none', maxWidth: '100%' }}>
          {ticks1.map((t) => (
            <g key={t}>
              <line x1={padL} x2={w - padR} y1={px(y1(t))} y2={px(y1(t))} stroke="var(--viz-grid)" strokeWidth={t === 0 ? 1.25 : 1} />
              <text x={padL - 6} y={px(y1(t))} textAnchor="end" dominantBaseline="middle" style={txt}>
                {t.toFixed(t === 0 || t === 0.5 || t === 1 ? 1 : 2)}
              </text>
            </g>
          ))}
          {Array.from({ length: N }, (_, i) => (
            <g key={i}>
              {(['p', 'q'] as const).map((s) => {
                const v = (s === 'p' ? p : q)[i];
                const x0 = s === 'p' ? colX(i) - bw - 1 : colX(i) + 1;
                const color = s === 'p' ? C_P : C_Q;
                const h = Math.max(0, base1 - y1(v));
                return (
                  <g
                    key={s}
                    tabIndex={0}
                    role="slider"
                    aria-label={en ? `Probability of ${s} at symbol ${LETTERS[i]}` : `Probabilidad de ${s} en el símbolo ${LETTERS[i]}`}
                    aria-valuemin={0}
                    aria-valuemax={1}
                    aria-valuenow={Math.round(v * 100) / 100}
                    onKeyDown={onKey(s, i)}
                    style={{ outline: 'none', cursor: 'ns-resize' }}
                  >
                    <rect x={px(x0)} y={px(y1(v))} width={bw} height={px(h)} rx={3} fill={color} opacity={0.88} />
                    {v === 0 && <rect x={px(x0)} y={base1 - 3} width={bw} height={3} rx={1.5} fill={color} />}
                    <circle cx={px(x0 + bw / 2)} cy={px(y1(v))} r={4.2} fill="var(--viz-surface)" stroke={color} strokeWidth={2} />
                    <text x={px(x0 + bw / 2)} y={px(y1(v) - 9)} textAnchor="middle" style={{ ...txt, fill: 'var(--ink-2)', fontSize: narrow ? 9 : 10.5, letterSpacing: narrow ? -0.2 : 0 }}>
                      {num(v, 2)}
                    </text>
                    <rect x={px(x0 - 2)} y={0} width={bw + 4} height={base1} fill="transparent" onPointerDown={onDown(s, i)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
                  </g>
                );
              })}
              <text x={px(colX(i))} y={base1 + 17} textAnchor="middle" style={{ ...txt, fontSize: 13, fontWeight: 700, fill: 'var(--ink)', fontFamily: 'var(--font-mono)' }}>
                {LETTERS[i]}
              </text>
              <text x={px(colX(i))} y={base1 + 34} textAnchor="middle" style={{ ...txt, fontSize: narrow ? 10 : 11 }}>
                ℓ<tspan dy={3} fontSize="0.8em" fontStyle="italic">q</tspan>
                <tspan dy={-3}>{q[i] > 0 ? ` = ${num(-log2(q[i]), 2)}` : ' = ∞'}</tspan>
              </text>
              <text x={px(colX(i))} y={base1 + 49} textAnchor="middle" style={{ ...txt, fontSize: narrow ? 10 : 11, fill: 'var(--ink-3)' }}>
                ℓ<tspan dy={3} fontSize="0.8em" fontStyle="italic">p</tspan>
                <tspan dy={-3}>{p[i] > 0 ? ` = ${num(-log2(p[i]), 2)}` : ' = ∞'}</tspan>
              </text>
            </g>
          ))}
          <g transform={`translate(${px(w - padR - 52)} ${top1})`}>
            <rect width={10} height={10} rx={2} fill={C_P} />
            <text x={15} y={5} dominantBaseline="middle" style={{ ...txt, fill: 'var(--ink-2)', fontStyle: 'italic' }}>
              p
            </text>
            <rect x={26} width={10} height={10} rx={2} fill={C_Q} />
            <text x={41} y={5} dominantBaseline="middle" style={{ ...txt, fill: 'var(--ink-2)', fontStyle: 'italic' }}>
              q
            </text>
          </g>
        </svg>

        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? 'Mean length per symbol when describing $p$ data with the $q$ code (bits)' : 'Longitud media por símbolo al describir datos de $p$ con el código de $q$ (bits)'} />
        </div>
        <svg width={w} height={H2} role="img" aria-label={en ? 'Stacked bar: entropy plus divergence' : 'Barra apilada: entropía más divergencia'} style={{ display: 'block', maxWidth: '100%' }}>
          {tick2.map((t) => (
            <g key={t}>
              <line x1={px(sx(t))} x2={px(sx(t))} y1={barY - 4} y2={barY + barH + 4} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={px(sx(t))} y={barY + barH + 17} textAnchor="middle" style={txt}>
                {t}
              </text>
            </g>
          ))}
          <rect x={px(bx0)} y={barY} width={px(Math.max(0, xH - bx0))} height={barH} rx={3} fill={C_P} opacity={0.85} />
          {xX - xH > 0.5 && <rect x={px(xH)} y={barY} width={px(xX - xH)} height={barH} rx={3} fill={C_EXC} opacity={0.88} />}
          {xH - bx0 > 54 && (
            <text x={px((bx0 + xH) / 2)} y={barY + barH / 2 + 0.5} textAnchor="middle" dominantBaseline="middle" style={{ ...txt, fontWeight: 700, fill: 'var(--bg)' }}>
              H(p)
            </text>
          )}
          {xX - xH > 44 && (
            <text x={px((xH + xX) / 2)} y={barY + barH / 2 + 0.5} textAnchor="middle" dominantBaseline="middle" style={{ ...txt, fontWeight: 700, fill: 'var(--bg)' }}>
              D(p‖q)
            </text>
          )}
          {hasInf && (
            <text x={px(bx1 - 4)} y={barY - 8} textAnchor="end" style={{ ...txt, fontSize: 15, fontWeight: 700, fill: C_EXC }}>
              ∞
            </text>
          )}
          {/* intervalo de longitudes enteras */}
          {!hasInf && (
            <g>
              <line x1={px(sx(X))} x2={px(sx(X + 1))} y1={barY - 9} y2={barY - 9} stroke="var(--ink-3)" strokeWidth={1.5} />
              <line x1={px(sx(X))} x2={px(sx(X))} y1={barY - 13} y2={barY - 5} stroke="var(--ink-3)" strokeWidth={1.5} />
              <line x1={px(sx(X + 1))} x2={px(sx(X + 1))} y1={barY - 13} y2={barY - 5} stroke="var(--ink-3)" strokeWidth={1.5} />
              <circle cx={px(sx(Lint))} cy={barY - 9} r={4.5} fill="var(--ink)" />
            </g>
          )}
        </svg>
        <div style={{ display: 'flex', gap: '1.1rem', flexWrap: 'wrap', margin: '0.1rem 0 0 0.25rem', font: '400 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
          <span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: C_P, marginRight: 6 }} aria-hidden="true" />{en ? 'Cost with the correct model' : 'Lo que cuesta con el modelo correcto'}</span>
          <span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: C_EXC, marginRight: 6 }} aria-hidden="true" />{en ? 'Excess from using model q' : 'Exceso por usar el modelo q'}</span>
          <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: 'var(--ink)', marginRight: 6 }} aria-hidden="true" />{en ? 'Cost with integer-length words' : 'Coste con palabras de longitud entera'}</span>
        </div>
      </div>
    </Widget>
  );
}
