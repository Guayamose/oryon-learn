import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, LineChart, useNarrow, rng, VIZ, num, clamp } from '@/widgets/kit';
import { simulateMatch, sprtBounds, wdl } from './lib';

/*
  Interactivo 5 de m10-l06 (añadido al diseño): ¿cuántas partidas hacen falta para saber si un cambio mejora el motor?
  Modelo explícito: cada partida entre la versión nueva y la vieja se gana, se empata o se pierde con probabilidades
  fijas (lib.ts, wdl): puntuación esperada 1 / (1 + 10^(−Δ/400)) para una diferencia de Elo Δ y una tasa de tablas
  dada. El lector fija Δ y la tasa de tablas y ve, partida a partida, la estimación del Elo con su intervalo del 95 %
  (aproximación normal de la media de puntos) y el logaritmo de la razón de verosimilitudes del SPRT para
  H0: Δ = 0 frente a H1: Δ = Δ1, con la aproximación normal, entre las cotas de Wald para α = β = 0.05.
  Datos: simulación con rng(seed) del kit sobre ese modelo.
*/

const NMAX = 40000;
const EVERY = 10;
const fmtN = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const fmtElo = (x: number) => `${x >= 0 ? '+' : '−'}${num(Math.abs(x), 0)}`;

export default function SprtMatch({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [elo, setElo] = useState(3);
  const [draw, setDraw] = useState(0.6);
  const [elo1, setElo1] = useState(5);
  const [seed, setSeed] = useState(4);
  const narrow = useNarrow();

  const pts = useMemo(() => simulateMatch(elo, draw, NMAX, 0, elo1, rng(seed).uniform, EVERY), [elo, draw, elo1, seed]);
  const [lo, hi] = sprtBounds(0.05, 0.05);
  const stop = pts.find((p) => p.llr <= lo || p.llr >= hi);
  const at = (n: number) => pts.find((p) => p.n >= n)!;
  const probs = wdl(elo, draw);

  const C = 160;
  const eloSeries = [
    {
      name: en ? 'Estimated Elo (band: 95% interval)' : 'Elo estimado (banda: intervalo del 95 %)',
      color: VIZ(1),
      points: pts.map((p) => [p.n, clamp(p.elo, -C, C)] as [number, number]),
      band: pts.map((p) => [p.n, clamp(p.lo, -C, C), clamp(p.hi, -C, C)] as [number, number, number]),
    },
    { name: en ? 'True Elo' : 'Elo verdadero', color: 'var(--ink-2)', dashed: true, points: [[EVERY, elo], [NMAX, elo]] as [number, number][] },
  ];
  const llrSeries = [
    { name: en ? 'log likelihood ratio' : 'log razón de verosimilitudes', color: VIZ(5), points: pts.map((p) => [p.n, clamp(p.llr, -6, 6)] as [number, number]) },
    { name: en ? 'upper bound: accept H1' : 'cota superior: acepta H1', color: VIZ(3), dashed: true, points: [[EVERY, hi], [NMAX, hi]] as [number, number][] },
    { name: en ? 'lower bound: accept H0' : 'cota inferior: acepta H0', color: VIZ(8), dashed: true, points: [[EVERY, lo], [NMAX, lo]] as [number, number][] },
  ];
  const ci = (n: number) => {
    const p = at(n);
    return `${fmtElo(p.elo)} [${fmtElo(p.lo)}, ${fmtElo(p.hi)}]`;
  };
  const verdict = en ? (stop
    ? stop.llr >= hi
      ? { tone: 'good' as const, text: `SPRT **accepts H1** ($\\Delta = ${elo1}$) after ${stop.n} games. With true Elo ${num(elo, 1)}, ${elo >= elo1 / 2 ? 'this is the correct decision (closer to H1 than H0)' : 'this is a type I error: it occurs with small probability controlled by α'}.` }
      : { tone: 'warn' as const, text: `SPRT **accepts H0** ($\\Delta = 0$) after ${stop.n} games. With true Elo ${num(elo, 1)}, ${elo <= elo1 / 2 ? 'this is the correct decision' : 'this is a type II error: improvement exists but the test rejects it'}.` }
    : { tone: 'info' as const, text: `After ${NMAX} games SPRT has not decided: a true Elo between H0 and H1 is the most expensive case.` }) : stop
    ? stop.llr >= hi
      ? { tone: 'good' as const, text: `El SPRT **acepta H1** ($\\Delta = ${elo1}$) tras ${stop.n} partidas. Con un Elo verdadero de ${num(elo, 1)}, ${elo >= elo1 / 2 ? 'es la decisión correcta (más cerca de H1 que de H0)' : 'es un error de tipo I: ocurre con probabilidad pequeña, controlada por α'}.` }
      : { tone: 'warn' as const, text: `El SPRT **acepta H0** ($\\Delta = 0$) tras ${stop.n} partidas. Con un Elo verdadero de ${num(elo, 1)}, ${elo <= elo1 / 2 ? 'es la decisión correcta' : 'es un error de tipo II: la mejora existe pero el test la descarta'}.` }
    : { tone: 'info' as const, text: `Tras ${NMAX} partidas el SPRT aún no ha decidido: un Elo verdadero entre H0 y H1 es el caso más caro.` };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setElo(3);
        setDraw(0.6);
        setElo1(5);
        setSeed(4);
      }}
      hint={en ? 'Set the engine’s true improvement and draw rate, and see how many games distinguish it from noise. Repeat with another seed.' : 'Fija la mejora real del motor y la tasa de tablas, y mira cuántas partidas hacen falta para distinguirla del ruido. Repite con otra semilla.'}
      controls={
        <>
          <Slider label={en ? String.raw`True Elo of new version, $\Delta$` : String.raw`Elo verdadero de la versión nueva, $\Delta$`} value={elo} min={-10} max={20} step={0.5} onChange={setElo} format={(v) => num(v, 1)} />
          <Slider label={en ? 'Draw rate' : 'Tasa de tablas'} value={draw} min={0} max={0.9} step={0.05} onChange={setDraw} format={(v) => `${num(100 * v, 0)} %`} />
          <Slider label={en ? String.raw`SPRT hypothesis H1, $\Delta_1$` : String.raw`Hipótesis H1 del SPRT, $\Delta_1$`} value={elo1} min={2} max={10} step={0.5} onChange={setElo1} format={(v) => num(v, 1)} />
          <Button onClick={() => setSeed(seed + 1)}>{en ? 'Another match' : 'Otro match'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Win · draw · loss per game' : 'Victoria · tablas · derrota por partida'} value={`${num(probs[0], 3)} · ${num(probs[1], 3)} · ${num(probs[2], 3)}`} />
          <Readout label={en ? 'Estimated Elo after 20 games' : 'Elo estimado tras 20 partidas'} value={ci(20)} />
          <Readout label={en ? 'After 200' : 'Tras 200'} value={ci(200)} />
          <Readout label={en ? 'After 2000' : 'Tras 2000'} value={ci(2000)} />
          <Readout label={en ? 'After 20000' : 'Tras 20000'} value={ci(20000)} emphasis />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
        <RichText text={en ? 'Elo estimate versus number of games (logarithmic scale)' : 'Estimación del Elo frente al número de partidas (escala logarítmica)'} />
      </div>
      <LineChart series={eloSeries} x={{ label: en ? 'games' : 'partidas', log: true, domain: [EVERY, NMAX], format: fmtN }} y={{ label: 'Elo', domain: [-C, C] }} height={narrow ? 200 : 230} endDots={false} marker={stop?.n} />
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.8rem 0 0.2rem 0.25rem' }}>
        <RichText text={en ? 'SPRT: the test stops the first time the log likelihood ratio leaves the band' : 'SPRT: el test se detiene la primera vez que el log de la razón de verosimilitudes sale de la banda'} />
      </div>
      <LineChart series={llrSeries} x={{ label: en ? 'games' : 'partidas', log: true, domain: [EVERY, NMAX], format: fmtN }} y={{ label: 'LLR', domain: [-6, 6] }} height={narrow ? 180 : 200} endDots={false} marker={stop?.n} />
    </Widget>
  );
}
