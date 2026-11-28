import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, ControlGroup, Player, useStepper, Legend, useNarrow } from '@/widgets/kit';
import { parseDecimal, roundRational, exactDecimalMB, ratToNumber, sci, abbrevDecimal, type Rational } from './lib';

/*
  Interactivo 4 de m09-l01: por qué 0.1 no existe en binario.
  Pregunta: ¿qué número guarda realmente el ordenador cuando escribes 0.1, y por qué 0.1 + 0.2 != 0.3?
  Modo «Un decimal»: animación del algoritmo de multiplicar por 2 aplicado a la parte fraccionaria, con aritmética
  racional exacta (BigInt). Cada paso duplica el resto y emite un bit; si un resto se repite, el desarrollo es
  periódico (0.1 → 0.0(0011)). Al llegar a p bits significativos se redondea al más cercano par mirando el resto, y
  se muestra el valor almacenado con todas sus cifras y su error. Modo «Suma»: fl(a) + fl(b) exacto, su redondeo a
  p bits (en 0.1 + 0.2 cae justo en un empate y gana el par) y la comparación con fl(a + b).
*/

const C_SIG = 'var(--viz-1)';
const C_OUT = 'var(--viz-8)';
const C_PER = 'var(--viz-3)';

const P_OPTS = [
  { value: '53', label: 'binary64' },
  { value: '24', label: 'binary32' },
  { value: '8', label: 'bfloat16' },
];

/** desarrollo decimal exacto de R/den (den divide a una potencia de 10) */
function decFrac(R: bigint, den: bigint): string {
  if (R === 0n) return '0';
  let L = 0;
  let p = 1n;
  while (p % den !== 0n && L < 80) {
    p *= 10n;
    L++;
  }
  const digits = ((R * p) / den).toString().padStart(L, '0').replace(/0+$/, '');
  return `0.${digits}`;
}

interface Expansion {
  intBits: string;
  steps: { before: bigint; bit: number; after: bigint }[];
  den: bigint;
  /** índice (0-based en steps) del primer bit del periodo y su longitud */
  period: { start: number; len: number } | null;
  terminates: boolean;
  /** número de bits fraccionarios que caen dentro de los p significativos */
  sigFracEnd: number;
  firstSig: number;
}

function expand(r: Rational, p: number, extra = 8): Expansion {
  const I = r.num / r.den;
  let R = r.num % r.den;
  const intBits = I > 0n ? I.toString(2) : '0';
  const intSig = I > 0n ? intBits.length : 0;
  const steps: Expansion['steps'] = [];
  const seen = new Map<string, number>();
  let period: Expansion['period'] = null;
  let sig = intSig; // bits significativos acumulados
  let firstSig = intSig > 0 ? 0 : -1; // primer bit fraccionario significativo (0 si la parte entera no es nula)
  let sigFracEnd = intSig >= p ? 0 : -1; // bits fraccionarios dentro de los p significativos
  let terminates = false;
  let beyond = 0;
  for (let i = 0; i < 400; i++) {
    if (R === 0n) {
      terminates = true;
      break;
    }
    const key = R.toString();
    if (period === null && seen.has(key)) period = { start: seen.get(key)!, len: i - seen.get(key)! };
    if (!seen.has(key)) seen.set(key, i);
    const before = R;
    R *= 2n;
    const bit = R >= r.den ? 1 : 0;
    if (bit) R -= r.den;
    steps.push({ before, bit, after: R });
    if (sig > 0 || bit === 1) {
      if (sig === 0) firstSig = i;
      sig++;
    }
    if (sigFracEnd < 0 && sig === p) sigFracEnd = i + 1;
    else if (sigFracEnd >= 0) {
      beyond++;
      if (beyond >= extra) break;
    }
  }
  if (sigFracEnd < 0) sigFracEnd = steps.length;
  return { intBits, steps, den: r.den, period, terminates, sigFracEnd, firstSig };
}

/** M·2^E como racional */
const mbRat = (M: bigint, E: number): Rational => (E >= 0 ? { num: M << BigInt(E), den: 1n } : { num: M, den: 1n << BigInt(-E) });

const mono: CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: 13, overflowWrap: 'anywhere', minWidth: 0 };

