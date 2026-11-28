import { useMemo, useState } from 'react';
import { Widget, Select, Button, Slider, Readout, Legend, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { coinDP, coinGreedy, coinOptimal, px } from './lib';

/*
  Interactivo 0 de m08-l14 (motivación): el voraz del cambio de monedas.
  Para un sistema de monedas y un importe, compara el voraz (la moneda mayor que cabe) con el óptimo por programación dinámica.
  La tira de importes 1..60 marca en rojo los que el voraz paga con monedas de más: el primero es el menor contraejemplo.
  Con monedas de a lo sumo 30, la cota de Kozen y Zaks (menor contraejemplo < c_{n-1} + c_n <= 59) hace conclusiva la tira.
*/

const N = 60;
const MAXC = 30;
const PRESETS: Record<string, { label: string; coins: number[] }> = {
  s134: { label: '{1, 3, 4}', coins: [1, 3, 4] },
  euro: { label: '{1, 2, 5, 10, 20}  (céntimos de euro hasta 20)', coins: [1, 2, 5, 10, 20] },
  usa: { label: '{1, 5, 10, 25}  (centavos de dólar)', coins: [1, 5, 10, 25] },
  s12: { label: '{1, 5, 10, 12, 25}', coins: [1, 5, 10, 12, 25] },
  s20: { label: '{1, 5, 10, 20, 25}', coins: [1, 5, 10, 20, 25] },
};

function Coins({ list, color }: { list: number[]; color: string }) {
  const groups = new Map<number, number>();
  for (const c of list) groups.set(c, (groups.get(c) ?? 0) + 1);
  const entries = Array.from(groups.entries());
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem 0.55rem', alignItems: 'center', minHeight: 40 }}>
      {entries.map(([v, cnt]) => (
        <span key={v} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 36,
              height: 36,
              borderRadius: '50%',
              border: `2.5px solid ${color}`,
              background: `color-mix(in srgb, ${color} 18%, var(--viz-surface))`,
              font: '700 0.82rem var(--font-sans)',
              color: 'var(--ink)',
            }}
          >
            {v}
          </span>
          {cnt > 1 && <span style={{ font: '600 0.82rem var(--font-sans)', color: 'var(--ink-2)' }}>{`×${cnt}`}</span>}
        </span>
      ))}
    </div>
  );
}

