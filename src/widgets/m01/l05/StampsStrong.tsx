import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Callout, RichText, useWidth, r2 } from '@/widgets/kit';
import { gcd, representations } from './lib';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 4 de m01-l05: sellos de p y q céntimos e inducción fuerte con varios casos base.
  Pregunta: ¿por qué la inducción fuerte para «todo importe ≥ 18 se paga con sellos de 4 y 7» necesita cuatro casos
  base, y de dónde sale el 17?
  Los importes se colocan en filas de p (el sello pequeño): cada columna es una clase de restos módulo p y el paso
  inductivo n − p ⇒ n es «la casilla de arriba». En cuanto una columna tiene una casilla pagable, todas las de debajo
  lo son. Los p importes consecutivos que siguen al mayor imposible son los casos base. Al pulsar un importe se ve la
  cadena de llamadas de la demostración (y del algoritmo recursivo) hasta un caso base, y su descomposición.
*/

const BASE = 'var(--viz-2)';
const IND = 'var(--viz-1)';
const MULT = 'var(--viz-5)';

export default function StampsStrong({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [a, setA] = useState(4);
  const [b, setB] = useState(7);
  const [sel, setSel] = useState<number | null>(30);
  const [ref, width] = useWidth<HTMLDivElement>(520, 260);

  const p = Math.min(a, b);
  const q = Math.max(a, b);
  const g = gcd(p, q);
  const coprime = g === 1;
  const F = coprime ? (p === 1 ? -1 : p * q - p - q) : null;
  const rows = coprime ? Math.max(5, Math.ceil((Math.max(F!, 0) + 2 * p + 1) / p) + 1) : 8;
  const total = rows * p;
  const rep = useMemo(() => representations(p, q, total), [p, q, total]);

  const W = Math.max(260, Math.min(width, 520));
  const cell = Math.min(54, (W - 8) / p);
  const gridW = cell * p;
  const ox = r2((W - gridW) / 2);
  const oy = 20;
  const H = r2(oy + rows * cell + 6);

  const isBase = (n: number) => coprime && F !== null && n > F && n <= F + p;
  const chain: number[] = [];
  if (sel !== null && sel < total) {
    let m = sel;
    chain.push(m);
    if (coprime && F !== null && sel > F + p) {
      while (m > F + p) {
        m -= p;
        chain.push(m);
      }
    }
  }
  const selRep = sel !== null && sel < total ? rep[sel] : null;

  const click = (n: number) => setSel(n === sel ? null : n);

  const decomposition = selRep
    ? `${sel} = ${p}·${selRep[0]} + ${q}·${selRep[1]}`
    : sel !== null
      ? `${sel} ${en ? 'cannot be paid' : 'no se puede pagar'}`
      : en ? 'select an amount' : 'pulsa un importe';

  const chainText =
    chain.length > 1
      ? chain.join(' ← ')
      : sel === null
        ? en ? 'select an amount' : 'pulsa un importe'
        : !coprime || F === null
          ? en ? 'no base cases' : 'no hay casos base'
          : isBase(sel)
            ? `${sel} ${en ? 'is a base case' : 'es caso base'}`
            : `${sel} ≤ ${F}: ${en ? 'outside the induction' : 'fuera de la inducción'}`;

  return (
    <Widget
      locale={locale}
      layout="side"
      onReset={() => {
        setA(4);
        setB(7);
        setSel(30);
      }}
      hint={en ? 'Select an amount to see the strong induction chain. Change the stamps and look for the pattern of the largest impossible amount.' : 'Pulsa un importe para ver la cadena de la inducción fuerte. Cambia los sellos y busca el patrón del mayor imposible.'}
      controls={
        <>
          <Slider label={en ? 'Small stamp' : 'Sello pequeño'} value={a} min={2} max={7} step={1} onChange={(v) => setA(v)} format={(v) => `${v} c`} color={IND} />
          <Slider label={en ? 'Large stamp' : 'Sello grande'} value={b} min={3} max={11} step={1} onChange={(v) => setB(v)} format={(v) => `${v} c`} color={MULT} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Largest impossible amount' : 'Mayor imposible'} value={!coprime ? (en ? 'none (infinitely many impossible amounts)' : 'no existe (infinitos imposibles)') : `${F} = ${p}·${q} − ${p} − ${q}`} emphasis />
          <Readout label={en ? 'Base cases' : 'Casos base'} value={coprime && F !== null ? Array.from({ length: p }, (_, i) => F + 1 + i).join(', ') : en ? 'none' : 'ninguno'} color={BASE} />
          <Readout label={en ? 'Payment' : 'Pago'} value={decomposition} />
          <Readout label={en ? 'Chain' : 'Cadena'} value={chainText} />
          {!coprime && (
            <Callout tone="warn">
              <RichText text={en ? `$\\gcd(${p}, ${q}) = ${g}$: only multiples of ${g} can be paid. No tail of consecutive amounts is payable, so no base cases are possible.` : `$\\gcd(${p}, ${q}) = ${g}$: solo se pagan múltiplos de ${g}. Ninguna cola de importes consecutivos es pagable, así que no hay casos base posibles.`} />
            </Callout>
          )}
          {coprime && (
            <Callout tone="info">
              <RichText text={en ? `Each column is a residue class modulo ${p}. Its first payable cell is a multiple of ${q} (magenta dot); from there, adding a stamp of ${p} moves down one row. The largest impossible amount is just above the latest multiple of ${q}, $${q}\\cdot${p - 1} = ${q * (p - 1)}$.` : `Cada columna es una clase de restos módulo ${p}. Su primera casilla pagable es un múltiplo de ${q} (punto magenta); desde ahí, sumar un sello de ${p} baja una fila. El mayor imposible está justo encima del múltiplo de ${q} más tardío, $${q}\\cdot${p - 1} = ${q * (p - 1)}$.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? `Amounts from 0 to ${total - 1} in rows of ${p}` : `Importes de 0 a ${total - 1} en filas de ${p}`} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
          {Array.from({ length: total }, (_, n) => {
            const r = Math.floor(n / p);
            const cidx = n % p;
            const x = r2(ox + cidx * cell);
            const y = r2(oy + r * cell);
            const ok = rep[n] !== null;
            const base = isBase(n);
            const induct = coprime && F !== null && n > F + p;
            const inChain = chain.includes(n);
            const isF = n === F;
            const fill = base ? BASE : induct ? IND : ok ? 'var(--surface-2)' : 'var(--surface)';
            const fillOp = base ? 0.32 : induct ? 0.16 : 1;
            return (
              <g key={n} onClick={() => click(n)} style={{ cursor: 'pointer' }}>
                <rect x={r2(x + 1.5)} y={r2(y + 1.5)} width={r2(cell - 3)} height={r2(cell - 3)} rx={5} fill={fill} fillOpacity={fillOp} stroke={inChain ? 'var(--ink)' : isF ? 'var(--danger-ink)' : ok ? 'var(--line-strong)' : 'var(--line)'} strokeWidth={inChain ? 2.25 : isF ? 2 : 1} strokeDasharray={!ok && !isF ? '3 2' : undefined} />
                <text x={r2(x + cell / 2)} y={r2(y + cell / 2 + 0.5)} textAnchor="middle" dominantBaseline="middle" fontSize={cell < 30 ? 10 : 12} fontWeight={inChain || isF ? 700 : 500} fill={ok ? 'var(--ink)' : 'var(--danger-ink)'} style={{ fontFamily: 'var(--font-mono)', textDecoration: ok ? undefined : 'line-through' }}>
                  {n}
                </text>
                {ok && n % q === 0 && n / q < p &&<circle cx={r2(x + cell - 7)} cy={r2(y + 7)} r={2.6} fill={MULT} />}
              </g>
            );
          })}
          {/* cabecera: resto módulo p de cada columna */}
          {Array.from({ length: p }, (_, j) => (
            <text key={`h${j}`} x={r2(ox + j * cell + cell / 2)} y={10} textAnchor="middle" dominantBaseline="middle" fontSize={10} fill="var(--ink-2)">
              {cell < 34 ? `${j}` : `${en ? 'remainder' : 'resto'} ${j}`}
            </text>
          ))}
          {/* flechas de la cadena */}
          {chain.slice(0, -1).map((n, i) => {
            const m = chain[i + 1];
            const cx = r2(ox + (n % p) * cell + cell * 0.18);
            const y1 = r2(oy + Math.floor(m / p) * cell + cell * 0.78);
            const y2 = r2(oy + Math.floor(n / p) * cell + cell * 0.22);
            return (
              <g key={`a${n}`} stroke="var(--ink)" strokeWidth={1.4} fill="none" pointerEvents="none">
                <line x1={cx} y1={y1} x2={cx} y2={y2} />
                <path d={`M ${r2(cx - 3)} ${r2(y2 - 4)} L ${cx} ${y2} L ${r2(cx + 3)} ${r2(y2 - 4)}`} />
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'base case' : 'caso base', color: BASE, kind: 'area' },
            { label: en ? 'proved by the step' : 'demostrado por el paso', color: IND, kind: 'area' },
            { label: en ? `first payable in its column (multiple of ${q})` : `primer pagable de su columna (múltiplo de ${q})`, color: MULT, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
