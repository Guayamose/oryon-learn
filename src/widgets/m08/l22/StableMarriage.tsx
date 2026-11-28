import { useMemo, useState } from 'react';
import { Widget, Segmented, Select, Button, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { galeShapley, allStable, blockingPairs, bestLie, prng, px } from './lib';

/*
  Interactivo 3 de m08-l22: aceptación diferida (Gale-Shapley).
  Cuatro residentes (A-D) y cuatro hospitales (1-4) con listas de preferencias editables (pulsa una ficha para
  subirla un puesto). Se ejecuta la aceptación diferida proponiendo desde un lado o desde el otro, propuesta a
  propuesta; una tabla compara el puesto que obtiene cada persona en los dos emparejamientos estables extremos.
  Cualquiera puede mentir: el interactivo busca por fuerza bruta la mentira que más le conviene.
*/

type Side = 'res' | 'hos';
type Preset = 'texto' | 'iguales' | 'azar';
const n = 4;
const RES = 'ABCD';
const resName = (a: number) => RES[a];
const hosName = (h: number) => String(h + 1);

const TEXT_RES = [
  [0, 3, 2, 1],
  [3, 0, 1, 2],
  [2, 1, 0, 3],
  [3, 2, 0, 1],
];
const TEXT_HOS = [
  [3, 0, 2, 1],
  [1, 3, 0, 2],
  [0, 1, 2, 3],
  [2, 0, 3, 1],
];

function presetPrefs(p: Preset, seed: number): { res: number[][]; hos: number[][] } {
  if (p === 'texto') return { res: TEXT_RES.map((l) => [...l]), hos: TEXT_HOS.map((l) => [...l]) };
  if (p === 'iguales') return { res: Array.from({ length: n }, () => [0, 1, 2, 3]), hos: Array.from({ length: n }, () => [0, 1, 2, 3]) };
  const r = prng(seed * 40503 + 7);
  const perm = () => {
    const a = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  return { res: Array.from({ length: n }, perm), hos: Array.from({ length: n }, perm) };
}

/** Ejecuta Gale-Shapley con el lado que propone y devuelve resToHos y el registro. */
function run(res: number[][], hos: number[][], side: Side) {
  if (side === 'res') {
    const { match, log } = galeShapley(res, hos);
    return { resToHos: match, log };
  }
  const { match, log } = galeShapley(hos, res);
  const resToHos = new Array(n).fill(-1);
  match.forEach((a, h) => (resToHos[a] = h));
  return { resToHos, log };
}

const ordinal = (k: number) => `${k}.ª`;

export default function StableMarriage({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>('texto');
  const [seed, setSeed] = useState(1);
  const [prefs, setPrefs] = useState(() => presetPrefs('texto', 1));
  const [side, setSide] = useState<Side>('res');
  const [liar, setLiar] = useState<string>('none'); // 'none' | 'r0'.. | 'h0'..
  const [lieOn, setLieOn] = useState(false);
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const { res, hos } = prefs;
  const liarSide: Side | null = liar === 'none' ? null : liar[0] === 'r' ? 'res' : 'hos';
  const liarIdx = liar === 'none' ? -1 : Number(liar.slice(1));

  // mejor mentira para la persona elegida, con el lado que propone ahora
  const lie = useMemo(() => {
    if (!liarSide) return null;
    const P = side === 'res' ? res : hos;
    const R = side === 'res' ? hos : res;
    const role = liarSide === side ? 'P' : 'R';
    return bestLie(P, R, role, liarIdx);
  }, [liarSide, liarIdx, side, res, hos]);
  const lieActive = lieOn && !!lie && lie.bestRank < lie.truthRank;
  const declRes = lieActive && liarSide === 'res' ? res.map((l, k) => (k === liarIdx ? lie!.bestList : l)) : res;
  const declHos = lieActive && liarSide === 'hos' ? hos.map((l, k) => (k === liarIdx ? lie!.bestList : l)) : hos;

  const cur = useMemo(() => run(declRes, declHos, side), [declRes, declHos, side]);
  const outRes = useMemo(() => run(res, hos, 'res'), [res, hos]);
  const outHos = useMemo(() => run(res, hos, 'hos'), [res, hos]);
  const stable = useMemo(() => allStable(res, hos), [res, hos]);

  const stepper = useStepper(cur.log.length + 1, { interval: 1100 });
  const s = Math.min(stepper.step, cur.log.length);

  // estado tras s propuestas
  const engR = new Array(n).fill(-1); // receptor -> proponente
  const crossed: Set<number>[] = Array.from({ length: n }, () => new Set<number>());
  for (let k = 0; k < s; k++) {
    const p = cur.log[k];
    if (p.result === 'accept') engR[p.to] = p.from;
    else if (p.result === 'replace') {
      crossed[p.displaced].add(p.to);
      engR[p.to] = p.from;
    } else crossed[p.from].add(p.to);
  }
  const resPartner = new Array(n).fill(-1);
  const hosPartner = new Array(n).fill(-1);
  engR.forEach((prop, rec) => {
    if (prop < 0) return;
    if (side === 'res') {
      resPartner[prop] = rec;
      hosPartner[rec] = prop;
    } else {
      hosPartner[prop] = rec;
      resPartner[rec] = prop;
    }
  });
  const proposal = s > 0 ? cur.log[s - 1] : null;
  const done = s === cur.log.length;

  const load = (p: Preset, sd: number) => {
    setPreset(p);
    setSeed(sd);
    setPrefs(presetPrefs(p, sd));
    setLieOn(false);
    stepper.reset();
  };
  const reset = () => {
    setSide('res');
    setLiar('none');
    load('texto', 1);
  };
  const bump = (who: Side, idx: number, pos: number) => {
    if (pos === 0) return;
    const next = { res: res.map((l) => [...l]), hos: hos.map((l) => [...l]) };
    const l = who === 'res' ? next.res[idx] : next.hos[idx];
    [l[pos - 1], l[pos]] = [l[pos], l[pos - 1]];
    setPrefs(next);
    setLieOn(false);
    stepper.setPlaying(false);
    stepper.setStep(1000);
  };

  // ---------- geometría ----------
  const chip = narrow ? 19 : 24;
  const gap = narrow ? 3 : 4;
  const chipsW = n * chip + (n - 1) * gap;
  const rad = narrow ? 13 : 15;
  const rowH = narrow ? 44 : 50;
  const top = 26;
  const Hsvg = top + n * rowH + 6;
  const xA = px(chipsW + rad + (narrow ? 8 : 14));
  const xH = px(W - chipsW - rad - (narrow ? 8 : 14));
  const yRow = (i: number) => px(top + (i + 0.5) * rowH);

  const lineColor = (r: 'accept' | 'replace' | 'reject') => (r === 'reject' ? VIZ(8) : r === 'replace' ? VIZ(4) : VIZ(6));

  const chipsFor = (who: Side, idx: number) => {
    const isLiar = lieActive && liarSide === who && liarIdx === idx;
    const list = who === 'res' ? declRes[idx] : declHos[idx];
    const partner = who === 'res' ? resPartner[idx] : hosPartner[idx];
    const proposer = side === who;
    const truthList = who === 'res' ? res[idx] : hos[idx];
    const xStart = who === 'res' ? 4 : px(W - chipsW - 4);
    const y = yRow(idx);
    return list.map((t, pos) => {
      const x = px(xStart + pos * (chip + gap));
      const isPartner = partner === t;
      const crossedOut = proposer && crossed[idx].has(t);
      const partnerPos = partner >= 0 ? list.indexOf(partner) : n;
      const faded = !proposer && partner >= 0 && pos > partnerPos;
      const col = who === 'res' ? VIZ(2) : VIZ(1);
      const label = who === 'res' ? hosName(t) : resName(t);
      return (
        <g
          key={`ch${who}${idx}-${pos}`}
          onClick={() => !isLiar && bump(who, idx, truthList.indexOf(t))}
          style={{ cursor: isLiar || pos === 0 ? 'default' : 'pointer' }}
          role="button"
          tabIndex={0}
          aria-label={en ? `Move ${label} up one place in ${who === 'res' ? resName(idx) : `hospital ${hosName(idx)}`}'s list` : `Subir a ${label} un puesto en la lista de ${who === 'res' ? resName(idx) : `el hospital ${hosName(idx)}`}`}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (!isLiar) bump(who, idx, truthList.indexOf(t));
            }
          }}
          opacity={crossedOut || faded ? 0.38 : 1}
        >
          <rect x={x} y={px(y - chip / 2)} width={chip} height={chip} rx={5} fill={isPartner ? `color-mix(in srgb, ${col} 45%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={isLiar ? VIZ(5) : col} strokeWidth={isPartner || isLiar ? 2 : 1.2} />
          <text x={px(x + chip / 2)} y={y} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${narrow ? 11 : 12.5}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
            {label}
          </text>
          {crossedOut && <line x1={x + 3} y1={px(y + chip / 2 - 3)} x2={x + chip - 3} y2={px(y - chip / 2 + 3)} stroke={VIZ(8)} strokeWidth={1.8} />}
        </g>
      );
    });
  };

  // propuesta actual (flecha)
  let arrow = null;
  if (proposal && !done) {
    const a = side === 'res' ? proposal.from : proposal.to;
    const h = side === 'res' ? proposal.to : proposal.from;
    const fromX = side === 'res' ? xA + rad + 3 : xH - rad - 3;
    const toX = side === 'res' ? xH - rad - 6 : xA + rad + 6;
    const fromY = side === 'res' ? yRow(a) : yRow(h);
    const toY = side === 'res' ? yRow(h) : yRow(a);
    const c = lineColor(proposal.result);
    const ang = Math.atan2(toY - fromY, toX - fromX);
    const ah = 9;
    arrow = (
      <g>
        <line x1={fromX} y1={fromY} x2={px(toX - Math.cos(ang) * 4)} y2={px(toY - Math.sin(ang) * 4)} stroke={c} strokeWidth={2.6} strokeDasharray={proposal.result === 'reject' ? '6 4' : undefined} />
        <path d={`M ${px(toX)} ${px(toY)} L ${px(toX - ah * Math.cos(ang - 0.42))} ${px(toY - ah * Math.sin(ang - 0.42))} L ${px(toX - ah * Math.cos(ang + 0.42))} ${px(toY - ah * Math.sin(ang + 0.42))} Z`} fill={c} />
      </g>
    );
  }

  // texto del paso
  const P = (k: number) => (side === 'res' ? resName(k) : `el hospital ${hosName(k)}`);
  const Rn = (k: number) => (side === 'res' ? `el hospital ${hosName(k)}` : resName(k));
  const propList = (k: number) => (side === 'res' ? declRes[k] : declHos[k]);
  let text: string;
  if (s === 0)
    text = `Proponen los ${side === 'res' ? 'residentes' : 'hospitales'}: cada uno libre propone a la siguiente opción de su lista; el receptor se queda con la mejor propuesta que ha recibido hasta ahora (aceptación **diferida**: nada es definitivo hasta el final).`;
  else if (!done && proposal) {
    const rk = propList(proposal.from).indexOf(proposal.to) + 1;
    const head = `Propuesta ${s}: ${P(proposal.from)} propone a ${Rn(proposal.to)} (su ${ordinal(rk)} opción). `;
    if (proposal.result === 'accept') text = head + 'Estaba libre: acepta provisionalmente.';
    else if (proposal.result === 'replace') text = head + `Prefiere esta propuesta a la de ${P(proposal.displaced)}, que queda libre y tendrá que bajar por su lista.`;
    else text = head + 'Prefiere a quien ya tiene: rechaza.';
  } else {
    const bp = blockingPairs(res, hos, cur.resToHos).length;
    const opt = side === 'res' ? 'los residentes' : 'los hospitales';
    text = lieActive
      ? bp === 0
        ? `Terminado tras ${cur.log.length} propuestas, con una lista falsa. El resultado es estable también respecto a las preferencias **verdaderas**: la mentira no rompe la estabilidad, solo lleva a otro emparejamiento estable, mejor para quien miente.`
        : `Terminado tras ${cur.log.length} propuestas, con una lista falsa. Respecto a las preferencias **verdaderas** el resultado tiene ${bp} ${bp === 1 ? 'par bloqueante' : 'pares bloqueantes'}.`
      : `Todos emparejados tras ${cur.log.length} propuestas y sin pares bloqueantes: es estable. Es el óptimo para ${opt}: cada uno obtiene la mejor pareja que tiene en algún emparejamiento estable, y el otro lado obtiene la peor.`;
  }

  // tabla de puestos
  const rankRes = (m: number[], a: number) => res[a].indexOf(m[a]) + 1;
  const rankHos = (m: number[], h: number) => hos[h].indexOf(m.indexOf(h)) + 1;
  const people = [...Array.from({ length: n }, (_, a) => ({ key: `r${a}`, name: resName(a), r1: rankRes(outRes.resToHos, a), r2: rankRes(outHos.resToHos, a), col: VIZ(1) })), ...Array.from({ length: n }, (_, h) => ({ key: `h${h}`, name: hosName(h), r1: rankHos(outRes.resToHos, h), r2: rankHos(outHos.resToHos, h), col: VIZ(2) }))];

  let lieText = 'Elige a alguien para ver si le conviene mentir sobre su lista, con el lado que propone ahora.';
  if (lie && liarSide) {
    const nm = liarSide === 'res' ? resName(liarIdx) : `el hospital ${hosName(liarIdx)}`;
    const toName = (t: number) => (liarSide === 'res' ? hosName(t) : resName(t));
    const proposerLies = liarSide === side;
    lieText =
      lie.bestRank < lie.truthRank
        ? `Diciendo la verdad, ${nm} obtiene su ${ordinal(lie.truthRank + 1)} opción. Si declara ${lie.bestList.map(toName).join(' ')} en lugar de ${(liarSide === 'res' ? res : hos)[liarIdx].map(toName).join(' ')}, obtiene su ${ordinal(lie.bestRank + 1)} opción.`
        : proposerLies
          ? `${nm[0].toUpperCase()}${nm.slice(1)} propone: ninguna de las 24 listas posibles le da algo mejor que su ${ordinal(lie.truthRank + 1)} opción. Para quien propone, decir la verdad es una estrategia dominante.`
          : `${nm[0].toUpperCase()}${nm.slice(1)} no puede mejorar su ${ordinal(lie.truthRank + 1)} opción con ninguna de las 24 listas posibles.`;
  }
  if (en) {
    const proposer = (k: number) => side === 'res' ? resName(k) : `hospital ${hosName(k)}`;
    const receiver = (k: number) => side === 'res' ? `hospital ${hosName(k)}` : resName(k);
    if (s === 0) text = `${side === 'res' ? 'Residents' : 'Hospitals'} propose: each free proposer approaches the next option on their list; the receiver keeps the best proposal so far (**deferred** acceptance: nothing is final until the end).`;
    else if (!done && proposal) {
      const rank = propList(proposal.from).indexOf(proposal.to) + 1;
      const head = `Proposal ${s}: ${proposer(proposal.from)} proposes to ${receiver(proposal.to)} (choice number ${rank}). `;
      text = head + (proposal.result === 'accept' ? 'The receiver was free and accepts provisionally.' : proposal.result === 'replace' ? `The receiver prefers this proposal to ${proposer(proposal.displaced)}, who becomes free and must continue down the list.` : 'The receiver prefers the current partner and rejects.');
    } else {
      const bp = blockingPairs(res, hos, cur.resToHos).length;
      text = lieActive ? (bp === 0 ? `Finished after ${cur.log.length} proposals with a false list. The outcome is also stable under **true** preferences: the lie leads to another stable matching that is better for the liar.` : `Finished after ${cur.log.length} proposals with a false list. Under **true** preferences the result has ${bp} blocking pair(s).`) : `All matched after ${cur.log.length} proposals with no blocking pairs: the result is stable. It is optimal for ${side === 'res' ? 'residents' : 'hospitals'}: each gets their best partner in any stable matching, while the other side gets its worst.`;
    }
    lieText = 'Choose someone to see whether misrepresenting their list helps with the current proposing side.';
    if (lie && liarSide) {
      const nm = liarSide === 'res' ? resName(liarIdx) : `hospital ${hosName(liarIdx)}`;
      const toName = (t: number) => liarSide === 'res' ? hosName(t) : resName(t);
      lieText = lie.bestRank < lie.truthRank
        ? `Truthfully, ${nm} gets choice ${lie.truthRank + 1}. Declaring ${lie.bestList.map(toName).join(' ')} instead of ${(liarSide === 'res' ? res : hos)[liarIdx].map(toName).join(' ')} yields choice ${lie.bestRank + 1}.`
        : liarSide === side ? `${nm} proposes: none of the 24 possible lists improves on choice ${lie.truthRank + 1}. For proposers, telling the truth is a dominant strategy.` : `${nm} cannot improve on choice ${lie.truthRank + 1} with any of the 24 possible lists.`;
    }
  }

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Click an item in a list to move it up one place. Change the proposing side and compare the table. Choose who lies to find their best misrepresentation.' : 'Pulsa una ficha de una lista para subirla un puesto. Cambia el lado que propone y compara la tabla. Elige quién miente para buscar su mejor mentira.'}
      controls={
        <>
          <Segmented<Side>
            label={en ? 'Proposers' : 'Proponen'}
            value={side}
            onChange={(v) => {
              setSide(v);
              setLieOn(false);
              stepper.reset();
            }}
            options={[
              { value: 'res', label: en ? 'Residents' : 'Residentes' },
              { value: 'hos', label: en ? 'Hospitals' : 'Hospitales' },
            ]}
          />
          <Segmented<Preset>
            label={en ? 'Preferences' : 'Preferencias'}
            value={preset}
            onChange={(p) => load(p, p === 'azar' ? seed + 1 : seed)}
            options={[
              { value: 'texto', label: en ? 'Example' : 'Ejemplo' },
              { value: 'iguales', label: en ? 'Identical' : 'Iguales' },
              { value: 'azar', label: en ? 'Random' : 'Al azar' },
            ]}
          />
          {preset === 'azar' && <Button onClick={() => load('azar', seed + 1)}>{en ? 'Other lists' : 'Otras listas'}</Button>}
          <Select
            label={en ? 'Who lies' : 'Quién miente'}
            value={liar}
            onChange={(v) => {
              setLiar(v);
              setLieOn(false);
              stepper.reset();
            }}
            options={[
              { value: 'none', label: en ? 'Nobody' : 'Nadie' },
              ...Array.from({ length: n }, (_, a) => ({ value: `r${a}`, label: `${en ? 'Resident' : 'Residente'} ${resName(a)}` })),
              ...Array.from({ length: n }, (_, h) => ({ value: `h${h}`, label: `Hospital ${hosName(h)}` })),
            ]}
          />
          {lie && lie.bestRank < lie.truthRank && (
            <Button
              variant={lieOn ? 'default' : 'primary'}
              onClick={() => {
                setLieOn(!lieOn);
                stepper.setPlaying(false);
                stepper.setStep(1000);
              }}
            >
              {lieOn ? (en ? 'Tell the truth' : 'Decir la verdad') : (en ? 'Declare the false list' : 'Declarar la mentira')}
            </Button>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Proposals' : 'Propuestas'} value={`${s} ${en ? 'of' : 'de'} ${cur.log.length}`} emphasis />
          <Readout label={en ? 'Stable matchings' : 'Emparejamientos estables'} value={`${stable.length} ${en ? 'of' : 'de'} 24`} color={VIZ(3)} />
          <Readout label={en ? 'Proposals when residents propose' : 'Propuestas si proponen residentes'} value={String(outRes.log.length)} color={VIZ(1)} />
          <Readout label={en ? 'Proposals when hospitals propose' : 'Propuestas si proponen hospitales'} value={String(outHos.log.length)} color={VIZ(2)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={Hsvg} role="img" aria-label={en ? 'Residents and hospitals with preference lists, provisional matchings and current proposal' : 'Residentes y hospitales con sus listas de preferencias, los emparejamientos provisionales y la propuesta en curso'} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={4} y={13} style={{ font: '600 11px var(--font-sans)', fill: VIZ(1) }}>
            {en ? 'residents and their lists' : 'residentes y sus listas'}
          </text>
          <text x={W - 4} y={13} textAnchor="end" style={{ font: '600 11px var(--font-sans)', fill: VIZ(2) }}>
            {en ? 'hospitals and their lists' : 'hospitales y sus listas'}
          </text>
          {/* parejas provisionales */}
          {resPartner.map((h, a) =>
            h >= 0 ? <line key={`m${a}`} x1={xA + rad} y1={yRow(a)} x2={xH - rad} y2={yRow(h)} stroke="var(--ink)" strokeWidth={done ? 3.4 : 2.6} strokeOpacity={done ? 1 : 0.75} /> : null,
          )}
          {/* pareja que se rompe */}
          {proposal && !done && proposal.result === 'replace' && (
            <line
              x1={xA + rad}
              y1={yRow(side === 'res' ? proposal.displaced : proposal.to)}
              x2={xH - rad}
              y2={yRow(side === 'res' ? proposal.to : proposal.displaced)}
              stroke={VIZ(8)}
              strokeWidth={2}
              strokeDasharray="3 4"
            />
          )}
          {arrow}
          {Array.from({ length: n }, (_, a) => (
            <g key={`ra${a}`}>
              {chipsFor('res', a)}
              <circle cx={xA} cy={yRow(a)} r={rad} fill={resPartner[a] >= 0 ? `color-mix(in srgb, ${VIZ(1)} 30%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={lieActive && liarSide === 'res' && liarIdx === a ? VIZ(5) : VIZ(1)} strokeWidth={2.2} />
              <text x={xA} y={yRow(a)} textAnchor="middle" dominantBaseline="central" style={{ font: '700 13px var(--font-sans)', fill: 'var(--ink)' }}>
                {resName(a)}
              </text>
            </g>
          ))}
          {Array.from({ length: n }, (_, h) => (
            <g key={`hh${h}`}>
              {chipsFor('hos', h)}
              <rect x={xH - rad} y={yRow(h) - rad} width={2 * rad} height={2 * rad} rx={5} fill={hosPartner[h] >= 0 ? `color-mix(in srgb, ${VIZ(2)} 30%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={lieActive && liarSide === 'hos' && liarIdx === h ? VIZ(5) : VIZ(2)} strokeWidth={2.2} />
              <text x={xH} y={yRow(h)} textAnchor="middle" dominantBaseline="central" style={{ font: '700 13px var(--font-sans)', fill: 'var(--ink)' }}>
                {hosName(h)}
              </text>
            </g>
          ))}
        </svg>
        <Legend
          items={[
            { label: en ? 'accepts' : 'acepta', color: VIZ(6), kind: 'arrow' },
            { label: en ? 'switches partner' : 'cambia de pareja', color: VIZ(4), kind: 'arrow' },
            { label: en ? 'rejects' : 'rechaza', color: VIZ(8), kind: 'dash' },
            { label: en ? 'declared false list' : 'lista declarada falsa', color: VIZ(5), kind: 'area' },
          ]}
        />
        <div style={{ marginTop: '0.45rem' }}>
          <Player locale={locale} stepper={stepper} label={(k) => en ? (k === 0 ? 'start' : k >= cur.log.length ? 'end' : `proposal ${k}`) : (k === 0 ? 'inicio' : k >= cur.log.length ? 'fin' : `propuesta ${k}`)} />
        </div>
        <div style={{ marginTop: '0.45rem', minHeight: '4.4em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={text} />
        </div>
        {/* tabla: puesto obtenido según quién propone */}
        <div style={{ marginTop: '0.6rem', overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', font: '0.8rem/1.3 var(--font-sans)', color: 'var(--ink-2)', width: '100%', minWidth: 0, tableLayout: 'fixed' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', fontWeight: 600, padding: '0.2rem 0.3rem', width: narrow ? '30%' : '26%' }}>{en ? 'Rank obtained' : 'Puesto obtenido'}</th>
                {people.map((p) => (
                  <th key={p.key} style={{ fontWeight: 700, color: p.col, padding: '0.2rem 0', textAlign: 'center' }}>
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { label: en ? (narrow ? 'res. propose' : 'residents propose') : (narrow ? 'prop. resid.' : 'proponen residentes'), get: (p: (typeof people)[number]) => p.r1, other: (p: (typeof people)[number]) => p.r2 },
                { label: en ? (narrow ? 'hosp. propose' : 'hospitals propose') : (narrow ? 'prop. hosp.' : 'proponen hospitales'), get: (p: (typeof people)[number]) => p.r2, other: (p: (typeof people)[number]) => p.r1 },
              ].map((row) => (
                <tr key={row.label} style={{ borderTop: '1px solid var(--line)' }}>
                  <td style={{ padding: '0.25rem 0.3rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.label}</td>
                  {people.map((p) => {
                    const v = row.get(p);
                    const better = v < row.other(p);
                    return (
                      <td key={p.key} style={{ textAlign: 'center', padding: '0.25rem 0', fontWeight: better ? 800 : 500, color: better ? VIZ(6) : 'var(--ink-2)' }}>
                        {v}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ marginTop: '0.5rem', font: '0.84rem/1.45 var(--font-sans)', color: 'var(--ink-2)', borderLeft: `3px solid ${VIZ(5)}`, paddingLeft: '0.6rem' }}>
          <RichText text={lieText} />
        </div>
      </div>
    </Widget>
  );
}