export default function CoinGreedy({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [coins, setCoins] = useState<number[]>(PRESETS.s134.coins);
  const [preset, setPreset] = useState('s134');
  const [x, setX] = useState(6);
  const [newCoin, setNewCoin] = useState(7);
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();

  const sorted = useMemo(() => [...coins].sort((a, b) => a - b), [coins]);
  const dp = useMemo(() => coinDP(sorted, N), [sorted]);
  const greedyCounts = useMemo(() => Array.from({ length: N + 1 }, (_, v) => (v === 0 ? 0 : coinGreedy(sorted, v).length)), [sorted]);
  const fails = useMemo(() => Array.from({ length: N }, (_, i) => i + 1).filter((v) => greedyCounts[v] > dp.min[v]), [greedyCounts, dp]);
  const first = fails.length ? fails[0] : null;

  const gList = coinGreedy(sorted, x);
  const oList = coinOptimal(dp.last, x);
  const n = sorted.length;
  const bound = n >= 3 ? `${sorted[2] + 1} < x < ${sorted[n - 2] + sorted[n - 1]}` : null;

  const cols = narrow ? 15 : 30;
  const cell = (w - 4) / cols;
  const rows = N / cols;
  const Hsvg = rows * (cell + 5) + 4;

  const choose = (key: string) => {
    if (key === 'custom') return;
    setPreset(key);
    setCoins(PRESETS[key].coins);
    setX({ s134: 6, euro: 38, usa: 41, s12: 15, s20: 40 }[key] ?? 6);
  };
  const addCoin = () => {
    if (newCoin < 2 || newCoin > MAXC || coins.includes(newCoin) || coins.length >= 8) return;
    setCoins([...coins, newCoin]);
    setPreset('custom');
  };
  const removeCoin = (c: number) => {
    if (c === 1) return;
    setCoins(coins.filter((v) => v !== c));
    setPreset('custom');
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        choose('s134');
        setNewCoin(7);
      }}
      hint={en ? "Choose a coin system (or build your own) and an amount. Red amounts are those where greedy uses more coins than necessary. Click the strip to choose an amount." : "Elige un sistema de monedas (o construye el tuyo) y un importe. Los importes en rojo son aquellos en los que el voraz usa más monedas de las necesarias. Haz clic en la tira para elegir importe."}
      controls={
        <>
          <Select
            label={en ? "Coin system" : "Sistema de monedas"}
            value={preset}
            onChange={choose}
            options={[...(preset === 'custom' ? [{ value: 'custom', label: en ? 'Custom' : 'Personalizado' }] : []), ...Object.entries(PRESETS).map(([k, p]) => ({ value: k, label: en ? p.label.replace('céntimos de euro hasta 20', 'euro cents up to 20').replace('centavos de dólar', 'US cents') : p.label }))]}
          />
          <Slider label={en ? "Amount" : "Importe"} value={x} min={1} max={N} step={1} onChange={setX} format={(v) => String(v)} color="var(--viz-4)" />
          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="number"
              aria-label={en ? "New coin value" : "Valor de la moneda nueva"}
              min={2}
              max={MAXC}
              value={newCoin}
              onChange={(e) => {
                const v = Math.round(Number(e.target.value));
                if (Number.isFinite(v)) setNewCoin(Math.max(2, Math.min(MAXC, v)));
              }}
              style={{ width: '4em', padding: '0.25rem 0.4rem', borderRadius: 6, border: '1px solid var(--viz-axis)', background: 'var(--surface)', color: 'var(--ink)', font: '0.85rem var(--font-sans)' }}
            />
            <Button onClick={addCoin} disabled={coins.includes(newCoin) || coins.length >= 8}>
              {en ? 'Add coin' : 'Añadir moneda'}
            </Button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
            {sorted.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => removeCoin(c)}
                disabled={c === 1}
                title={c === 1 ? (en ? 'The 1 coin is always present (otherwise some amounts are impossible)' : 'La moneda de 1 siempre está (si no, hay importes imposibles)') : (en ? `Remove coin ${c}` : `Quitar la moneda de ${c}`)}
                style={{ padding: '0.1rem 0.55rem', borderRadius: 999, border: '1.5px solid var(--viz-axis)', background: 'var(--surface)', color: 'var(--ink)', font: '600 0.8rem var(--font-sans)', cursor: c === 1 ? 'default' : 'pointer' }}
              >
                {c}
                {c !== 1 && <span style={{ marginLeft: 5, color: 'var(--ink-3)' }}>{'×'}</span>}
              </button>
            ))}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Greedy coins" : "Monedas del voraz"} value={String(gList.length)} color={VIZ(1)} emphasis />
          <Readout label={en ? "Optimal coins" : "Monedas del óptimo"} value={String(oList.length)} color={VIZ(3)} />
          <Readout label={en ? "Smallest counterexample" : "Menor contraejemplo"} value={first === null ? (en ? 'none through 60' : 'ninguno hasta 60') : String(first)} color={first === null ? VIZ(6) : VIZ(8)} />
          <Readout label={en ? "Kozen–Zaks bound" : "Cota de Kozen y Zaks"} value={bound ?? (en ? 'requires 3 coins' : 'necesita 3 monedas')} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.1rem 0 0.2rem' }}>{en ? `Greedy for ${x}: ${gList.length} coins` : `Voraz para ${x}: ${gList.length} monedas`}</div>
        <Coins list={gList} color={VIZ(1)} />
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.45rem 0 0.2rem' }}>{en ? `Optimal for ${x}: ${oList.length} coins` : `Óptimo para ${x}: ${oList.length} monedas`}</div>
        <Coins list={oList} color={VIZ(3)} />
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.2rem' }}>{en ? 'Amounts 1 to 60: is greedy optimal?' : 'Importes 1 a 60: ¿acierta el voraz?'}</div>
        <svg width={w} height={Hsvg} role="group" aria-label={en ? "Amounts from 1 to 60, with red marking those where greedy is not optimal" : "Importes del 1 al 60, en rojo aquellos en los que el voraz no es óptimo"} style={{ display: 'block', maxWidth: '100%' }}>
          {Array.from({ length: N }, (_, i) => i + 1).map((v) => {
            const r = Math.floor((v - 1) / cols);
            const c = (v - 1) % cols;
            const extra = greedyCounts[v] - dp.min[v];
            const bad = extra > 0;
            const sel = v === x;
            return (
              <g key={v} onClick={() => setX(v)} style={{ cursor: 'pointer' }} role="button" aria-label={en ? `Amount ${v}: ${bad ? `greedy uses ${extra} extra coins` : 'greedy is optimal'}` : `Importe ${v}: ${bad ? `el voraz usa ${extra} monedas de más` : 'el voraz es óptimo'}`}>
                <rect
                  x={px(2 + c * cell + 1)}
                  y={px(2 + r * (cell + 5))}
                  width={px(cell - 2)}
                  height={px(cell)}
                  rx={4}
                  fill={bad ? `color-mix(in srgb, ${VIZ(8)} ${extra > 1 ? 70 : 45}%, var(--viz-surface))` : `color-mix(in srgb, ${VIZ(3)} 22%, var(--viz-surface))`}
                  stroke={sel ? 'var(--ink)' : v === first ? VIZ(8) : 'var(--viz-axis)'}
                  strokeWidth={sel ? 2.6 : v === first ? 2.2 : 1}
                />
                <text x={px(2 + c * cell + cell / 2)} y={px(2 + r * (cell + 5) + cell / 2 + 0.5)} textAnchor="middle" dominantBaseline="central" style={{ font: `${bad ? 700 : 500} ${narrow ? 9 : 10}px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {v}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'greedy is optimal' : 'el voraz es óptimo', color: VIZ(3), kind: 'area' },
            { label: en ? 'greedy uses extra coins (darker: 2 or more)' : 'el voraz usa monedas de más (más intenso: 2 o más)', color: VIZ(8), kind: 'area' },
            { label: en ? 'thick border: smallest counterexample' : 'borde grueso: menor contraejemplo', color: VIZ(8), kind: 'line' },
          ]}
        />
        <div style={{ marginTop: '0.35rem', minHeight: '2.8em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText
            text={
              first === null
                ? n >= 3
                  ? (en ? `Greedy is optimal for all amounts through 60 in this system. Since the smallest counterexample, if one existed, would be below ${sorted[n - 2] + sorted[n - 1]}, this is a canonical system: greedy always uses the fewest coins.` : `Con este sistema el voraz es óptimo para todos los importes hasta 60. Como un menor contraejemplo, si existiera, sería menor que ${sorted[n - 2] + sorted[n - 1]}, es un sistema canónico: el voraz paga siempre con el mínimo de monedas.`)
                  : (en ? 'With a 1 coin and one other denomination, greedy is always optimal. Add a third coin and look for a system where it fails.' : 'Con la moneda de 1 y una más, el voraz siempre es óptimo. Añade una tercera moneda y busca un sistema que lo rompa.')
                : (en ? `Amount ${first} is the smallest where greedy fails: it pays ${greedyCounts[first]} coins (${coinGreedy(sorted, first).join(' + ')}) where ${dp.min[first]} suffice (${coinOptimal(dp.last, first).join(' + ')}). One bad amount is enough to disprove greedy optimality.` : `El importe ${first} es el menor en el que el voraz falla: paga ${greedyCounts[first]} monedas (${coinGreedy(sorted, first).join(' + ')}) donde bastan ${dp.min[first]} (${coinOptimal(dp.last, first).join(' + ')}). Un solo importe malo basta para que el voraz sea incorrecto.`)
            }
          />
        </div>
      </div>
    </Widget>
  );
}
