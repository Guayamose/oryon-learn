import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, LiveTex, Button, Player, useStepper, Legend, r2, useWidth } from '@/widgets/kit';
import { pair, tri, gcd, unpairB, unpairFloat, pairB, groupDigits } from './lib';

/*
  El zigzag de Cantor.
  Pregunta: ¿cómo se numeran todos los pares de naturales sin dejarse ninguno ni repetir?
  Las celdas (x, y) de ℕ × ℕ se recorren por diagonales x + y = w, y la celda recibe el número
  π(x, y) = T_w + y, con T_w = w(w+1)/2. El lector toca una celda para ver su número, o escribe un número (de cualquier
  tamaño, con enteros exactos) para ver su celda. La lectura en coma flotante muestra cómo falla la inversa ingenua
  con sqrt a partir de unos 9·10^15. En modo fracciones la misma rejilla numera ℚ⁺ saltándose las repetidas.
*/

const C_PATH = 'var(--viz-1)';
const C_SEL = 'var(--viz-2)';
const C_BAD = 'var(--viz-8)';
type Mode = 'pairs' | 'frac';

const PRESETS: { label: string; n: string }[] = [
  { label: '32', n: '32' },
  { label: '10⁶', n: '1000000' },
  { label: '≈ 9·10¹⁵', n: '9007199321849855' },
];

/**
 * Interactivo 4 de m01-l03: el emparejamiento de Cantor π(x, y) = (x+y)(x+y+1)/2 + y recorrido por diagonales, su
 * inversa con raíz entera exacta (y el fallo de la versión con coma flotante) y la enumeración de ℚ⁺.
 */
