import { useState } from 'react';
import { Widget, Segmented, Readout, RichText, LineChart, useNarrow, num } from '@/widgets/kit';
import { wilson } from './lib';
import data from './rave-hex.json';

/*
  Interactivo 2 de m10-l08: cuándo fiarse de AMAF.
  - Arriba: el programa de MoGo β(N) = √(k / (3N + k)) (Gelly y Silver, 2011), calculado aquí.
  - Centro: una jugada de una posición de Hex 5×5 del conjunto de prueba, perdedora con juego perfecto. Q (Monte
    Carlo) y Q̃ (AMAF) salen de una búsqueda UCT de 3000 iteraciones que registra AMAF sin usarlo (rave-hex.json,
    «trayectoria»); la mezcla Q* = (1 − β) Q + β Q̃ se calcula aquí con el k elegido.
  - Abajo: acierto en 300 posiciones resueltas y victorias contra UCT, del experimento grande del segundo
    laboratorio (rave-hex.json), con intervalos de Wilson al 95 %.
*/

type K = '30' | '300' | '3000' | 'inf';
const K_VAL: Record<K, number> = { '30': 30, '300': 300, '3000': 3000, inf: Infinity };
const COL = { rave: 'var(--viz-1)', uct: 'var(--ink-2)', amaf: 'var(--viz-2)', mix: 'var(--viz-5)' };

const beta = (k: number, N: number) => (k === Infinity ? 1 : Math.sqrt(k / (3 * N + k)));

const NSEQ = Array.from({ length: 61 }, (_, i) => 10 ** (i / 15)); // 1 .. 10⁴

const T = data.trayectoria;
const rows = T.filas as (number | null)[][]; // [N_raiz, n, Q, n_amaf, Q_amaf]

