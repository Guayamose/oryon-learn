import { useMemo, useState } from 'react';
import { Widget, Select, Readout, Callout, RichText } from '@/widgets/kit';
import { fx, useNarrow } from './lib';

/*
  Interactivo 5 de m04-l04: σ(X) como información (lema de Doob-Dynkin en un espacio finito).
  Pregunta: ¿qué sucesos puede decidir quien solo conoce X, y qué variables Y puede calcular a partir de X?
  Ω son los 8 resultados de tres lanzamientos. Los puntos con el mismo valor de X forman un átomo de σ(X); σ(X) son
  todas las uniones de átomos. Una variable Y es σ(X)-medible exactamente cuando es constante en cada átomo, y
  entonces Y = g(X) con g leída de la tabla. Si no, un átomo concreto es el contraejemplo.
*/

const OMEGA = ['000', '001', '010', '011', '100', '101', '110', '111'];
const heads = (w: string) => [...w].filter((c) => c === '1').length;

const XS: Record<string, { label: string; f: (w: string) => string }> = {
  const: { label: 'X = 0 (constante)', f: () => '0' },
  first: { label: 'X = primer lanzamiento', f: (w) => w[0] },
  two: { label: 'X = caras en los 2 primeros', f: (w) => String(heads(w.slice(0, 2))) },
  heads: { label: 'X = número de caras', f: (w) => String(heads(w)) },
  parity: { label: 'X = paridad de las caras', f: (w) => String(heads(w) % 2) },
  id: { label: 'X = la tirada completa', f: (w) => w },
};
const YS: Record<string, { label: string; f: (w: string) => string }> = {
  atleast2: { label: 'Y = 1[al menos 2 caras]', f: (w) => (heads(w) >= 2 ? '1' : '0') },
  first: { label: 'Y = primer lanzamiento', f: (w) => w[0] },
  last: { label: 'Y = último lanzamiento', f: (w) => w[2] },
  heads: { label: 'Y = número de caras', f: (w) => String(heads(w)) },
  parity: { label: 'Y = paridad de las caras', f: (w) => String(heads(w) % 2) },
  equal: { label: 'Y = 1[los tres iguales]', f: (w) => (w[0] === w[1] && w[1] === w[2] ? '1' : '0') },
};
/** «a, b y c» */
const listar = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-8)', 'var(--viz-4)', 'var(--viz-6)'];

export default function SigmaInformation() {
  const [xk, setXk] = useState('heads');
  const [yk, setYk] = useState('atleast2');
  const narrow = useNarrow();

  const info = useMemo(() => {
    const X = XS[xk].f;
    const Y = YS[yk].f;
    const map = new Map<string, string[]>();
    OMEGA.forEach((w) => map.set(X(w), [...(map.get(X(w)) ?? []), w]));
    const atoms = [...map.entries()].map(([x, ws]) => ({ x, ws, ys: [...new Set(ws.map(Y))] }));
    const ok = atoms.every((a) => a.ys.length === 1);
    const bad = atoms.find((a) => a.ys.length > 1);
    const entropy = atoms.reduce((s, a) => s - (a.ws.length / 8) * Math.log2(a.ws.length / 8), 0);
    const yVals = new Set(OMEGA.map(Y)).size;
    return { atoms, ok, bad, entropy, yVals };
  }, [xk, yk]);

  const k = info.atoms.length;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setXk('heads');
        setYk('atleast2');
      }}
      hint="Cambia $X$ para ver cómo se parte $\Omega$ en átomos, y cambia $Y$ para comprobar si se puede calcular a partir de $X$."
      controls={
        <>
          <Select label="Lo que conoces: $X$" value={xk} options={Object.keys(XS).map((key) => ({ value: key, label: XS[key].label }))} onChange={setXk} />
          <Select label="Lo que quieres calcular: $Y$" value={yk} options={Object.keys(YS).map((key) => ({ value: key, label: YS[key].label }))} onChange={setYk} />
        </>
      }
      readouts={
        <>
          <Readout label="Átomos de $\sigma(X)$" value={String(k)} />
          <Readout label="Sucesos de $\sigma(X)$" value={`2${'⁰¹²³⁴⁵⁶⁷⁸⁹'[k]} = ${2 ** k}`} />
          <Readout label="Entropía de $X$"value={`${fx(info.entropy, 2)} de 3 bits`} />
          <Readout label="$\sigma(Y) \subseteq \sigma(X)$" value={info.ok ? 'sí' : 'no'} emphasis />
          <Callout tone={info.ok ? 'good' : 'warn'}>
            <RichText
              text={
                info.ok
                  ? '$Y$ es constante en cada átomo: es $\\sigma(X)$-medible y vale $Y = g(X)$ con la tabla $g$ que muestran las cajas.'
                  : `Dos tiradas con el mismo $X = ${info.bad!.x}$ dan $Y$ distinto (${listar(info.bad!.ws.filter((w, i, a) => a.findIndex((v) => YS[yk].f(v) === YS[yk].f(w)) === i))}): $X$ no basta para decidir $Y$.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0, padding: '0.35rem 0.2rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.5rem 0.1rem' }}>
          <RichText text="$\Omega = \{000, \dots, 111\}$ (1 = cara), con $\Pr$ uniforme. Cada caja es un átomo $\{X = x\}$; bajo cada tirada, el valor de $Y$" />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
          {info.atoms.map((a, i) => {
            const bad = a.ys.length > 1;
            const c = COLORS[i % COLORS.length];
            return (
              <div
                key={a.x}
                style={{
                  borderWidth: 2,
                  borderStyle: 'solid',
                  borderColor: c,
                  borderRadius: 10,
                  padding: '0.35rem 0.45rem 0.4rem',
                  background: 'var(--surface-2)',
                  minWidth: 0,
                  flex: narrow ? '1 1 7rem' : '0 1 auto',
                }}
              >
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>
                  X = {a.x}
                  {a.ws.length > 1 ? `  (${a.ws.length} tiradas)` : ''}
                </div>
                <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                  {a.ws.map((w) => (
                    <div key={w} style={{ textAlign: 'center', minWidth: '2.1rem' }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: 'var(--ink)' }}>{w}</div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', fontWeight: 700, color: bad ? 'var(--danger-ink)' : 'var(--ink-2)', borderTop: '1px solid var(--line)', marginTop: 2, paddingTop: 1 }}>{YS[yk].f(w)}</div>
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: '0.72rem', marginTop: '0.3rem', color: bad ? 'var(--danger-ink)' : 'var(--ink-2)', fontWeight: 600 }}>
                  {bad ? `Y toma ${a.ys.join(' y ')}` : `g(${a.x}) = ${a.ys[0]}`}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Widget>
  );
}