function TextInput({ value, onChange, label }: { value: string; onChange: (s: string) => void; label: string }) {
  return (
    <input
      type="text"
      inputMode="decimal"
      value={value}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
      style={{
        width: '100%',
        boxSizing: 'border-box',
        padding: '0.35rem 0.5rem',
        borderRadius: 6,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: 'var(--line-strong)',
        background: 'var(--viz-surface)',
        color: 'var(--ink)',
        fontFamily: 'var(--font-mono)',
        fontSize: 14,
      }}
    />
  );
}

export default function DecimalToBinary({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [mode, setMode] = useState<'one' | 'sum'>('one');
  const [pStr, setPStr] = useState('53');
  const p = Number(pStr);
  const [text, setText] = useState('0.1');
  const [ta, setTa] = useState('0.1');
  const [tb, setTb] = useState('0.2');

  const r = useMemo(() => {
    // rango [1e−30, 1e30]: dentro del rango normal de los tres formatos, para que solo cuente la precisión p
    const q = parseDecimal(text);
    if (!q || q.num === 0n) return null;
    const v = ratToNumber(q.num, q.den);
    return v >= 1e-30 && v <= 1e30 ? q : null;
  }, [text]);
  const ex = useMemo(() => (r ? expand(r, p) : null), [r, p]);
  const total = ex ? ex.steps.length + 1 : 1;
  const stepper = useStepper(total, { interval: 260, startAtEnd: true });
  const k = Math.min(stepper.step, total - 1);
  const done = k >= total - 1;

  const rounded = useMemo(() => (r ? roundRational(r, p) : null), [r, p]);

  // ---------- modo suma ----------
  const sum = useMemo(() => {
    const a = parseDecimal(ta);
    const b = parseDecimal(tb);
    if (!a || !b || a.num === 0n || b.num === 0n) return null;
    const inRange = (q: Rational) => {
      const v = ratToNumber(q.num, q.den);
      return v >= 1e-30 && v <= 1e30;
    };
    if (!inRange(a) || !inRange(b)) return null;
    const qa = roundRational(a, p);
    const qb = roundRational(b, p);
    const E = Math.min(qa.E, qb.E);
    const Ms = (qa.M << BigInt(qa.E - E)) + (qb.M << BigInt(qb.E - E));
    const exactSum = mbRat(Ms, E);
    const qs = roundRational(exactSum, p);
    const ab: Rational = { num: a.num * b.den + b.num * a.den, den: a.den * b.den };
    const qab = roundRational(ab, p);
    const same = qs.M === qab.M && qs.E === qab.E;
    let ulps = 0;
    if (!same) {
      const Ec = Math.min(qs.E, qab.E);
      const d = (qs.M << BigInt(qs.E - Ec)) - (qab.M << BigInt(qab.E - Ec));
      ulps = Number(d) * 2 ** (Ec - qab.E);
    }
    const sBits = Ms.toString(2);
    return { qa, qb, Ms, E, qs, qab, same, ulps, sBits };
  }, [ta, tb, p]);

  // ---------- render del modo un decimal ----------
  const visibleSteps = ex ? ex.steps.slice(0, Math.min(k, ex.steps.length)) : [];
  const periodVisible = !!(ex && ex.period && k > ex.period.start + ex.period.len);
  const lastRows = visibleSteps.slice(-(narrow ? 5 : 7));
  const firstRowIndex = visibleSteps.length - lastRows.length;

  const bitSpan = (i: number, bit: number) => {
    if (!ex) return null;
    const inPeriod = periodVisible && ex.period && i >= ex.period.start;
    const periodBlock = inPeriod && ex.period ? Math.floor((i - ex.period.start) / ex.period.len) % 2 === 0 : false;
    const significant = ex.firstSig >= 0 && i >= ex.firstSig;
    const out = i >= ex.sigFracEnd;
    const color = out ? C_OUT : significant ? 'var(--ink)' : 'var(--ink-3)';
    return (
      <span
        key={i}
        style={{
          color,
          background: inPeriod && !out ? `color-mix(in srgb, ${C_PER} ${periodBlock ? 22 : 9}%, transparent)` : undefined,
          textDecoration: out ? 'line-through' : undefined,
          fontWeight: significant && !out ? 600 : 400,
        }}
      >
        {bit}
      </span>
    );
  };

  const storedRat = rounded ? mbRat(rounded.M, rounded.E) : null;
  const errNum = r && storedRat ? storedRat.num * r.den - r.num * storedRat.den : 0n;
  const errDen = r && storedRat ? storedRat.den * r.den : 1n;
  const absErr = r ? ratToNumber(errNum, errDen) : 0;
  const relErr = r ? ratToNumber(errNum * r.den, errDen * r.num) : 0;

  const decision = (() => {
    if (!ex || !rounded) return '';
    if (english) {
      if (ex.terminates && ex.steps.length <= ex.sigFracEnd) return 'The expansion terminates before the bits run out: the number is exact in this format.';
      if (rounded.tie) return `The remainder after bit ${p} is exactly half an ulp: a tie, and the even pattern wins (${rounded.up ? 'up' : 'down'}).`;
      return rounded.up ? `The remainder after bit ${p} exceeds half an ulp: round up (add 1 to the last bit).` : `The remainder after bit ${p} is less than half an ulp: truncate.`;
    }
    if (ex.terminates && ex.steps.length <= ex.sigFracEnd) return 'El desarrollo termina antes de agotar los bits: el número es exacto en este formato.';
    if (rounded.tie) return `Lo que queda tras el bit ${p} vale exactamente medio ulp: empate, y gana el patrón par (${rounded.up ? 'hacia arriba' : 'hacia abajo'}).`;
    return rounded.up ? `Lo que queda tras el bit ${p} vale más de medio ulp: se redondea hacia arriba (se suma 1 al último bit).` : `Lo que queda tras el bit ${p} vale menos de medio ulp: se trunca.`;
  })();

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setMode('one');
        setPStr('53');
        setText('0.1');
        setTa('0.1');
        setTb('0.2');
        stepper.setPlaying(false);
        stepper.setStep(100000);
      }}
      hint={english ? mode === 'one' ? 'Press play to see the algorithm step by step. Try 0.5, 0.375, 0.2, 1e-8 or 3.14.' : 'Change the addends: which pairs of decimals add correctly in binary and which do not?' : mode === 'one' ? 'Pulsa reproducir para ver el algoritmo paso a paso. Prueba 0.5, 0.375, 0.2, 1e-8 o 3.14.' : 'Cambia los sumandos: ¿qué pares de decimales suman bien en binario y cuáles no?'}
      controls={
        <>
          <Segmented
            label={english ? 'Mode' : 'Modo'}
            value={mode}
            options={[
              { value: 'one', label: english ? 'One decimal' : 'Un decimal' },
              { value: 'sum', label: english ? 'Sum a + b' : 'Suma a + b' },
            ]}
            onChange={(v) => setMode(v)}
          />
          <Segmented
            label={english ? 'Format (precision p)' : 'Formato (precisión p)'}
            value={pStr}
            options={P_OPTS}
            onChange={(v) => {
              setPStr(v);
              stepper.setPlaying(false);
              stepper.setStep(100000);
            }}
          />
          {mode === 'one' ? (
            <>
              <ControlGroup title={english ? 'Positive decimal' : 'Decimal positivo'}>
                <TextInput
                  value={text}
                  onChange={(s) => {
                    setText(s);
                    stepper.setPlaying(false);
                    stepper.setStep(100000);
                  }}
                  label={english ? 'decimal converted to binary' : 'decimal que se convierte a binario'}
                />
              </ControlGroup>
              <Player locale={locale} stepper={stepper} label={(s) => (s >= total - 1 ? (english ? 'rounding' : 'redondeo') : `bit ${s}`)} />
            </>
          ) : (
            <ControlGroup title={english ? 'Addends' : 'Sumandos'}>
              <TextInput value={ta} onChange={setTa} label={english ? 'first addend' : 'primer sumando'} />
              <div style={{ height: 6 }} />
              <TextInput value={tb} onChange={setTb} label={english ? 'second addend' : 'segundo sumando'} />
            </ControlGroup>
          )}
        </>
      }
      readouts={
        mode === 'one' ? (
          ex && rounded ? (
            <>
              <Readout label={english ? 'Period' : 'Periodo'} value={ex.terminates ? (done ? (english ? 'none: expansion terminates' : 'ninguno: el desarrollo termina') : (english ? 'not yet visible' : 'aún no visible')) : periodVisible && ex.period ? `${ex.steps.slice(ex.period.start, ex.period.start + ex.period.len).map((s) => s.bit).join('')} (${english ? 'from bit' : 'desde el bit'} ${ex.period.start + 1})` : done ? (english ? `longer than the ${ex.steps.length} calculated bits` : `más largo que los ${ex.steps.length} bits calculados`) : (english ? 'not yet visible' : 'aún no visible')} />
              <Readout label={english ? 'Fractional bits generated' : 'Bits fraccionarios generados'} value={`${Math.min(k, ex.steps.length)}`} />
              {done && <Readout label={english ? 'Absolute error $\\mathrm{fl}(x) - x$' : 'Error absoluto $\\mathrm{fl}(x) - x$'} value={absErr === 0 ? '0' : sci(absErr, 4)} />}
              {done && <Readout label={english ? 'Relative error' : 'Error relativo'} value={relErr === 0 ? '0' : `${sci(relErr, 4)} (u = 2^−${p})`} emphasis />}
            </>
          ) : (
            <Callout tone="warn">{english ? 'Enter a positive decimal between 1e-30 and 1e30, for example 0.1 or 2.5e-3.' : 'Escribe un decimal positivo entre 1e-30 y 1e30, por ejemplo 0.1 o 2.5e-3.'}</Callout>
          )
        ) : sum ? (
          <>
            <Readout label={english ? '$\\mathrm{fl}(a) \\oplus \\mathrm{fl}(b) = \\mathrm{fl}(a + b)$?' : '¿$\\mathrm{fl}(a) \\oplus \\mathrm{fl}(b) = \\mathrm{fl}(a + b)$?'} value={sum.same ? (english ? 'yes' : 'sí') : `${english ? 'no: differ by' : 'no: difieren en'} ${sum.ulps > 0 ? '+' : '−'}${Math.abs(sum.ulps)} ulp`} emphasis />
            <Readout label={english ? 'Significand bits of exact sum' : 'Bits del significando de la suma exacta'} value={`${sum.sBits.length} (${english ? 'fits' : 'caben'} ${p})`} />
          </>
        ) : (
          <Callout tone="warn">{english ? 'Enter two positive decimals between 1e-30 and 1e30.' : 'Escribe dos decimales positivos entre 1e-30 y 1e30.'}</Callout>
        )
      }
    >
      {mode === 'one' && ex && rounded && r ? (
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2, alignContent: 'start', ...mono, minHeight: (narrow ? 5 : 7) * 21 }}>
            {lastRows.map((s, j) => (
              <div key={firstRowIndex + j} style={{ display: 'flex', gap: '0.6rem', alignItems: 'baseline', opacity: j === lastRows.length - 1 ? 1 : 0.55 + (0.45 * j) / Math.max(1, lastRows.length) }}>
                <span style={{ color: 'var(--ink-3)', minWidth: '2.6rem', textAlign: 'right' }}>{firstRowIndex + j + 1}</span>
                <span style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {abbrevDecimal(decFrac(s.before, ex.den), narrow ? 14 : 30)} × 2 = {s.bit}
                  {s.after === 0n ? '' : abbrevDecimal(decFrac(s.after, ex.den), narrow ? 14 : 30).slice(1)}
                </span>
                <span style={{ fontWeight: 700, color: firstRowIndex + j >= ex.sigFracEnd ? C_OUT : C_SIG }}>→ {s.bit}</span>
              </div>
            ))}
            {lastRows.length === 0 && <div style={{ color: 'var(--ink-3)' }}>{english ? 'Press play: each step doubles the fractional part and its integer part is the next bit.' : 'Pulsa reproducir: cada paso duplica la parte fraccionaria y su parte entera es el siguiente bit.'}</div>}
          </div>
          <div style={{ marginTop: '0.6rem', ...mono, lineHeight: 1.6 }}>
            <span style={{ color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>{english ? 'In binary: ' : 'En binario: '}</span>
            <span style={{ fontWeight: 600 }}>{ex.intBits.slice(0, p)}</span>
            {ex.intBits.length > p && <span style={{ color: C_OUT, textDecoration: 'line-through' }}>{ex.intBits.slice(p)}</span>}.{visibleSteps.map((s, i) => bitSpan(i, s.bit))}
            {!ex.terminates && done && <span style={{ color: 'var(--ink-3)' }}>…</span>}
          </div>
          {done && (
            <div style={{ marginTop: '0.6rem', display: 'grid', gap: '0.35rem' }}>
              <Callout tone={rounded.tie ? 'warn' : 'info'}>
                <RichText text={decision} />
              </Callout>
              <div style={mono}>
                <span style={{ color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>{english ? 'You entered: ' : 'Escribiste: '}</span>
                {text.trim()}
              </div>
              <div style={mono}>
                <span style={{ color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>{english ? 'Exactly stored: ' : 'Se guarda exactamente: '}</span>
                {abbrevDecimal(exactDecimalMB(rounded.M, rounded.E), narrow ? 60 : 140)}
              </div>
            </div>
          )}
          <div style={{ marginTop: '0.5rem' }}>
            <Legend
              items={[
                { label: english ? 'significant bits stored' : 'bits significativos que se guardan', color: 'var(--ink)', kind: 'line' },
                { label: english ? 'repeating block' : 'bloque periódico', color: C_PER, kind: 'area' },
                { label: english ? `bits beyond significant bit ${p} (rounded)` : `bits más allá del ${p}.º significativo (se redondean)`, color: C_OUT, kind: 'line' },
              ]}
            />
          </div>
        </div>
      ) : mode === 'sum' && sum ? (
        <div style={{ display: 'grid', gap: '0.45rem', minWidth: 0 }}>
          {[
            { k: `fl(${ta.trim()})`, v: exactDecimalMB(sum.qa.M, sum.qa.E) },
            { k: `fl(${tb.trim()})`, v: exactDecimalMB(sum.qb.M, sum.qb.E) },
            { k: english ? 'exact sum of both' : 'suma exacta de los dos', v: exactDecimalMB(sum.Ms, sum.E) },
            { k: english ? 'rounded to p bits' : 'redondeada a p bits', v: exactDecimalMB(sum.qs.M, sum.qs.E), strong: true },
            { k: `fl(${ta.trim()} + ${tb.trim()})`, v: exactDecimalMB(sum.qab.M, sum.qab.E), strong: true },
          ].map((row) => (
            <div key={row.k} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 11rem) minmax(0, 1fr)', gap: narrow ? 0 : '0.6rem' }}>
              <span style={{ color: 'var(--ink-2)', fontWeight: 600, fontSize: '0.85rem' }}>{row.k}</span>
              <span style={{ ...mono, fontWeight: row.strong ? 700 : 400 }}>{abbrevDecimal(row.v, narrow ? 60 : 120)}</span>
            </div>
          ))}
          <div style={{ ...mono, marginTop: '0.3rem', lineHeight: 1.6 }}>
            <span style={{ color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>{english ? 'Significand of the exact sum: ' : 'Significando de la suma exacta: '}</span>
            <span style={{ color: 'var(--ink)', fontWeight: 600 }}>{sum.sBits.slice(0, p)}</span>
            <span style={{ color: C_OUT, textDecoration: 'line-through' }}>{sum.sBits.slice(p)}</span>
          </div>
          <Callout tone={sum.same ? 'good' : 'warn'}>
            <RichText
              text={
                english ? sum.sBits.length <= p
                  ? 'The exact sum fits in $p$ bits: there is no rounding and the result is what you expect.'
                  : sum.qs.tie
                    ? `The exact sum has ${sum.sBits.length} bits and the remainder is exactly half an ulp: a tie, and even wins (${sum.qs.up ? 'up' : 'down'}). ${sum.same ? 'It agrees with fl(a + b).' : 'The result is not the float closest to a + b: the errors of fl(a) and fl(b) have added up.'}`
                    : `The exact sum has ${sum.sBits.length} bits and the excess bits must be rounded. ${sum.same ? 'It agrees with fl(a + b).' : 'The result is not the float closest to a + b: the errors of fl(a) and fl(b) have added up.'}`
                : sum.sBits.length <= p
                  ? 'La suma exacta cabe en $p$ bits: no hay redondeo y el resultado es el que esperas.'
                  : sum.qs.tie
                    ? `La suma exacta tiene ${sum.sBits.length} bits y lo que sobra vale justo medio ulp: empate, y gana el par (${sum.qs.up ? 'hacia arriba' : 'hacia abajo'}). ${sum.same ? 'Coincide con fl(a + b).' : 'El resultado no es el flotante más cercano a a + b: los errores de fl(a) y fl(b) se han sumado.'}`
                    : `La suma exacta tiene ${sum.sBits.length} bits y hay que redondear los que sobran. ${sum.same ? 'Coincide con fl(a + b).' : 'El resultado no es el flotante más cercano a a + b: los errores de fl(a) y fl(b) se han sumado.'}`
              }
            />
          </Callout>
        </div>
      ) : (
        <div style={{ minHeight: 120 }} />
      )}
    </Widget>
  );
}