export default function RaveSchedule({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [k, setK] = useState<K>('300');
  const narrow = useNarrow();
  const kv = K_VAL[k];
  const h = narrow ? 165 : 175;
  const title = (t: string) => (
    <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.7rem 0 0.1rem 0.25rem' }}>
      <RichText text={t} />
    </div>
  );

  // trayectoria de la jugada y mezcla
  const traj = rows.filter((r) => r[2] !== null && r[4] !== null) as number[][];
  const mix = traj.map((r) => [r[0], (1 - beta(kv, r[0])) * r[2] + beta(kv, r[0]) * r[4]] as [number, number]);
  const last = traj[traj.length - 1];

  // acierto en posiciones resueltas
  const acc = data.acierto;
  const nPos = acc.n;
  const accSeries = (key: string) => (acc.aciertos as Record<string, number[]>)[key].map((x, i) => [acc.presupuestos[i], x / nPos] as [number, number]);
  const accBand = (key: string) =>
    (acc.aciertos as Record<string, number[]>)[key].map((x, i) => {
      const [lo, hi] = wilson(x, nPos);
      return [acc.presupuestos[i], lo, hi] as [number, number, number];
    });

  // victorias contra UCT
  const vs = data.contra_uct;
  const games = vs.partidas;
  const vsW = (vs.victorias as Record<string, number[]>)[k];
  const vsSeries = vsW.map((x, i) => [vs.presupuestos[i], x / games] as [number, number]);
  const vsBand = vsW.map((x, i) => {
    const [lo, hi] = wilson(x, games);
    return [vs.presupuestos[i], lo, hi] as [number, number, number];
  });

  const accK = (acc.aciertos as Record<string, number[]>)[k];
  const accU = (acc.aciertos as Record<string, number[]>)['0'];
  const nb = acc.presupuestos.length;

  return (
    <Widget
      onReset={() => setK('300')}
      hint={en ? "Change $k$: the schedule, mixture and tournament data change together. $k = \\infty$ is pure AMAF." : "Cambia $k$: el programa, la mezcla y los datos del torneo se mueven a la vez. $k = \\infty$ es AMAF puro."}
      controls={
        <Segmented
          label={en ? "Equivalence parameter $k$" : "Parámetro de equivalencia $k$"}
          value={k}
          options={[
            { value: '30', label: '30' },
            { value: '300', label: '300' },
            { value: '3000', label: '3000' },
            { value: 'inf', label: '∞' },
          ]}
          onChange={setK}
        />
      }
      readouts={
        <>
          <Readout label={en ? "β at N = 100 and N = 1000" : "β con N = 100 y con N = 1000"} value={`${num(beta(kv, 100), 3)} ${en ? 'and' : 'y'} ${num(beta(kv, 1000), 3)}`} />
          <Readout label={`${en ? 'Move' : 'Jugada'} ${T.jugada} ${en ? 'after' : 'tras'} ${last[0]} ${en ? 'iterations: Q and AMAF' : 'iteraciones: Q y AMAF'}`} value={`${num(last[2], 3)} y ${num(last[4], 3)}`} />
          <Readout label={en ? "Accuracy at 16 / 4096 simulations (UCT)" : "Acierto con 16 / 4096 simulaciones (UCT)"} value={`${num((100 * accK[0]) / nPos, 0)} % / ${num((100 * accK[nb - 1]) / nPos, 0)} % (${num((100 * accU[0]) / nPos, 0)} % / ${num((100 * accU[nb - 1]) / nPos, 0)} %)`} />
          <Readout label={`${en ? 'Wins versus UCT with' : 'Victorias contra UCT con'} ${vs.presupuestos[0]} / ${vs.presupuestos[vs.presupuestos.length - 1]} ${en ? 'simulations' : 'simulaciones'}`} value={`${num((100 * vsW[0]) / games, 0)} % / ${num((100 * vsW[vsW.length - 1]) / games, 0)} %`} />
        </>
      }
      layout="bottom"
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', columnGap: '1.2rem', width: '100%', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
        {title(en ? 'Schedule $\\beta(N) = \\sqrt{k/(3N + k)}$: AMAF estimate weight' : 'Programa $\\beta(N) = \\sqrt{k/(3N + k)}$: peso de la estimación AMAF')}
        <LineChart
          height={h}
          endDots={false}
          x={{ label: 'N(s)', log: true, domain: [1, 10000] }}
          y={{ label: 'β', domain: [0, 1] }}
          marker={kv === Infinity ? undefined : kv}
          series={[{ name: `β, k = ${k === 'inf' ? '∞' : k}`, color: COL.rave, points: NSEQ.map((N) => [N, beta(kv, N)] as [number, number]) }]}
        />
        </div>
        <div style={{ minWidth: 0 }}>
        {title(en ? `A losing move in a Hex position (cell ${T.jugada}): $Q$, $\\tilde Q$ and mixture $Q^\\star$` : `Una jugada perdedora de una posición de Hex (casilla ${T.jugada}): $Q$, $\\tilde Q$ y la mezcla $Q^\\star$`)}
        <LineChart
          height={h}
          endDots={false}
          x={{ label: (en ? "root iterations" : 'iteraciones en la raíz'), log: true, domain: [traj[0][0], last[0]] }}
          y={{ label: (en ? "value" : 'valor'), domain: [0, 1] }}
          series={[
            { name: 'Q, Monte Carlo', color: COL.uct, points: traj.map((r) => [r[0], r[2]] as [number, number]) },
            { name: 'AMAF', color: COL.amaf, points: traj.map((r) => [r[0], r[4]] as [number, number]) },
            { name: (en ? "mixture Q*" : 'mezcla Q*'), color: COL.mix, points: mix },
          ]}
        />
        </div>
        <div style={{ minWidth: 0 }}>
        {title(en ? `Accuracy on ${nPos} solved 5×5 Hex positions (winning move selected), with 95% Wilson interval` : `Acierto en ${nPos} posiciones resueltas de Hex 5×5 (jugada ganadora elegida), con intervalo de Wilson al 95 %`)}
        <LineChart
          height={h}
          endDots={false}
          x={{ label: (en ? "simulations per move" : 'simulaciones por jugada'), log: true, domain: [acc.presupuestos[0], acc.presupuestos[nb - 1]] }}
          y={{ label: (en ? "accuracy" : 'acierto'), domain: [0, 1] }}
          series={[
            { name: 'UCT', color: COL.uct, dashed: true, points: accSeries('0') },
            { name: `RAVE k = ${k === 'inf' ? '∞' : k}`, color: COL.rave, points: accSeries(k), band: accBand(k) },
          ]}
        />
        </div>
        <div style={{ minWidth: 0 }}>
        {title(en ? `RAVE con $k = ${k === 'inf' ? '\\infty' : k}$ versus UCT: fraction of wins in ${games} games per point` : `RAVE con $k = ${k === 'inf' ? '\\infty' : k}$ contra UCT: fracción de victorias en ${games} partidas por punto`)}
        <LineChart
          height={h}
          endDots={false}
          x={{ label: (en ? "simulations per move" : 'simulaciones por jugada'), log: true, domain: [vs.presupuestos[0], vs.presupuestos[vs.presupuestos.length - 1]] }}
          y={{ label: (en ? "wins" : 'victorias'), domain: [0, 1] }}
          series={[
            { name: (en ? "draw" : 'empate'), color: COL.uct, dashed: true, points: [[vs.presupuestos[0], 0.5], [vs.presupuestos[vs.presupuestos.length - 1], 0.5]] },
            { name: (en ? "RAVE versus UCT" : 'RAVE contra UCT'), color: COL.rave, points: vsSeries, band: vsBand },
          ]}
        />
        </div>
      </div>
    </Widget>
  );
}
