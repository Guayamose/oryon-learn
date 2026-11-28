import { useMemo, useState, type PointerEvent } from 'react';
import { Widget, ControlGroup, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { simulateMarket, runStrategy, usedDays, fillSource, mean, num, r2, pathOf, niceTicks, useElementWidth, useNarrow, WARMUP, type LeakConfig } from './lib';

/*
  Interactivo 1 de m00-l10: la señal que veía el futuro.
  Pregunta: ¿cuánto de una curva de capital espectacular puede salir solo de errores de alineación temporal?
  Precios: paseo aleatorio sin deriva (ninguna señal causal tiene ventaja). Estrategia: mitad tendencia (pendiente de
  una media móvil de 5 días) y mitad valor (distancia del precio a su media, en desviaciones típicas). Cuatro
  interruptores introducen las cuatro fugas clásicas; la tira inferior marca qué datos usa la posición de un día
  concreto y cuáles eran todavía futuro en el momento de decidir.
*/

const C_DATA = 'var(--viz-1)';
const C_LEAK = 'var(--viz-8)';
const C_REF = 'var(--ink-3)';
const SEEDS = 40;
const NO_LEAKS: LeakConfig = { noShift: false, centered: false, globalNorm: false, bfill: false };
const START: LeakConfig = { noShift: true, centered: false, globalNorm: false, bfill: false };

export default function LookaheadLeak({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [cfg, setCfg] = useState<LeakConfig>(START);
  const [seed, setSeed] = useState(3);
  const market = useMemo(() => simulateMarket(seed), [seed]);
  const n = market.price.length;
  const firstGap = useMemo(() => {
    for (let t = 120; t < n - 10; t++) if (!market.observed[t] && market.observed[t - 1]) return t;
    return 150;
  }, [market, n]);
  const [tau, setTau] = useState<number | null>(null);
  const day = tau ?? firstGap - 3;
  const [ref, W] = useElementWidth<HTMLDivElement>();
  const narrow = useNarrow();

  const res = useMemo(() => runStrategy(market, cfg), [market, cfg]);
  const clean = useMemo(() => runStrategy(market, NO_LEAKS), [market]);
  const avg = useMemo(() => {
    const s: number[] = [];
    for (let k = 0; k < SEEDS; k++) s.push(runStrategy(simulateMarket(1000 + k), cfg).sharpe);
    return mean(s);
  }, [cfg]);
  const leaky = cfg.noShift || cfg.centered || cfg.globalNorm || cfg.bfill;

  /* ------------------------------ geometría ------------------------------ */
  const ML = narrow ? 34 : 44;
  const MR = 10;
  const pw = Math.max(200, W - ML - MR);
  const xA = (t: number) => ML + (t / (n - 1)) * pw;
  const yA0 = 18;
  const hA = narrow ? 84 : 104;
  const yB0 = yA0 + hA + 30;
  const hB = narrow ? 120 : 150;
  const prices = market.price;
  const pMin = Math.min(...prices);
  const pMax = Math.max(...prices);
  const yA = (p: number) => yA0 + hA - ((p - pMin) / (pMax - pMin || 1)) * hA;
  const eqAll = [...res.equity, ...clean.equity].map((v) => v * 100);
  const eMin = Math.min(0, ...eqAll);
  const eMax = Math.max(1, ...eqAll);
  const yB = (v: number) => yB0 + hB - ((v * 100 - eMin) / (eMax - eMin)) * hB;
  const yS0 = yB0 + hB + 44;
  const span = narrow ? 7 : 9;
  const cells = 2 * span + 1;
  const cw = Math.min(34, (W - 2 * 8) / cells);
  const sx0 = (W - cells * cw) / 2;
  const H = yS0 + cw + (cfg.globalNorm ? 58 : 40);

  const used = usedDays(market, cfg, day);
  const decision = day - 1; // la posición que cobra el retorno de day se fija en el cierre de day − 1
  const nFuture = used.filter((j) => j > decision).length;
  const fill = fillSource(market.observed, cfg.bfill);

  const onPointer = (e: PointerEvent<SVGRectElement>) => {
    if (e.type === 'pointerdown') (e.target as Element).setPointerCapture?.(e.pointerId);
    else if (!(e.buttons & 1)) return;
    const rect = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const t = Math.round(((e.clientX - rect.left - ML) / pw) * (n - 1));
    setTau(Math.max(WARMUP + 1, Math.min(n - span - 1, t)));
  };

  const set = (k: keyof LeakConfig) => (v: boolean) => {
    setCfg((c) => ({ ...c, [k]: v }));
    // bfill solo actúa en los días sin dato: la tira salta al primer hueco para que se vea
    if (k === 'bfill' && v && market.observed[day - 1]) setTau(firstGap + 1);
  };
  const gaps: [number, number][] = [];
  for (let t = 0; t < n; t++) {
    if (!market.observed[t]) {
      const a = t;
      while (t < n && !market.observed[t]) t++;
      gaps.push([a, t - 1]);
    }
  }

  const sharpeColor = leaky ? C_LEAK : undefined;
  const eqPath = pathOf(res.equity.map((v, t) => [xA(t), yB(v)]));
  const cleanPath = pathOf(clean.equity.map((v, t) => [xA(t), yB(v)]));
  const pricePath = pathOf(prices.map((p, t) => [xA(t), market.observed[t] ? yA(p) : NaN]));
  const filledPath = pathOf(prices.map((_, t) => [xA(t), fill[t] >= 0 ? yA(prices[fill[t]]) : NaN]));
  const fs = narrow ? 10 : 11;

  return (
    <Widget
      onReset={() => {
        setCfg(START);
        setSeed(3);
        setTau(null);
      }}
      hint={en ? 'Toggle leaks and compare with the gray curve (no leaks). Click or drag on the plots to choose the day inspected in the strip below.' : 'Activa y desactiva las fugas y compara con la curva gris (sin fugas). Pulsa o arrastra sobre las gráficas para elegir el día que inspecciona la tira inferior.'}
      controls={
        <>
          <ControlGroup title={en ? 'Alignment errors' : 'Errores de alineación'}>
            <Toggle label={en ? 'Without `shift(1)`: trade at the same close' : 'Sin `shift(1)`: se ejecuta al mismo cierre'} checked={cfg.noShift} onChange={set('noShift')} color={C_LEAK} />
            <Toggle label={en ? 'Centered moving average' : 'Media móvil centrada'} checked={cfg.centered} onChange={set('centered')} color={C_LEAK} />
            <Toggle label={en ? 'Normalize using the full sample' : 'Normalizar con toda la muestra'} checked={cfg.globalNorm} onChange={set('globalNorm')} color={C_LEAK} />
            <Toggle label={en ? 'Fill gaps with `bfill`' : 'Rellenar huecos con `bfill`'} checked={cfg.bfill} onChange={set('bfill')} color={C_LEAK} />
          </ControlGroup>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              onClick={() => {
                setSeed((s) => s + 1);
                setTau(null);
              }}
            >
              {en ? 'Another market' : 'Otro mercado'}
            </Button>
            <Button onClick={() => setCfg(NO_LEAKS)}>{en ? 'Remove all' : 'Quitar todas'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Annualized Sharpe (this market)' : 'Sharpe anualizado (este mercado)'} value={num(res.sharpe, 2)} color={sharpeColor} emphasis />
          <Readout label={en ? `Mean Sharpe over ${SEEDS} markets` : `Sharpe medio en ${SEEDS} mercados`} value={num(avg, 2)} color={sharpeColor} />
          <Readout label={en ? 'No leaks, this market' : 'Sin fugas, este mercado'} value={num(clean.sharpe, 2)} />
          <Readout label={en ? 'Correct days' : 'Días acertados'} value={`${num(res.hit * 100, 1)} %`} />
          <Readout label={en ? `Future data used on day ${day}` : `Datos futuros usados el día ${day}`} value={cfg.globalNorm ? `${nFuture} + ${en ? 'the full sample' : 'toda la muestra'}` : String(nFuture)} color={nFuture || cfg.globalNorm ? C_LEAK : undefined} />
          <Callout tone={leaky ? 'warn' : 'good'}>
            <RichText
              text={
                leaky
                  ? (en ? 'Price follows a random walk: no causal rule can win on average. The red curve’s advantage over the gray curve comes from data unavailable at decision time.' : 'El precio es un paseo aleatorio: ninguna regla causal puede ganar en promedio. Todo lo que la curva roja tiene por encima de la gris sale de datos que no existían al decidir.')
                  : (en ? 'Without leaks, mean Sharpe is near 0, as expected for a random walk. Individual market outcomes are noise.' : 'Sin fugas, el Sharpe medio ronda 0, como debe ser sobre un paseo aleatorio. Lo que ves en cada mercado es ruido.')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${r2(W)} ${r2(H)}`} width="100%" style={{ display: 'block', touchAction: 'pan-y' }} role="img" aria-label={en ? 'Price, equity curve and data used for one day’s position' : 'Precio, curva de capital y datos usados por la posición de un día'}>
          <defs>
            <pattern id="ll-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" stroke="var(--ink-3)" strokeWidth="1.2" opacity="0.5" />
            </pattern>
          </defs>
          {/* panel A: precio */}
          <text x={ML} y={yA0 - 6} fontSize={fs + 0.5} fontWeight={600} fill="var(--ink-2)">
            {en ? 'Price (random walk) · bands: missing days' : 'Precio (paseo aleatorio) · bandas: días sin dato'}
          </text>
          {gaps.map(([a, b]) => (
            <rect key={a} x={r2(xA(a - 0.5))} y={yA0} width={r2(Math.max(1.5, xA(b + 0.5) - xA(a - 0.5)))} height={hA} fill="url(#ll-hatch)" />
          ))}
          {niceTicks(pMin, pMax, 3).map((v) => (
            <g key={v}>
              <line x1={ML} x2={ML + pw} y1={r2(yA(v))} y2={r2(yA(v))} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={ML - 5} y={r2(yA(v) + 3.5)} textAnchor="end" fontSize={fs - 0.5} fill="var(--viz-text)">
                {Math.round(v)}
              </text>
            </g>
          ))}
          <path d={filledPath} fill="none" stroke={cfg.bfill ? C_LEAK : 'var(--ink-3)'} strokeWidth={1.2} strokeDasharray="3 2" opacity={0.9} />
          <path d={pricePath} fill="none" stroke={C_DATA} strokeWidth={1.4} />

          {/* panel B: capital */}
          <text x={ML} y={yB0 - 8} fontSize={fs + 0.5} fontWeight={600} fill="var(--ink-2)">
            {en ? 'Cumulative return (log, %)' : 'Rentabilidad acumulada (log, %)'}
          </text>
          {niceTicks(eMin, eMax, 4).map((v) => (
            <g key={v}>
              <line x1={ML} x2={ML + pw} y1={r2(yB(v / 100))} y2={r2(yB(v / 100))} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={1} />
              <text x={ML - 5} y={r2(yB(v / 100) + 3.5)} textAnchor="end" fontSize={fs - 0.5} fill="var(--viz-text)">
                {num(v, 0)}
              </text>
            </g>
          ))}
          <path d={cleanPath} fill="none" stroke={C_REF} strokeWidth={1.6} strokeDasharray="5 3" />
          <path d={eqPath} fill="none" stroke={leaky ? C_LEAK : C_DATA} strokeWidth={2} />

          {/* día inspeccionado */}
          <line x1={r2(xA(day))} x2={r2(xA(day))} y1={yA0} y2={yB0 + hB} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="2 2" />
          <circle cx={r2(xA(day))} cy={r2(yB(res.equity[day]))} r={3.5} fill={leaky ? C_LEAK : C_DATA} />
          <rect x={ML} y={yA0} width={pw} height={yB0 + hB - yA0} fill="transparent" style={{ cursor: 'ew-resize' }} onPointerDown={onPointer} onPointerMove={onPointer} />

          {/* tira: qué datos usa la posición que cobra el retorno del día τ */}
          <text x={8} y={yS0 - 24} fontSize={fs + 0.5} fontWeight={600} fill="var(--ink-2)">
            {en ? `Data used by the position earning day ${day} return` : `Datos que usa la posición que cobra el retorno del día ${day}`}
          </text>
          {Array.from({ length: cells }, (_, i) => {
            const j = day - span + i;
            const x = sx0 + i * cw;
            const isUsed = used.includes(j);
            const fut = j > decision;
            const obs = market.observed[j];
            return (
              <g key={i}>
                <rect
                  x={r2(x + 1.5)}
                  y={yS0}
                  width={r2(cw - 3)}
                  height={r2(cw - 3)}
                  rx={3}
                  fill={!obs ? 'url(#ll-hatch)' : isUsed ? (fut ? C_LEAK : C_DATA) : 'transparent'}
                  fillOpacity={isUsed ? 0.85 : 1}
                  stroke={isUsed ? (fut ? C_LEAK : C_DATA) : 'var(--line-strong)'}
                  strokeWidth={isUsed ? 1.5 : 1}
                />
                {(i % 2 === span % 2 || !narrow) && (
                  <text x={r2(x + cw / 2)} y={r2(yS0 + cw + 10)} textAnchor="middle" fontSize={fs - 1} fill={j === day ? 'var(--ink)' : 'var(--viz-text)'} fontWeight={j === day ? 700 : 400}>
                    {j === day ? 'τ' : j - day > 0 ? `+${j - day}` : `−${day - j}`}
                  </text>
                )}
              </g>
            );
          })}
          {/* línea de decisión entre τ−1 y τ */}
          <line x1={r2(sx0 + span * cw)} x2={r2(sx0 + span * cw)} y1={yS0 - 14} y2={yS0 + cw + 2} stroke="var(--ink)" strokeWidth={2} />
          <text x={r2(sx0 + span * cw - 4)} y={yS0 - 6} textAnchor="end" fontSize={fs - 1} fill="var(--ink-2)">
            {en ? 'decision (close τ−1)' : 'decisión (cierre τ−1)'}
          </text>
          <text x={r2(sx0 + span * cw + 4)} y={yS0 - 6} fontSize={fs - 1} fill={C_LEAK}>
            {en ? 'future' : 'futuro'}
          </text>
          {cfg.globalNorm && (
            <text x={r2(W / 2)} y={r2(yS0 + cw + 32)} textAnchor="middle" fontSize={fs} fontWeight={600} fill={C_LEAK}>
              {en ? `… and all ${n} sample days, through global mean and deviation` : `… y los ${n} días de la muestra, por la media y la desviación globales`}
            </text>
          )}
        </svg>
        <div style={{ padding: '0.35rem 0.25rem 0' }}>
          <Legend
            items={[
              { label: en ? (leaky ? 'strategy with leaks' : 'strategy') : (leaky ? 'estrategia con fugas' : 'estrategia'), color: leaky ? C_LEAK : C_DATA, kind: 'line' },
              { label: en ? 'same strategy without leaks' : 'misma estrategia sin fugas', color: C_REF, kind: 'dash' },
              { label: en ? (cfg.bfill ? 'gap price, bfill' : 'gap price, ffill') : (cfg.bfill ? 'precio en los huecos, con bfill' : 'precio en los huecos, con ffill'), color: cfg.bfill ? C_LEAK : 'var(--ink-3)', kind: 'dash' },
              { label: en ? 'data known at decision time' : 'dato conocido al decidir', color: C_DATA, kind: 'area' },
              { label: en ? 'future data' : 'dato del futuro', color: C_LEAK, kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
