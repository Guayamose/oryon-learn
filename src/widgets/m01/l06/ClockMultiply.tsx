import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, Tex, Legend, useWidth, r2 } from '@/widgets/kit';
import { gcd, mod, modInverse, phi, cycles } from './lib';
import type { Locale } from '@/lib/i18n';

/*
  Multiplicar en un reloj.
  Pregunta: ¿cuándo se puede dividir entre a en Z_n?
  El reloj tiene n horas; la multiplicación por a dibuja una flecha de x a a·x mod n. Si mcd(a, n) = 1 las flechas
  forman una permutación (cada hora recibe exactamente una, coloreadas por ciclos) y el inverso es la hora cuya flecha
  cae en 1. Si d = mcd(a, n) > 1, cada hora alcanzada recibe d flechas y n − n/d horas no reciben ninguna: la
  multiplicación pierde información y la división falla. Con «Resolver» se ve que a·x ≡ b tiene 0 o d soluciones.
*/

const PALETTE = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-6)', 'var(--viz-4)', 'var(--viz-8)'];
const C_MISS = 'var(--viz-4)';
const C_SOL = 'var(--viz-8)';
const C_UNIT = 'var(--accent)';

const N0 = 10;
const A0 = 3;

/** Interactivo 3 de m01-l06: la multiplicación por a en Z_n como flechas entre las horas de un reloj. */
export default function ClockMultiply({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(N0);
  const [a, setA] = useState(A0);
  const [solve, setSolve] = useState(false);
  const [b, setB] = useState(4);
  const [units, setUnits] = useState(false);
  const [ref, w] = useWidth<HTMLDivElement>(480, 280);

  const aa = Math.min(a, n - 1);
  const bb = Math.min(b, n - 1);
  const img = Array.from({ length: n }, (_, x) => mod(aa * x, n));
  const d = gcd(aa, n);
  const bij = d === 1;
  const inv = modInverse(aa, n);
  const hits = Array<number>(n).fill(0);
  img.forEach((y) => hits[y]++);
  const imageSize = hits.filter((h) => h > 0).length;
  const sols = img.map((y, x) => (y === bb ? x : -1)).filter((x) => x >= 0);
  const cyc = bij ? cycles(img) : [];
  const cycleOf = new Map<number, number>();
  cyc.forEach((c, ci) => c.forEach((x) => cycleOf.set(x, ci)));
  const nontrivial = cyc.filter((c) => c.length > 1);
  // color estable por ciclo (los puntos fijos van en tinta neutra)
  const cycColor = new Map<number, string>();
  nontrivial.forEach((c, t) => cycColor.set(cyc.indexOf(c), PALETTE[t % PALETTE.length]));
  const imgIndex = new Map<number, number>();
  [...new Set(img)].sort((p, q) => p - q).forEach((y, t) => imgIndex.set(y, t));

  /* ------------------------------ geometría ------------------------------ */
  const size = Math.min(w, 420);
  const cx = size / 2;
  const cy = size / 2;
  const R = size / 2 - 34;
  const hourR = n > 18 ? 11 : 13;
  const ang = (x: number) => -Math.PI / 2 + (2 * Math.PI * x) / n;
  const P = (x: number, rad = R): [number, number] => [r2(cx + rad * Math.cos(ang(x))), r2(cy + rad * Math.sin(ang(x)))];

  const arrowColor = (x: number) => {
    if (bij) return cycColor.get(cycleOf.get(x) ?? -1) ?? 'var(--ink-3)';
    return PALETTE[(imgIndex.get(img[x]) ?? 0) % PALETTE.length];
  };
  const chord = (x: number) => {
    const y = img[x];
    const [x1, y1] = P(x);
    const [x2, y2] = P(y);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L = Math.hypot(dx, dy) || 1;
    const ux = dx / L;
    const uy = dy / L;
    const sx = x1 + ux * (hourR + 2);
    const sy = y1 + uy * (hourR + 2);
    const ex = x2 - ux * (hourR + 5);
    const ey = y2 - uy * (hourR + 5);
    // curvatura hacia el centro, proporcional a la longitud: las cuerdas opuestas no se tapan
    const mx = (sx + ex) / 2 + (cx - (sx + ex) / 2) * 0.18;
    const my = (sy + ey) / 2 + (cy - (sy + ey) / 2) * 0.18;
    return `M${r2(sx)},${r2(sy)} Q${r2(mx)},${r2(my)} ${r2(ex)},${r2(ey)}`;
  };
  const markerIds = PALETTE.map((_, t) => `ck-${t}`);

  /* ------------------------------ textos ------------------------------ */
  const collapsePair = (() => {
    if (bij || aa === 0) return null;
    // dos horas distintas con la misma imagen: 0 y n/d
    return [0, n / d] as const;
  })();
  const story = bij
    ? `$\\gcd(${aa}, ${n}) = 1$: cada hora recibe exactamente una flecha, así que $x \\mapsto ${aa}x$ es una permutación de $\\Z_{${n}}$ y se puede deshacer. El inverso es la hora cuya flecha cae en $1$: $${aa} \\cdot ${inv} = ${aa * (inv ?? 0)} \\equiv 1$.${nontrivial.length ? ` Los colores son los ciclos de la permutación.` : ''}`
    : aa === 0
      ? 'Multiplicar por $0$ lleva todas las horas a $0$: la información se pierde por completo.'
      : `$\\gcd(${aa}, ${n}) = ${d}$: por ejemplo, $${aa} \\cdot 0 \\equiv ${aa} \\cdot ${collapsePair![1]} \\equiv 0$. Cada hora alcanzada recibe ${d} flechas (las de un mismo color) y solo se alcanzan los ${imageSize} múltiplos de ${d}. No existe $${aa}^{-1}$: dividir entre $${aa}$ no tiene sentido en $\\Z_{${n}}$.`;
  const solveText =
    sols.length === 0
      ? `$${aa}x \\equiv ${bb} \\pmod{${n}}$ no tiene solución: $${bb}$ no es múltiplo de $\\gcd(${aa}, ${n}) = ${d}$, así que ninguna flecha llega.`
      : `$${aa}x \\equiv ${bb} \\pmod{${n}}$ tiene ${sols.length === 1 ? 'una solución' : `${sols.length} soluciones`}: $x \\in \\{${sols.join(', ')}\\}$.${sols.length > 1 ? ` Son $${d} = \\gcd(${aa}, ${n})$, separadas ${n / d === 1 ? 'una hora' : `${n / d} horas`} entre sí.` :bij ? ` Es $x = ${aa}^{-1} \\cdot ${bb} = ${inv} \\cdot ${bb} \\bmod ${n}$.` : ''}`;
  const englishStory = bij
    ? `$\\gcd(${aa}, ${n}) = 1$: each hour receives exactly one arrow, so $x \\mapsto ${aa}x$ is a permutation of $\\Z_{${n}}$ and can be reversed. The inverse is the hour whose arrow points to $1$: $${aa} \\cdot ${inv} = ${aa * (inv ?? 0)} \\equiv 1$.${nontrivial.length ? ' The colors represent the cycles of the permutation.' : ''}`
    : aa === 0 ? 'Multiplying by $0$ takes every hour to $0$: information is completely lost.'
      : `$\\gcd(${aa}, ${n}) = ${d}$: for example, $${aa} \\cdot 0 \\equiv ${aa} \\cdot ${collapsePair![1]} \\equiv 0$. Each reached hour receives ${d} arrows (of the same color) and only the ${imageSize} multiples of ${d} are reached. There is no $${aa}^{-1}$: division by $${aa}$ is not defined in $\\Z_{${n}}$.`;
  const englishSolve = sols.length === 0
    ? `$${aa}x \\equiv ${bb} \\pmod{${n}}$ has no solution: $${bb}$ is not a multiple of $\\gcd(${aa}, ${n}) = ${d}$, so no arrow arrives.`
    : `$${aa}x \\equiv ${bb} \\pmod{${n}}$ has ${sols.length === 1 ? 'one solution' : `${sols.length} solutions`}: $x \\in \\{${sols.join(', ')}\\}$.${sols.length > 1 ? ` There are $${d} = \\gcd(${aa}, ${n})$ solutions, ${n / d === 1 ? 'one hour' : `${n / d} hours`} apart.` : bij ? ` It is $x = ${aa}^{-1} \\cdot ${bb} = ${inv} \\cdot ${bb} \\bmod ${n}$.` : ''}`;

  /* ------------------------------ tira de dos líneas ------------------------------ */
  const cw = Math.max(13, Math.min(30, Math.floor((w - 56) / n)));
  const stripW = 56 + cw * n;
  const fs = cw < 17 ? 10 : 12;

  return (
    <Widget
      locale={locale}
      hint={en ? 'Adjust $a$ and $n$. Find which values of $a$ give a permutation and which make arrows collide.' : 'Mueve $a$ y $n$. Busca qué valores de $a$ dan una permutación y cuáles hacen chocar las flechas.'}
      onReset={() => {
        setN(N0);
        setA(A0);
        setSolve(false);
        setB(4);
        setUnits(false);
      }}
      controls={
        <>
          <Slider label={en ? 'Hours $n$' : 'Horas $n$'} value={n} min={2} max={24} step={1} onChange={(v) => setN(v)} />
          <Slider label={en ? 'Multiply by $a$' : 'Multiplicar por $a$'} value={aa} min={0} max={n - 1} step={1} onChange={setA} color="var(--viz-1)" />
          <Toggle label={en ? 'Solve $a x \\equiv b$' : 'Resolver $a x \\equiv b$'} checked={solve} onChange={setSolve} color={C_SOL} />
          {solve && <Slider label="$b$" value={bb} min={0} max={n - 1} step={1} onChange={setB} color={C_SOL} />}
          <Toggle label={en ? 'Mark the units' : 'Marcar las unidades'} checked={units} onChange={setUnits} color={C_UNIT} />
        </>
      }
      readouts={
        <>
          <Readout label="$\gcd(a, n)$" value={`${d}`} emphasis />
          <Readout label={en ? 'Is $x \\mapsto ax$ bijective?' : '¿$x \\mapsto ax$ es biyectiva?'} value={bij ? (en ? 'yes' : 'sí') : 'no'} color={bij ? undefined : 'var(--viz-8)'} />
          <Readout label="$a^{-1} \bmod n$" value={inv === null ? (en ? 'does not exist' : 'no existe') : `${inv}`} />
          <Readout label={en ? 'Hours reached' : 'Horas alcanzadas'} value={`${imageSize} ${en ? 'of' : 'de'} ${n}`} />
          {units && <Readout label={en ? 'Units $\\varphi(n)$' : 'Unidades $\\varphi(n)$'} value={`${phi(n)}`} color={C_UNIT} />}
          <Callout tone={bij ? 'good' : 'warn'}>
            <RichText text={en ? (solve ? englishSolve : englishStory) : (solve ? solveText : story)} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={en ? `Multiplication by ${aa} in Z_${n} drawn as clock arrows` : `Multiplicación por ${aa} en Z_${n} dibujada como flechas en un reloj`} style={{ display: 'block', margin: '0 auto' }}>
          <defs>
            {PALETTE.map((c, t) => (
              <marker key={t} id={markerIds[t]} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
                <path d="M0,0 L10,5 L0,10 z" fill={c} />
              </marker>
            ))}
            <marker id="ck-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--ink-3)" />
            </marker>
          </defs>
          <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--line)" strokeWidth={1} />
          {img.map((y, x) => {
            const c = arrowColor(x);
            const t = PALETTE.indexOf(c);
            const dim = solve && y !== bb;
            if (y === x) {
              const [lx, ly] = P(x, R + hourR + 9);
              return <circle key={`a${x}`} cx={lx} cy={ly} r={6} fill="none" stroke={c} strokeWidth={1.6} opacity={dim ? 0.25 : 0.9} />;
            }
            return <path key={`a${x}`} d={chord(x)} fill="none" stroke={c} strokeWidth={dim ? 1.2 : 1.9} opacity={dim ? 0.22 : 0.9} markerEnd={`url(#${t >= 0 ? markerIds[t] : 'ck-ink'})`} />;
          })}
          {Array.from({ length: n }, (_, x) => {
            const [hx, hy] = P(x);
            const miss = hits[x] === 0;
            const isSol = solve && sols.includes(x);
            const isB = solve && x === bb;
            const isUnit = units && gcd(x, n) === 1;
            const isInv = !solve && bij && x === inv;
            return (
              <g key={`h${x}`}>
                <circle cx={hx} cy={hy} r={hourR} fill="var(--surface)" />
                <circle
                  cx={hx}
                  cy={hy}
                  r={hourR}
                  fill={isUnit ? C_UNIT : 'var(--surface)'}
                  fillOpacity={isUnit ? 0.18 : 1}
                  stroke={isSol ? C_SOL : miss ? C_MISS : isInv ? 'var(--ink)' : 'var(--ink-2)'}
                  strokeWidth={isSol || isInv ? 2.6 : miss ? 2 : 1.4}
                  strokeDasharray={miss && !isSol ? '3 2.5' : undefined}
                />
                {isB && <circle cx={hx} cy={hy} r={hourR + 4} fill="none" stroke={C_SOL} strokeWidth={1.4} strokeDasharray="2 2" />}
                <text x={hx} y={hy} textAnchor="middle" dominantBaseline="central" fontSize={n > 18 ? 10.5 : 12} fontWeight={600} fill="var(--ink)">
                  {x}
                </text>
              </g>
            );
          })}
          <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={15} fill="var(--ink-3)" fontStyle="italic" fontFamily="var(--font-serif, serif)" stroke="var(--surface)" strokeWidth={5} strokeLinejoin="round" paintOrder="stroke">
            {`× ${aa}  (mod ${n})`}
          </text>
        </svg>
        <div style={{ overflowX: 'auto', minWidth: 0, padding: '0.4rem 0 0' }}>
          <svg width={stripW} height={50} viewBox={`0 0 ${stripW} 50`} role="img" aria-label={en ? 'Two-line notation: x and a·x mod n' : 'Notación de dos líneas: x y a·x mod n'} style={{ display: 'block', margin: '0 auto' }}>
            <text x={48} y={15} textAnchor="end" fontSize={11} fill="var(--ink-3)">x</text>
            <text x={48} y={38} textAnchor="end" fontSize={11} fill="var(--ink-3)">{`${aa}x`}</text>
            {img.map((y, x) => {
              const c = arrowColor(x);
              return (
                <g key={`s${x}`}>
                  <text x={r2(56 + cw * x + cw / 2)} y={15} textAnchor="middle" fontSize={fs} fill="var(--ink-2)" fontFamily="var(--font-mono)">
                    {x}
                  </text>
                  <text x={r2(56 + cw * x + cw / 2)} y={38} textAnchor="middle" fontSize={fs} fontWeight={650} fill={c === 'var(--ink-3)' ? 'var(--ink)' : c} fontFamily="var(--font-mono)">
                    {y}
                  </text>
                </g>
              );
            })}
            <line x1={52} x2={stripW} y1={24} y2={24} stroke="var(--line)" />
          </svg>
        </div>
        <div style={{ padding: '0.35rem 0.25rem 0' }}>
          <Legend
            items={[
              { label: bij ? (en ? 'one color per permutation cycle' : 'un color por ciclo de la permutación') : en ? 'arrows reaching the same hour' : 'flechas que llegan a la misma hora', color: 'var(--viz-1)', kind: 'arrow' },
              ...(bij ? [] : [{ label: en ? 'hour with no arrows' : 'hora sin ninguna flecha', color: C_MISS, kind: 'dash' as const }]),
              ...(solve ? [{ label: en ? 'solutions to $a x \\equiv b$' : 'soluciones de $a x \\equiv b$', color: C_SOL, kind: 'dot' as const }] : bij ? [{ label: en ? 'the inverse $a^{-1}$ (its arrow points to 1)' : 'el inverso $a^{-1}$ (su flecha cae en 1)', color: 'var(--ink)', kind: 'dot' as const }] : []),
              ...(units ? [{ label: en ? 'units: $\\gcd(x, n) = 1$' : 'unidades: $\\gcd(x, n) = 1$', color: C_UNIT, kind: 'dot' as const }] : []),
            ]}
          />
        </div>
        <div style={{ textAlign: 'center', fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: '0.2rem' }}>
          <Tex>{bij ? `\\text{${cyc.length} ${en ? 'cycles' : 'ciclos'}: } ${cyc.map((c) => `(${c.join('\\;')})`).join('')}` : `\\text{${en ? 'image' : 'imagen'}} = \\{${[...new Set(img)].sort((p, q) => p - q).join(', ')}\\} = ${d}\\,\\Z_{${n}}`}</Tex>
        </div>
      </div>
    </Widget>
  );
}
