import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Select, Button, Readout, LiveTex, Legend, Callout, RichText, ControlGroup, useNarrow } from '@/widgets/kit';
import {
  FMT,
  bias,
  nbits,
  emin,
  decode,
  bitsOf,
  roundTo,
  nextUp,
  nextDown,
  ulp,
  toBin,
  toHex,
  exactDecimal,
  abbrevDecimal,
  sci,
  parseDecimal,
  roundRational,
  mbToNumber,
  exponentOf,
  type FloatFormat,
} from './lib';

/*
  Interactivo 1 de m09-l01: los bits de un float, uno a uno.
  Pregunta: ¿qué número real representa cada patrón de bits y cómo se pasa de uno al siguiente?
  El lector activa y desactiva bits (o escribe un decimal, que se redondea al más cercano con empate al par) en
  binary32, binary16, bfloat16 o FP8 E4M3 y ve signo, exponente sesgado, fracción, valor decimal exacto, vecinos y
  ulp. Descubre que sumar 1 al patrón da el siguiente flotante, que el exponente todo a unos es ∞ o NaN (salvo en
  E4M3, que no tiene ∞) y que el exponente todo a ceros abre la zona subnormal, sin bit implícito.
*/

type FKey = 'fp32' | 'fp16' | 'bf16' | 'e4m3';
const C_SIGN = 'var(--viz-8)';
const C_EXP = 'var(--viz-2)';
const C_FRAC = 'var(--viz-1)';

const PRESETS: { value: string; label: string; text: string }[] = [
  { value: '0.1', label: '0.1 (no es exacto)', text: '0.1' },
  { value: '1', label: '1', text: '1' },
  { value: 'pi', label: 'π', text: '3.14159265358979' },
  { value: '-12.5', label: '−12.5', text: '-12.5' },
  { value: 'max', label: 'mayor finito', text: '' },
  { value: 'minnorm', label: 'menor normal', text: '' },
  { value: 'maxsub', label: 'mayor subnormal', text: '' },
  { value: 'minsub', label: 'menor subnormal', text: '' },
  { value: 'negzero', label: '−0', text: '' },
  { value: 'inf', label: '+∞ (o lo más parecido)', text: '' },
  { value: 'nan', label: 'NaN', text: '' },
];

/** redondeo exacto de un decimal escrito: racional a p bits si cae en el rango normal; si no, vía double */
function roundText(s: string, f: FloatFormat): { v: number; exact: number } | null {
  const t = s.trim().replace('−', '-');
  const neg = t.startsWith('-');
  const body = neg ? t.slice(1) : t;
  const r = parseDecimal(body);
  const approx = Number(t);
  if (r === null || !Number.isFinite(approx)) return null;
  const sgn = neg ? -1 : 1;
  if (r.num === 0n) return { v: neg ? -0 : 0, exact: 0 };
  const q = roundRational(r, f.mbits + 1);
  const val = mbToNumber(q.M, q.E);
  const e = exponentOf(val);
  if (Number.isFinite(val) && e >= emin(f) && Math.abs(val) <= Number.MAX_VALUE) {
    const v = roundTo(sgn * val, f); // ya es representable salvo desbordamiento
    return { v, exact: approx };
  }
  return { v: roundTo(approx, f), exact: approx };
}

function presetBits(key: string, f: FloatFormat): number {
  const m = f.mbits;
  const Emask = 2 ** f.ebits - 1;
  const signMask = 2 ** (f.ebits + m);
  switch (key) {
    case 'max':
      return f.kind === 'ieee' ? (Emask - 1) * 2 ** m + 2 ** m - 1 : Emask * 2 ** m + 2 ** m - 2;
    case 'minnorm':
      return 2 ** m;
    case 'maxsub':
      return 2 ** m - 1;
    case 'minsub':
      return 1;
    case 'negzero':
      return signMask;
    case 'inf':
      return f.kind === 'ieee' ? Emask * 2 ** m : Emask * 2 ** m + 2 ** m - 2;
    case 'nan':
      return bitsOf(NaN, f);
    default:
      return 0;
  }
}

