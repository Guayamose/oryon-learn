import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo, useRef, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, Legend, RichText, num, r2, useWidth } from '@/widgets/kit';
import { rationals, mergeIntervals } from './lib';

/*
  Interactivo 5 de m04-l03: cubrir los racionales con longitud total ε.
  Los racionales de [0, 1] se enumeran por denominador: r_1 = 0, r_2 = 1, r_3 = 1/2, r_4 = 1/3, ... y cada r_n se cubre con
  un intervalo de longitud ε/2^n. La suma es como mucho ε, por pequeño que sea. Aun así los racionales son densos. El
  usuario acerca la vista (arrastrar para desplazar, deslizadores para el zoom) y comprueba que siempre quedan huecos:
  el complemento de la unión es un cerrado sin racionales y de medida al menos 1 − ε.
*/

const DEF = { logEps: Math.log10(0.2), Q: 12, z: 0, c: 0.5 };

export default function RationalCover({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [logEps, setLogEps] = useState(DEF.logEps);
  const [Q, setQ] = useState(DEF.Q);
  const [z, setZ] = useState(DEF.z); // log10 del aumento
  const [c, setC] = useState(DEF.c);
  const [ref, W] = useWidth<HTMLDivElement>(640, 280);
  const drag = useRef<{ x: number; c: number } | null>(null);

  const eps = 10 ** logEps;
  const w = 10 ** -z;
  const lo = Math.max(0, Math.min(1 - w, c - w / 2));
  const hi = lo + w;

  const rats = useMemo(() => rationals(Q), [Q]);
  const N = rats.length;
  const ivs = useMemo(() => rats.map((r, i) => ({ ...r, n: i + 1, len: eps / 2 ** (i + 1) })), [rats, eps]);
  const union = useMemo(
    () => mergeIntervals(ivs.map((r) => [Math.max(0, r.x - r.len / 2), Math.min(1, r.x + r.len / 2)] as [number, number])),
    [ivs],
  );
  const unionLen = union.reduce((s, [a, b]) => s + (b - a), 0);
  const sumLen = eps * (1 - 2 ** -N);

  /* huecos (complemento de la unión en [0, 1]) */
  const gaps = useMemo(() => {
    const g: [number, number][] = [];
    let prev = 0;
    for (const [a, b] of union) {
      if (a > prev) g.push([prev, a]);
      prev = b;
    }
    if (prev < 1) g.push([prev, 1]);
    return g;
  }, [union]);
  const biggest = gaps.reduce((m, g) => (g[1] - g[0] > m[1] - m[0] ? g : m), gaps[0] ?? [0, 1]);

  /* lo que cae en la ventana */
  const inWin = ivs.filter((r) => r.x + r.len / 2 >= lo && r.x - r.len / 2 <= hi);
  const gapsWin = gaps.filter(([a, b]) => b >= lo && a <= hi).map(([a, b]) => [Math.max(a, lo), Math.min(b, hi)] as [number, number]);
  const gapLenWin = gapsWin.reduce((s, [a, b]) => s + (b - a), 0);
  const ratsWin = rats.filter((r) => r.x >= lo && r.x <= hi).length;

  /* geometría */
  const PL = 14;
  const PR = 14;
  const iw = W - PL - PR;
  const X = (v: number) => PL + ((v - lo) / w) * iw;
  const rowY = [30, 80, 128];
  const RH = 22;
  const H = 188;
  const clipX = (v: number) => Math.min(PL + iw, Math.max(PL, X(v)));
  const digits = Math.max(2, Math.ceil(z) + 2);

  const zoomTo = (x: number, width: number) => {
    const ww = Math.min(1, Math.max(1e-7, width));
    setZ(-Math.log10(ww));
    setC(x);
  };

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, c: lo + w / 2 };
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag.current || !e.buttons) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = ((e.clientX - drag.current.x) / rect.width) * W;
    setC(Math.min(1, Math.max(0, drag.current.c - (dx / iw) * w)));
  };

  const tickVals = [lo, lo + w / 2, hi];

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      hint={en?'Lower $\\varepsilon$, raise the maximum denominator and zoom in (drag the diagram to pan). Total length never exceeds $\\varepsilon$ and gaps appear at every scale.':'Baja $\\varepsilon$, sube el denominador máximo y acerca la vista (arrastra sobre el dibujo para desplazarte). La suma de longitudes nunca pasa de $\\varepsilon$ y los huecos aparecen a todas las escalas.'}
      onReset={() => {
        setLogEps(DEF.logEps);
        setQ(DEF.Q);
        setZ(DEF.z);
        setC(DEF.c);
      }}
      controls={
        <>
          <Slider label={en?'Allowed total length $\\varepsilon$':'Longitud total permitida $\\varepsilon$'} value={logEps} min={-3} max={0} step={0.02} onChange={setLogEps} format={() => num(eps, eps < 0.01 ? 4 : 3)} color="var(--viz-1)" />
          <Slider label={en?'Maximum denominator $q$':'Denominador máximo $q$'} value={Q} min={2} max={30} step={1} onChange={setQ} format={(v) => `${v}  (${rationals(v).length} ${en?'rationals':'racionales'})`} color="var(--viz-2)" />
          <Slider label={en?'Magnification':'Aumento'} value={z} min={0} max={6} step={0.02} onChange={setZ} format={() => `×${w >= 1e-2 ? Math.round(1 / w) : (1 / w).toExponential(1).replace('e+', '·10^')}`} color="var(--viz-7)" />
          <Slider label={en?'Window center':'Centro de la ventana'} value={lo + w / 2} min={0} max={1} step={0.0005} onChange={setC} format={(v) => num(v, 4)} color="var(--viz-7)" />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => zoomTo(0.5, 1)}>{en?'Show all':'Ver todo'}</Button>
            <Button onClick={() => zoomTo((biggest[0] + biggest[1]) / 2, 3 * (biggest[1] - biggest[0]))}>{en?'Zoom to largest gap':'Acercar al mayor hueco'}</Button>
            <Button onClick={() => zoomTo(1 / 3, 6 * (eps / 2 ** 4))}>{en?'Zoom to 1/3':'Acercar a 1/3'}</Button>
            <Button onClick={() => zoomTo(0.5, 6 * (eps / 2 ** 3))}>{en?'Zoom to 1/2':'Acercar a 1/2'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en?'rationals covered':'racionales cubiertos'} value={String(N)} />
          <Readout label={en?'sum of lengths $\\sum \\varepsilon/2^n$':'suma de longitudes $\\sum \\varepsilon/2^n$'} value={`${num(sumLen, 5)}  (≤ ε)`} emphasis />
          <Readout label={en?'union measure in $[0,1]$':'medida de la unión en $[0,1]$'} value={num(unionLen, 5)} />
          <Readout label={en?'uncovered part of $[0,1]$':'parte de $[0,1]$ sin cubrir'} value={`≥ ${num(1 - eps, 3)}  (real: ${num(1 - unionLen, 5)})`} />
          <Readout label={en?'in window: uncovered':'en la ventana: sin cubrir'} value={`${num((100 * gapLenWin) / w, 2)} %  ${en?'in':'en'} ${gapsWin.length} ${en?'gap':'hueco'}${gapsWin.length === 1 ? '' : 's'}`} color="var(--viz-3)" />
          <Callout tone="info">
            <RichText text={en?'Rationals are dense yet fit in a union of intervals of total length $\\le \\varepsilon$. As $\\varepsilon$ is arbitrary, $\\lambda^*(\\mathbb{Q} \\cap [0,1]) = 0$.':'Los racionales son densos y, aun así, caben en una unión de intervalos de longitud total $\\le \\varepsilon$. Como $\\varepsilon$ es arbitrario, $\\lambda^*(\\mathbb{Q} \\cap [0,1]) = 0$.'} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'grab' }}
          role="img"
          aria-label={en?'Intervals covering rationals, their union and uncovered gaps in the current window':'Intervalos que cubren los racionales, su unión y los huecos sin cubrir en la ventana actual'}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={() => (drag.current = null)}
        >
          {[
            en?'intervals of length ε/2ⁿ centered on each rational (points)':'intervalos de longitud ε/2ⁿ centrados en cada racional (los puntos)',
            en?'their union':'su unión',
            `${en?'uncovered':'sin cubrir'} (${gapsWin.length} ${en?'gap':'hueco'}${gapsWin.length === 1 ? '' : 's'} ${en?'in the window':'en la ventana'})`,
          ].map((t, i) => (
            <text key={i} x={PL} y={rowY[i] - 6} fontSize={10.5} fill="var(--ink-2)">
              {t}
            </text>
          ))}
          {rowY.map((y, i) => (
            <rect key={i} x={PL} y={y} width={iw} height={RH} rx={3} fill="var(--line)" fillOpacity={0.3} />
          ))}
          {/* fila 1: intervalos individuales y racionales */}
          {inWin.map((r) => {
            const a = clipX(r.x - r.len / 2);
            const b = clipX(r.x + r.len / 2);
            return <rect key={r.n} x={r2(a)} y={rowY[0]} width={r2(Math.max(1, b - a))} height={RH} fill="var(--viz-1)" fillOpacity={0.3} stroke="var(--viz-1)" strokeOpacity={0.6} strokeWidth={0.6} />;
          })}
          {rats
            .filter((r) => r.x >= lo && r.x <= hi)
            .map((r) => (
              <circle key={`${r.p}/${r.q}`} cx={r2(X(r.x))} cy={rowY[0] + RH / 2} r={w < 0.05 ? 2.6 : 1.7} fill="var(--ink)" />
            ))}
          {/* fila 2: la unión */}
          {union
            .filter(([a, b]) => b >= lo && a <= hi)
            .map(([a, b], i) => (
              <rect key={i} x={r2(clipX(a))} y={rowY[1]} width={r2(Math.max(1, clipX(b) - clipX(a)))} height={RH} fill="var(--viz-1)" fillOpacity={0.85} />
            ))}
          {/* fila 3: huecos */}
          {gapsWin.map(([a, b], i) => (
            <rect key={i} x={r2(clipX(a))} y={rowY[2]} width={r2(Math.max(1.2, clipX(b) - clipX(a)))} height={RH} fill="var(--viz-3)" fillOpacity={0.85} />
          ))}
          {/* eje */}
          <line x1={PL} x2={PL + iw} y1={158} y2={158} stroke="var(--ink-3)" />
          {tickVals.map((v, i) => (
            <g key={i}>
              <line x1={r2(X(v))} x2={r2(X(v))} y1={158} y2={163} stroke="var(--ink-3)" />
              <text x={r2(Math.min(PL + iw - 2, Math.max(PL + 2, X(v))))} y={177} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} fontSize={10.5} fill="var(--ink-3)" fontFamily="var(--font-mono)">
                {v.toFixed(digits)}
              </text>
            </g>
          ))}
        </svg>
        <div style={{ marginTop: '0.2rem', fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
          {w < 1 ? (
            <RichText text={`${en?'Window':'Ventana'} $[${lo.toFixed(digits)}, ${hi.toFixed(digits)}]$ ${en?'of width':'de anchura'} $${w >= 0.01 ? num(w, 3) : w.toExponential(1).replace('e-', '\\cdot 10^{-') + '}'}$: contiene ${ratsWin} racional${ratsWin === 1 ? '' : 'es'} de los ${N} cubiertos. Los intervalos menores de un píxel se dibujan como una raya.`} />
          ) : (
            <RichText text={en?'Full view of $[0, 1]$. Initial intervals are large; each subsequent one halves.':'Vista completa de $[0, 1]$. Los primeros intervalos son grandes, los siguientes se reducen a la mitad cada vez.'} />
          )}
        </div>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en?'interval $I_n$ of length $\\varepsilon/2^n$':'intervalo $I_n$ de longitud $\\varepsilon/2^n$', color: 'var(--viz-1)', kind: 'area' },
              { label: en?'rational $r_n$':'racional $r_n$', color: 'var(--ink)', kind: 'dot' },
              { label: en?'uncovered points':'puntos sin cubrir', color: 'var(--viz-3)', kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
