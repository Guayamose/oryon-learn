import RabinKarpRollingEnglish from './RabinKarpRolling.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Button, Readout, Legend, Player, useStepper, RichText, useWidth, rng, num } from '@/widgets/kit';
import { Field, PRIMES_RK, px, rkHashes, rkMeanFalse } from './lib';

/*
  Interactivo de m08-l12: Rabin-Karp con hash rodante.
  Cada ventana del texto tiene un hash polinómico módulo p; la banda inferior colorea las ventanas: verde si el hash coincide
  y la ventana es de verdad igual al patrón, rojo si el hash coincide pero la ventana es distinta (falso positivo).
  Con p pequeño las colisiones se ven; la lectura final compara los falsos positivos medidos con la cota (m - 1)/p por ventana.
*/

function RabinKarpRollingSpanish() {
  const [text, setText] = useState('abracadabra abracadabra cadabra');
  const [pat, setPat] = useState('abra');
  const [p, setP] = useState(13);
  const [base, setBase] = useState(5);
  const [seed, setSeed] = useState(1);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);

  const t = text.slice(0, 34);
  const pt = pat.slice(0, 10);
  const m = pt.length;
  const n = t.length;
  const b = Math.min(Math.max(2, base), p - 1);
  const { hp, wins, top, codes, injective } = useMemo(() => rkHashes(t, pt, b, p), [t, pt, b, p]);
  const count = Math.max(1, wins.length);
  const stepper = useStepper(count, { interval: 700 });
  const s = Math.min(stepper.step, count - 1);
  const cur = wins[s];

  const hits = wins.filter((x) => x.hit).length;
  const real = wins.filter((x) => x.real).length;
  const falsePos = hits - real;

  // media exacta de falsos positivos con la base uniforme en {0, ..., p - 1} (se recorren todas las bases)
  const avgFalse = useMemo(() => rkMeanFalse(t, pt, p), [t, pt, p]);
  const bound = wins.length ? ((wins.length - real) * (m - 1)) / p : 0;

  const randomBase = () => {
    const nx = seed + 1;
    setSeed(nx);
    setBase(rng(nx * 7919).int(2, p - 1));
  };
  const reset = () => {
    setText('abracadabra abracadabra cadabra');
    setPat('abra');
    setP(13);
    setBase(5);
    setSeed(1);
    stepper.reset();
  };

  const mg = { l: 14, r: 14 };
  const plotW = w - mg.l - mg.r;
  const cw = Math.min(28, plotW / Math.max(n, 10));
  const ch = Math.min(28, Math.max(22, cw * 1.05));
  const fs = Math.max(8.5, Math.min(13, cw * 0.55));
  const yText = 24;
  const yWin = yText + ch + 24;
  const H = yWin + ch + 22;
  const code = (c: string) => (codes[c] ?? 0) % p;
  const showNum = cw >= (String(p - 1).length + 0.6) * 5.6;
  const next = wins[s + 1];

  const hexLike = (v: number) => String(v);
  const upd =
    cur && next
      ? String.raw`h_{${s + 1}} = \big((${cur.hash} - ${code(t[s])}\cdot ${top})\cdot ${b} + ${code(t[s + m])}\big) \bmod ${p} = ${next.hash}`
      : '';

  const msg = !cur
    ? 'Escribe un texto y un patrón no vacíos (el patrón no puede ser más largo que el texto).'
    : cur.hit
      ? cur.real
        ? `Ventana ${s}: «${t.slice(s, s + m)}». El hash coincide con $H(P) = ${hp}$ y al verificar carácter a carácter es una ocurrencia real.`
        : `Ventana ${s}: «${t.slice(s, s + m)}». El hash coincide con $H(P) = ${hp}$ pero la ventana es distinta del patrón: un falso positivo. Hay que verificar siempre.`
      : `Ventana ${s}: «${t.slice(s, s + m)}», hash ${cur.hash} ≠ ${hp}. Se descarta en $\\bigO(1)$, sin mirar los caracteres.`;

  return (
    <Widget
      onReset={reset}
      hint="Con p pequeño verás colisiones. Cambia la base y observa que los falsos positivos varían de una base a otra, pero su media sobre todas las bases no supera la cota: por eso la base debe ser aleatoria."
      controls={
        <>
          <Field label="Texto (máx. 34)" value={text} onChange={(v) => { setText(v); stepper.reset(); }} maxLength={34} />

          <Field label="Patrón (máx. 10)" value={pat} onChange={(v) => { setPat(v); stepper.reset(); }} maxLength={10} />
          <Select<string>
            label="Módulo $p$"
            value={String(p)}
            onChange={(v) => {
              const np = Number(v);
              setP(np);
              setBase((x) => Math.min(Math.max(2, x), np - 1));
            }}
            options={PRIMES_RK.map((q) => ({ value: String(q), label: String(q) }))}
          />
          <Slider label="Base $b$" value={b} min={2} max={Math.max(3, p - 1)} step={1} onChange={setBase} format={(v) => String(v)} color="var(--viz-2)" />
          <Button onClick={randomBase}>Base aleatoria</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Hash del patrón $H(P)$" value={String(hp)} color="var(--viz-1)" emphasis />
          <Readout label="Ventanas" value={String(wins.length)} />
          <Readout label="Ocurrencias reales" value={String(real)} color="var(--viz-3)" />
          <Readout label="Falsos positivos (esta base)" value={String(falsePos)} color="var(--viz-8)" emphasis />
          <Readout label="Falsos positivos medios (todas las bases)" value={num(avgFalse, 2)} color="var(--viz-5)" />
          <Readout label="Cota de la media" value={num(bound, 2)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label="Texto con la ventana de Rabin-Karp y los hashes de cada ventana" style={{ display: 'block', maxWidth: '100%' }}>
          <text x={mg.l} y={14} style={{ font: '600 0.74rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            Texto y ventana actual
          </text>
          {t.split('').map((c, i) => {
            const inWin = cur && i >= s && i < s + m;
            return (
              <g key={`c${i}`}>
                <rect x={px(mg.l + i * cw + 0.5)} y={yText} width={px(cw - 1)} height={ch} rx={3} fill={inWin ? 'color-mix(in srgb, var(--viz-1) 22%, var(--viz-surface))' : 'var(--viz-surface)'} stroke={inWin ? 'var(--viz-1)' : 'var(--viz-grid)'} strokeWidth={inWin ? 1.8 : 1} />
                <text x={px(mg.l + i * cw + cw / 2)} y={yText + ch / 2} textAnchor="middle" dominantBaseline="central" style={{ font: `600 ${fs}px var(--font-mono)`, fill: 'var(--ink)' }}>
                  {c === ' ' ? '␣' : c}
                </text>
              </g>
            );
          })}
          <text x={mg.l} y={yWin - 6} style={{ font: '600 0.74rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {'Hash de la ventana que empieza en cada posición'}
          </text>
          {wins.map((x) => {
            const isCur = x.start === s;
            const fill = x.hit ? (x.real ? 'color-mix(in srgb, var(--viz-3) 55%, var(--viz-surface))' : 'color-mix(in srgb, var(--viz-8) 50%, var(--viz-surface))') : 'var(--surface-sunken)';
            return (
              <g key={`w${x.start}`} style={{ cursor: 'pointer' }} onClick={() => { stepper.setPlaying(false); stepper.setStep(x.start); }}>
                <rect x={px(mg.l + x.start * cw + 0.5)} y={yWin + 4} width={px(cw - 1)} height={ch} rx={3} fill={fill} stroke={isCur ? 'var(--viz-1)' : x.hit ? (x.real ? 'var(--viz-3)' : 'var(--viz-8)') : 'var(--viz-grid)'} strokeWidth={isCur ? 2.6 : 1} />
                {showNum && (
                  <text x={px(mg.l + x.start * cw + cw / 2)} y={yWin + 4 + ch / 2} textAnchor="middle" dominantBaseline="central" style={{ font: `600 ${Math.max(8, fs - 1.5)}px var(--font-mono)`, fill: 'var(--ink)' }}>
                    {hexLike(x.hash)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: 'ocurrencia real', color: 'var(--viz-3)', kind: 'area' },
            { label: 'falso positivo (hash igual, texto distinto)', color: 'var(--viz-8)', kind: 'area' },
            { label: 'ventana descartada por el hash', color: 'var(--ink-muted)', kind: 'area' },
          ]}
        />
        {cur && wins.length > 1 && (
          <div style={{ marginTop: '0.5rem' }}>
            <Player stepper={stepper} label={(k) => `ventana ${k} / ${wins.length - 1}`} />
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '3em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={msg} />
          {!injective && <div style={{ color: 'var(--danger-ink)' }}>Hay tantos símbolos distintos como p o más: dos símbolos distintos comparten valor y la cota del teorema no se aplica. Sube p.</div>}
          {upd && (
            <div style={{ marginTop: '0.25rem', overflowX: 'auto' }}>
              <RichText text={`Actualización en $\\bigO(1)$ con $b^{m-1} \\bmod p = ${top}$: $${upd}$`} />
            </div>
          )}
        </div>
      </div>
    </Widget>
  );
}


export default function RabinKarpRolling({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <RabinKarpRollingEnglish /> : <RabinKarpRollingSpanish />;
}