export default function PairingZigzag({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [mode, setMode] = useState<Mode>('pairs');
  const [text, setText] = useState('32');
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const N = w < 480 ? 6 : 8;
  const total = tri(N); // celdas de las diagonales completas
  const stepper = useStepper(total + 1, { interval: 260, startAtEnd: true });
  const step = Math.min(stepper.step, total);

  const nBig = useMemo(() => {
    const t = text.replace(/[\s_. ]/g, '');
    return /^\d{1,60}$/.test(t) ? BigInt(t) : null;
  }, [text]);
  const inv = nBig !== null ? unpairB(nBig) : null;
  const fl = nBig !== null ? unpairFloat(nBig) : null;
  const flOk = !!(inv && fl && fl.x === inv.x && fl.y === inv.y);
  const flRoundTrip = fl && nBig !== null && fl.x >= 0n && fl.y >= 0n ? pairB(fl.x, fl.y) === nBig : false;
  const selXY: [number, number] | null = inv && inv.x < BigInt(N) && inv.y < BigInt(N) ? [Number(inv.x), Number(inv.y)] : null;

  /* ------------------------------ fracciones ------------------------------ */
  const fracRank = useMemo(() => {
    const m = new Map<string, number>();
    let k = 0;
    const maxPi = pair(N - 1, N - 1);
    for (let n = 0; n <= maxPi; n++) {
      const u = unpairB(BigInt(n));
      const x = Number(u.x);
      const y = Number(u.y);
      if (gcd(x + 1, y + 1) === 1) m.set(`${x},${y}`, k++);
    }
    return m;
  }, [N]);

  /* ------------------------------ geometría ------------------------------ */
  const pad = 30;
  const cs = Math.max(34, Math.min(58, Math.floor((w - pad - 12) / N)));
  const gw = cs * N;
  const width = gw + pad + 12;
  const height = gw + pad + 14;
  const X0 = pad;
  const Y0 = 10 + gw; // borde inferior de la rejilla (y crece hacia arriba)
  const cxOf = (x: number) => r2(X0 + (x + 0.5) * cs);
  const cyOf = (y: number) => r2(Y0 - (y + 0.5) * cs);

  // orden de recorrido de las celdas reveladas
  const order: [number, number][] = [];
  for (let n = 0; n < step; n++) {
    const u = unpairB(BigInt(n));
    const x = Number(u.x);
    const y = Number(u.y);
    if (mode === 'frac' && gcd(x + 1, y + 1) !== 1) continue;
    order.push([x, y]);
  }
  const segs: { a: [number, number]; b: [number, number]; jump: boolean }[] = [];
  for (let k = 1; k < order.length; k++) segs.push({ a: order[k - 1], b: order[k], jump: order[k][0] + order[k][1] !== order[k - 1][0] + order[k - 1][1] || order[k][1] - order[k - 1][1] !== 1 });
  const last = order[order.length - 1];
  const selW = selXY ? selXY[0] + selXY[1] : -1;

  const choose = (x: number, y: number) => {
    setText(String(pair(x, y)));
  };

  const big = (b: bigint) => groupDigits(b.toString());
  const tex = inv
    ? String.raw`\pi(${big(inv.x)}, ${big(inv.y)}) = \underbrace{T_{${big(inv.w)}}}_{${big(inv.t)}} + ${big(inv.y)} = ${big(nBig!)}`
    : String.raw`\pi(x, y) = T_{x+y} + y`;

  const inputStyle: CSSProperties = {
    minWidth: 0,
    width: '100%',
    padding: '0.35rem 0.5rem',
    borderRadius: 'var(--r-sm)',
    border: `1.5px solid ${nBig === null ? C_BAD : 'var(--line-strong)'}`,
    background: 'var(--surface)',
    color: 'var(--ink)',
    fontFamily: 'var(--font-mono)',
    fontSize: 'var(--text-sm)',
    userSelect: 'text',
    WebkitUserSelect: 'text',
  };

  const fracSel = selXY && mode === 'frac' ? { p: selXY[0] + 1, q: selXY[1] + 1 } : null;

  return (
    <Widget locale={locale}
      hint={tr("Toca una celda para ver su número, o escribe un número para encontrar su celda.")}
      onReset={() => {
        setMode('pairs');
        setText('32');
        stepper.setPlaying(false);
        stepper.setStep(total);
      }}
      controls={
        <>
          <Segmented
            label={tr("Celdas")}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'pairs', label: tr("Pares $(x, y)$") },
              { value: 'frac', label: tr("Fracciones") },
            ]}
          />
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600 }}>
              <RichText text={tr("Número $n$ (hasta 60 cifras)")} />
            </span>
            <input type="text" inputMode="numeric" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} aria-label={tr("Número n")} aria-invalid={nBig === null} style={inputStyle} />
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {PRESETS.map((p) => (
              <Button key={p.n} onClick={() => setText(p.n)}>
                {p.label}
              </Button>
            ))}
          </div>
        </>
      }
      readouts={
        inv && fl ? (
          <>
            <LiveTex tex={tex} />
            <Readout label={tr("diagonal $w = x + y$")} value={big(inv.w)} />
            <Readout label={tr("$(x, y)$ con raíz entera")} value={`(${big(inv.x)}, ${big(inv.y)})`} emphasis />
            <Readout label={tr("$(x, y)$ con sqrt en coma flotante")} value={`(${big(fl.x)}, ${big(fl.y)})`} color={flOk ? undefined : C_BAD} />
            <Callout tone={flOk ? 'info' : 'warn'}>
              <RichText
                text={
                  flOk
                    ? fracSel
                      ? fracRank.has(`${selXY![0]},${selXY![1]}`)
                        ? (en ? `The cell is fraction $${fracSel.p}/${fracSel.q}$, positive rational number ${fracRank.get(`${selXY![0]},${selXY![1]}`)} in the list (counting from 0).` : `La celda es la fracción $${fracSel.p}/${fracSel.q}$, el racional positivo número ${fracRank.get(`${selXY![0]},${selXY![1]}`)} de la lista (contando desde 0).`)
                        : `$${fracSel.p}/${fracSel.q} = ${fracSel.p / gcd(fracSel.p, fracSel.q)}/${fracSel.q / gcd(fracSel.p, fracSel.q)}$ ${en ? 'appeared earlier, so the enumeration skips it' : 'ya apareció antes: la enumeración se la salta'}.`
                      : (en ? 'Both inverses agree. $T_w = w(w+1)/2$ counts cells on previous diagonals, and $y$ is the position within diagonal $w$.' : 'Las dos inversas coinciden. $T_w = w(w+1)/2$ cuenta las celdas de las diagonales anteriores, e $y$ es la posición dentro de la diagonal $w$.')
                    : en ? `Floating point fails: $8n + 1$ does not fit exactly in 53 bits, rounding $\\sqrt{8n + 1}$ across an integer and yielding diagonal $w = ${big(fl.w)}$ instead of $${big(inv.w)}$. ${flRoundTrip ? '' : tr("El resultado ni siquiera es un par de naturales que vuelva a dar $n$.")}` : `La coma flotante falla: $8n + 1$ no cabe exactamente en 53 bits, el redondeo de $\\sqrt{8n + 1}$ cae al otro lado de un entero y sale la diagonal $w = ${big(fl.w)}$ en vez de $${big(inv.w)}$. ${flRoundTrip ? '' : tr("El resultado ni siquiera es un par de naturales que vuelva a dar $n$.")}`
                }
              />
            </Callout>
          </>
        ) : (
          <Callout tone="warn">
            <RichText text={tr("Escribe un número natural de hasta 60 cifras (solo dígitos).")} />
          </Callout>
        )
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${r2(width)} ${r2(height)}`} width="100%" style={{ display: 'block', maxWidth: r2(width), margin: '0 auto', touchAction: 'manipulation' }} role="img" aria-label={tr("Recorrido de Cantor por las diagonales de N × N")}>
          <defs>
            <marker id="pz-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto" markerUnits="userSpaceOnUse">
              <path d="M0,0 L10,5 L0,10 z" fill={C_PATH} />
            </marker>
          </defs>
          {/* celdas */}
          {Array.from({ length: N }, (_, y) =>
            Array.from({ length: N }, (_, x) => {
              const wv = x + y;
              const isSel = selXY && selXY[0] === x && selXY[1] === y;
              const sameDiag = wv === selW;
              const fill = isSel ? C_SEL : sameDiag ? C_SEL : wv % 2 ? C_PATH : 'var(--ink-3)';
              const op = isSel ? 0.34 : sameDiag ? 0.14 : wv % 2 ? 0.07 : 0.05;
              return (
                <g key={`${x},${y}`} onClick={() => choose(x, y)} style={{ cursor: 'pointer' }}>
                  <rect x={r2(X0 + x * cs + 1)} y={r2(Y0 - (y + 1) * cs + 1)} width={cs - 2} height={cs - 2} rx={5} fill={fill} fillOpacity={op} stroke={isSel ? C_SEL : 'var(--line)'} strokeWidth={isSel ? 2.2 : 1} />
                </g>
              );
            }),
          )}
          {/* recorrido, por debajo de los números */}
          {segs.map((s, k) => (
            <line
              key={k}
              x1={cxOf(s.a[0])}
              y1={cyOf(s.a[1])}
              x2={cxOf(s.b[0])}
              y2={cyOf(s.b[1])}
              stroke={C_PATH}
              strokeWidth={s.jump ? 1.3 : 2.4}
              strokeDasharray={s.jump ? '4 4' : undefined}
              opacity={s.jump ? 0.45 : 0.7}
              strokeLinecap="round"
              pointerEvents="none"
              markerEnd={k === segs.length - 1 ? 'url(#pz-arrow)' : undefined}
            />
          ))}
          {last && <circle cx={cxOf(last[0])} cy={cyOf(last[1])} r={5} fill={C_PATH} pointerEvents="none" />}
          {/* números de las celdas, con halo para leerse sobre el recorrido */}
          {Array.from({ length: N }, (_, y) =>
            Array.from({ length: N }, (_, x) => {
              const n = pair(x, y);
              const wv = x + y;
              const inPath = n < step;
              const reduced = gcd(x + 1, y + 1) === 1;
              const isSel = selXY && selXY[0] === x && selXY[1] === y;
              const dim = mode === 'frac' && !reduced;
              return (
                <g key={`t${x},${y}`} pointerEvents="none" stroke="var(--surface)" strokeWidth={3.5} strokeLinejoin="round" paintOrder="stroke">
                  {mode === 'pairs' ? (
                    <text x={cxOf(x)} y={r2(cyOf(y) + 4.5)} textAnchor="middle" fontSize={cs < 42 ? 12.5 : 14} fontFamily="var(--font-mono)" fill={inPath || wv >= N ? (wv >= N ? 'var(--ink-3)' : 'var(--ink)') : 'var(--ink-3)'} fontWeight={isSel ? 700 : 450}>
                      {n}
                    </text>
                  ) : (
                    <>
                      <text x={cxOf(x)} y={r2(cyOf(y) + 4.5)} textAnchor="middle" fontSize={cs < 42 ? 12 : 13.5} fontFamily="var(--font-mono)" fill={dim ? 'var(--ink-3)' : 'var(--ink)'} textDecoration={dim ? 'line-through' : undefined} opacity={dim ? 0.75 : 1}>
                        {x + 1}/{y + 1}
                      </text>
                      {!dim && fracRank.has(`${x},${y}`) && (
                        <text x={r2(X0 + x * cs + 5)} y={r2(Y0 - (y + 1) * cs + 12)} fontSize={9} fontFamily="var(--font-mono)" fill="var(--ink-2)" strokeWidth={2}>
                          {fracRank.get(`${x},${y}`)}
                        </text>
                      )}
                    </>
                  )}
                </g>
              );
            }),
          )}
          {/* ejes */}
          {Array.from({ length: N }, (_, i) => (
            <g key={i} pointerEvents="none">
              <text x={cxOf(i)} y={r2(Y0 + 14)} textAnchor="middle" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-mono)">
                {mode === 'frac' ? i + 1 : i}
              </text>
              <text x={r2(X0 - 8)} y={r2(cyOf(i) + 4)} textAnchor="end" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-mono)">
                {mode === 'frac' ? i + 1 : i}
              </text>
            </g>
          ))}
          <text x={r2(X0 + gw - 2)} y={r2(Y0 + 14)} textAnchor="end" fontSize={12} fontStyle="italic" fill="var(--ink-2)" fontFamily="var(--font-serif, serif)" dx={14}>
            {mode === 'frac' ? 'p' : 'x'}
          </text>
          <text x={r2(X0 - 8)} y={8} textAnchor="end" fontSize={12} fontStyle="italic" fill="var(--ink-2)" fontFamily="var(--font-serif, serif)">
            {mode === 'frac' ? 'q' : 'y'}
          </text>
        </svg>
        <div style={{ display: 'grid', gap: '0.45rem', marginTop: '0.5rem', minWidth: 0 }}>
          <Player locale={locale} stepper={stepper} label={(s) => (s >= total ? tr("completo") : `${s} ${en ? "cells" : "celdas"}`)} />
          <Legend
            items={[
              { label: tr("recorrido por diagonales"), color: C_PATH, kind: 'line' },
              { label: tr("salto a la diagonal siguiente"), color: C_PATH, kind: 'dash' },
              { label: tr("celda elegida y su diagonal"), color: C_SEL, kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