const CLASS_LABEL: Record<string, string> = {
  zero: 'cero',
  subnormal: 'subnormal (sin bit implícito)',
  normal: 'normal',
  inf: 'infinito',
  nan: 'NaN (no es un número)',
};
const EN_PRESET: Record<string, string> = { '0.1': '0.1 (not exact)', max: 'largest finite', minnorm: 'smallest normal', maxsub: 'largest subnormal', minsub: 'smallest subnormal', inf: '+∞ (or closest)' };
const EN_CLASS: Record<string, string> = { zero: 'zero', subnormal: 'subnormal (no implicit bit)', normal: 'normal', inf: 'infinity', nan: 'NaN (not a number)' };

export default function FloatBitExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [fk, setFk] = useState<FKey>('fp32');
  const f = FMT[fk];
  const [bits, setBits] = useState<number>(() => bitsOf(roundTo(0.1, FMT.fp32), FMT.fp32));
  const [text, setText] = useState('0.1');
  const [asked, setAsked] = useState<number | null>(0.1);
  const [preset, setPreset] = useState('0.1');

  const N = nbits(f);
  const m = f.mbits;
  const B = bias(f);
  const d = useMemo(() => decode(bits, f), [bits, f]);

  const applyText = (s: string, ff: FloatFormat = f) => {
    setText(s);
    const r = roundText(s, ff);
    if (!r) return;
    setBits(bitsOf(r.v, ff));
    setAsked(r.exact);
  };

  const choosePreset = (k: string, ff: FloatFormat = f) => {
    setPreset(k);
    const p = PRESETS.find((x) => x.value === k)!;
    if (p.text) applyText(p.text, ff);
    else {
      setBits(presetBits(k, ff));
      setAsked(null);
      setText('');
    }
  };

  const changeFormat = (k: FKey) => {
    setFk(k);
    const ff = FMT[k];
    if (asked !== null && text) applyText(text, ff);
    else choosePreset(preset, ff);
  };

  const flip = (i: number) => {
    // i = posición desde la izquierda (0 = signo)
    const w = 2 ** (N - 1 - i);
    const on = Math.floor(bits / w) % 2 === 1;
    setBits(on ? bits - w : bits + w);
    setAsked(null);
    setText('');
  };

  const total = 2 ** N;
  const step = (k: number) => {
    setBits((((bits + k) % total) + total) % total);
    setAsked(null);
    setText('');
  };

  const bin = toBin(bits, N);
  const fieldOf = (i: number) => (i === 0 ? 'sign' : i <= f.ebits ? 'exp' : 'frac');
  const colorOf = (i: number) => (i === 0 ? C_SIGN : i <= f.ebits ? C_EXP : C_FRAC);

  const v = d.value;
  const finite = Number.isFinite(v);
  const up = finite ? nextUp(v, f) : null;
  const down = finite ? nextDown(v, f) : null;
  const u = finite ? ulp(v, f) : NaN;
  const relErr = asked !== null && asked !== 0 && finite ? Math.abs(v - asked) / Math.abs(asked) : null;

  const fracBits = bin.slice(1 + f.ebits);
  const tex = (() => {
    const s = `(-1)^{${d.sign}}`;
    if (d.cls === 'normal') return `${s}\\times 2^{${d.E} - ${B}}\\times (1.${fracBits})_2 = ${texNum(v)}`;
    if (d.cls === 'subnormal') return `${s}\\times 2^{${1 - B}}\\times (0.${fracBits})_2 = ${texNum(v)}`;
    if (d.cls === 'zero') return `${s}\\times 0 = ${d.sign ? '-0' : '+0'}`;
    if (d.cls === 'inf') return `E = ${2 ** f.ebits - 1},\\ f = 0 \\;\\Rightarrow\\; ${d.sign ? '-' : '+'}\\infty`;
    return `E = ${2 ** f.ebits - 1},\\ f ${f.kind === 'fn' ? '= 1\\dots1' : '\\neq 0'} \\;\\Rightarrow\\; \\text{NaN}`;
  })();

  const cols = narrow && N > 16 ? 16 : N;
  const cell = (i: number): CSSProperties => {
    const on = bin[i] === '1';
    const c = colorOf(i);
    return {
      appearance: 'none',
      minWidth: 0,
      height: narrow ? 30 : 34,
      padding: 0,
      borderRadius: 4,
      borderWidth: 1.5,
      borderStyle: 'solid',
      borderColor: c,
      background: on ? c : 'var(--viz-surface)',
      color: on ? 'var(--viz-surface)' : 'var(--ink-2)',
      fontFamily: 'var(--font-mono)',
      fontSize: narrow ? 12 : 13,
      fontWeight: 600,
      cursor: 'pointer',
    };
  };

  const status = (() => {
    if (english) {
      if (d.cls === 'subnormal') return { tone: 'info' as const, text: `All-zero exponent: there is no implicit bit and the exponent is fixed at $1 - ${B} = ${1 - B}$. Spacing no longer decreases: it is that of the lowest binade.` };
      if (d.cls === 'inf') return { tone: 'warn' as const, text: 'All-one exponent and zero fraction: $\\pm\\infty$. Add 1 to the bit pattern to get a NaN.' };
      if (d.cls === 'nan') return { tone: 'warn' as const, text: f.kind === 'fn' ? 'In E4M3 only $S.1111.111$ is NaN and there are no infinities: exponent 1111 with another fraction gives normal numbers (up to 448).' : 'All-one exponent and nonzero fraction: NaN. The fraction bits are its payload and do not change its meaning.' };
      if (f.kind === 'fn' && d.E === 2 ** f.ebits - 1) return { tone: 'info' as const, text: 'IEEE reserves this exponent for $\\infty$ and NaN; E4M3 uses it for normal numbers and gains a binade: its maximum is 448.' };
      return null;
    }
    if (d.cls === 'subnormal')
      return { tone: 'info' as const, text: `Exponente todo a ceros: no hay bit implícito y el exponente queda fijo en $1 - ${B} = ${1 - B}$. El espaciado ya no se reduce: es el de la binada más baja.` };
    if (d.cls === 'inf') return { tone: 'warn' as const, text: 'Exponente todo a unos y fracción nula: $\\pm\\infty$. Suma 1 al patrón y obtendrás un NaN.' };
    if (d.cls === 'nan')
      return {
        tone: 'warn' as const,
        text: f.kind === 'fn' ? 'En E4M3 solo $S.1111.111$ es NaN y no hay infinitos: el exponente 1111 con otra fracción son números normales (hasta 448).' : 'Exponente todo a unos y fracción no nula: NaN. Los bits de la fracción son su «carga» (payload) y no cambian su significado.',
      };
    if (f.kind === 'fn' && d.E === 2 ** f.ebits - 1) return { tone: 'info' as const, text: 'En IEEE este exponente estaría reservado para $\\infty$ y NaN; E4M3 lo usa para números normales y gana una binada: su máximo es 448.' };
    return null;
  })();

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setFk('fp32');
        setPreset('0.1');
        setText('0.1');
        setAsked(0.1);
        setBits(bitsOf(roundTo(0.1, FMT.fp32), FMT.fp32));
      }}
      hint={english ? 'Click any bit to change it, or enter a decimal. Try “pattern + 1” on the largest finite and largest subnormal values.' : 'Pulsa cualquier bit para cambiarlo, o escribe un decimal. Prueba «patrón + 1» sobre el mayor finito y sobre el mayor subnormal.'}
      controls={
        <>
          <Segmented
            label={english ? 'Format' : 'Formato'}
            value={fk}
            options={[
              { value: 'fp32', label: 'FP32' },
              { value: 'fp16', label: 'FP16' },
              { value: 'bf16', label: 'BF16' },
              { value: 'e4m3', label: 'E4M3' },
            ]}
            onChange={(k) => changeFormat(k)}
          />
          <Select label={english ? 'Go to' : 'Ir a'} value={preset} options={PRESETS.map((p) => ({ value: p.value, label: english ? EN_PRESET[p.value] ?? p.label : p.label }))} onChange={(k) => choosePreset(k)} />
          <ControlGroup title={english ? 'Enter a decimal' : 'Escribe un decimal'}>
            <input
              type="text"
              inputMode="decimal"
              value={text}
              aria-label={english ? 'decimal rounded to the format' : 'número decimal que se redondea al formato'}
              onChange={(e) => applyText(e.target.value)}
              placeholder={english ? 'for example 0.1 or 6.5e-5' : 'por ejemplo 0.1 o 6.5e-5'}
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
          </ControlGroup>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => step(-1)}>{english ? 'pattern − 1' : 'patrón − 1'}</Button>
            <Button variant="primary" onClick={() => step(1)}>
              {english ? 'pattern + 1' : 'patrón + 1'}
            </Button>
            <Button onClick={() => step(d.sign ? -(2 ** (N - 1)) : 2 ** (N - 1))}>{english ? 'change sign' : 'cambiar signo'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Hexadecimal pattern' : 'Patrón en hexadecimal'} value={toHex(bits, N)} />
          <Readout label={english ? 'Class' : 'Clase'} value={english ? EN_CLASS[d.cls] : CLASS_LABEL[d.cls]} emphasis={d.cls !== 'normal'} />
          <Readout label={english ? `Stored exponent $E$ and actual $e = E - ${B}$` : `Exponente almacenado $E$ y real $e = E - ${B}$`} value={d.cls === 'normal' ? `${d.E} ${english ? 'and' : 'y'} ${String(d.E - B).replace('-', '−')}` : d.cls === 'subnormal' || d.cls === 'zero' ? `0 (${english ? 'uses' : 'se usa'} e = ${String(1 - B).replace('-', '−')})` : `${d.E} (${english ? 'reserved' : 'reservado'})`} />
          <Readout label={english ? 'Previous float' : 'Flotante anterior'} value={down === null ? (english ? '(none)' : '(ninguno)') : sci(down, 9)} />
          <Readout label={english ? 'Next float' : 'Flotante siguiente'} value={up === null ? (english ? '(none)' : '(ninguno)') : sci(up, 9)} />
          <Readout label={english ? 'ulp (spacing in this binade)' : 'ulp (espaciado en esta binada)'} value={finite ? `${sci(u, 4)} = 2^${Math.log2(u)}`.replace('-', '−') : (english ? '(undefined)' : '(no definido)')} />
          {asked !== null && relErr !== null && <Readout label={english ? `Relative error versus ${text || 'input'}` : `Error relativo frente a ${text || 'lo escrito'}`} value={relErr === 0 ? (english ? '0 (exact)' : '0 (exacto)') : sci(relErr, 3)} emphasis />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: narrow ? 2 : 3 }} role="group" aria-label={english ? `the ${N} bits of the pattern` : `los ${N} bits del patrón`}>
        {Array.from({ length: N }, (_, i) => (
          <button
            key={`${fk}-${i}`}
            type="button"
            style={cell(i)}
            onClick={() => flip(i)}
            aria-label={`bit ${N - 1 - i} (${fieldOf(i) === 'sign' ? (english ? 'sign' : 'signo') : fieldOf(i) === 'exp' ? (english ? 'exponent' : 'exponente') : (english ? 'fraction' : 'fracción')}): ${bin[i]}`}
            aria-pressed={bin[i] === '1'}
          >
            {bin[i]}
          </button>
        ))}
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: english ? 'sign $s$ (1 bit)' : 'signo $s$ (1 bit)', color: C_SIGN, kind: 'area' },
            { label: english ? `biased exponent $E$ (${f.ebits} bits, bias ${B})` : `exponente sesgado $E$ (${f.ebits} bits, sesgo ${B})`, color: C_EXP, kind: 'area' },
            { label: english ? `fraction $f$ (${m} bits)` : `fracción $f$ (${m} bits)`, color: C_FRAC, kind: 'area' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.6rem', overflowX: 'auto', minWidth: 0 }}>
        <LiveTex tex={narrow && (d.cls === 'normal' || d.cls === 'subnormal') ? tex.replace(/ = [^=]*$/, '') : tex} />
      </div>
      <div style={{ marginTop: '0.25rem', fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--ink)', overflowWrap: 'anywhere', minWidth: 0 }}>
        <span style={{ color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>{english ? 'Exact stored value: ' : 'Valor exacto almacenado: '}</span>
        {abbrevDecimal(exactDecimal(v), narrow ? 46 : 120)}
      </div>
    </Widget>
  );
}

function texNum(v: number): string {
  const s = sci(v, 8);
  return s.replace(/−/g, '-').replace(/·10\^(-?\d+)/, '\\cdot 10^{$1}').replace('∞', '\\infty');
}
