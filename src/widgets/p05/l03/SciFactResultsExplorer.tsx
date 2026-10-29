import { useId, useState, type ChangeEvent } from 'react';
import { Widget, Segmented, Select, Button, Readout, Legend, pct, r2 } from '@/widgets/kit';
import data from './SciFactTrainRanks.json';

type Row = [string, number, number, number | null, number | null];
type Filter = 'todas' | 'una' | 'varias';
type Claims = Record<string, string>;
const ROWS = (data.rows as Row[]).slice().sort((a, b) => Number(a[0]) - Number(b[0]));
const COLORS = ['var(--viz-1)', 'var(--viz-3)', 'var(--viz-2)'];
const METHODS = ['BM25', 'Denso exacto', 'RRF'] as const;
const CLAIMS_URL = 'https://scifact.s3-us-west-2.amazonaws.com/release/latest/data.tar.gz';
const LICENSE_URL = 'https://github.com/allenai/scifact/blob/master/LICENSE.md';

/** Lee los rangos medidos en SciFact train y, tras verificar su hash, las afirmaciones originales. */
export default function SciFactResultsExplorer() {
  const [filter, setFilter] = useState<Filter>('todas');
  const [selectedId, setSelectedId] = useState('1000');
  const [search, setSearch] = useState('');
  const [claims, setClaims] = useState<Claims | null>(null);
  const [status, setStatus] = useState('Carga claims_train.jsonl para ver el texto de las afirmaciones.');
  const inputId = useId();
  const fileId = useId();
  const term = search.trim().toLowerCase();
  const visible = ROWS.filter((r) => (filter === 'todas' || (filter === 'una' ? r[1] === 1 : r[1] > 1)) &&
    (!term || r[0].includes(term) || (claims?.[r[0]] ?? '').toLowerCase().includes(term)));
  const selected = visible.find((r) => r[0] === selectedId) ?? visible[0];
  const index = selected ? visible.indexOf(selected) : -1;
  const countTop10 = (col: 2 | 3 | 4) => visible.filter((r) => r[col] !== null && (r[col] as number) <= 10).length;
  const ranks = selected ? [selected[2], selected[3], selected[4]] : [];

  const loadClaims = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setClaims(null);
    setStatus('Comprobando la huella del archivo...');
    try {
      if (!globalThis.crypto?.subtle) throw new Error('El navegador requiere un contexto seguro para comprobar SHA-256.');
      const bytes = await file.arrayBuffer();
      const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
      const actual = Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('');
      if (actual !== data.claims_train_sha256) throw new Error('La huella no coincide con el archivo de la ejecución.');
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      const ids = new Set(ROWS.map((r) => r[0]));
      const parsed: Claims = {};
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const claim = JSON.parse(line) as { id: number | string; claim: unknown };
        const id = String(claim.id);
        if (!ids.has(id)) continue;
        if (typeof claim.claim !== 'string' || !claim.claim.trim() || id in parsed) throw new Error('Falta texto o hay IDs duplicados.');
        parsed[id] = claim.claim;
      }
      if (Object.keys(parsed).length !== ROWS.length) throw new Error('El archivo no contiene los 505 IDs esperados.');
      setClaims(parsed);
      setStatus(`SHA-256 verificado; ${ROWS.length} afirmaciones de train disponibles.`);
    } catch (error) {
      setStatus(`No se cargó el archivo: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const reset = () => { setFilter('todas'); setSelectedId('1000'); setSearch(''); };

  const describe = (method: number, rank: number | null) => {
    if (rank === null) return method === 1 ? 'sin positivo anotado en los 100 primeros' : 'sin positivo anotado en la unión de candidatos';
    return `posición ${rank}${rank > 10 ? ', fuera del top 10' : ''}`;
  };

  return <Widget layout="bottom" onReset={reset}
    hint="Filtra por número de documentos con evidencia y cambia de afirmación. Los cuadros muestran el primer positivo anotado en las diez primeras posiciones."
    controls={<>
      <Segmented label="Documentos con evidencia anotada" value={filter} onChange={setFilter} options={[
        { value: 'todas', label: 'Todos' }, { value: 'una', label: '1 documento' }, { value: 'varias', label: '2 o más' },
      ]} />
      <div style={{ minWidth: 0 }}>
        <label htmlFor={inputId} style={{ display: 'block', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>Buscar ID o texto cargado</label>
        <input id={inputId} type="search" value={search} onChange={(e) => setSearch(e.target.value)}
          style={{ boxSizing: 'border-box', width: '100%', minWidth: 0, padding: '0.4rem', color: 'var(--ink)', background: 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: 4 }} />
      </div>
      {selected && <Select label="Afirmación" value={selected[0]} onChange={setSelectedId} options={visible.map((r) => ({ value: r[0], label: `ID ${r[0]}` }))} />}
      <div style={{ minWidth: 0 }}>
        <label htmlFor={fileId} style={{ display: 'block', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>Archivo oficial claims_train.jsonl</label>
        <input id={fileId} type="file" accept=".jsonl,application/json,text/plain" onChange={loadClaims}
          style={{ maxWidth: '100%', color: 'var(--ink)', fontSize: 'var(--text-xs)' }} />
      </div>
    </>}
    readouts={<>
      <Readout label="Afirmaciones en el filtro" value={`${visible.length} de ${ROWS.length}`} />
      {selected && <Readout label="Documentos con evidencia" value={String(selected[1])} />}
      {selected && ranks.map((rank, i) => <Readout key={METHODS[i]} label={`Primer positivo anotado: ${METHODS[i]}`} value={describe(i, rank)} color={COLORS[i]} />)}
    </>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0 0 0.45rem' }}>
      SciFact train externo, con juicios humanos originales cruzados con BEIR. Son los rangos de la ejecución de referencia del laboratorio: no es tu conjunto de desarrollo de la lección anterior ni una evaluación de prueba independiente.
    </p>
    {selected ? <>
      <p style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>
        <strong>{`Afirmación ${selected[0]}: `}</strong>{claims?.[selected[0]] ?? 'texto disponible tras cargar el archivo original verificado'}
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
        <Button onClick={() => setSelectedId(visible[index - 1][0])} disabled={index <= 0}>Anterior</Button>
        <Button onClick={() => setSelectedId(visible[index + 1][0])} disabled={index < 0 || index >= visible.length - 1}>Siguiente</Button>
        <span style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', alignSelf: 'center' }}>{`${index + 1} de ${visible.length}`}</span>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', gap: 2, marginBottom: 3 }} aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => <span key={i} style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: '0.65rem' }}>{i + 1}</span>)}
        </div>
        {METHODS.map((method, i) => {
          const rank = ranks[i];
          return <div key={method} role="img" aria-label={`${method}: ${describe(i, rank)}`} style={{ marginBottom: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', fontSize: 'var(--text-xs)', color: 'var(--ink)' }}>
              <strong>{method}</strong><span>{describe(i, rank)}</span>
            </div>
            <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', gap: 2, marginTop: 3 }}>
              {Array.from({ length: 10 }, (_, j) => <span key={j} style={{ height: 15, border: '1px solid var(--line-strong)', background: rank === j + 1 ? COLORS[i] : 'var(--viz-surface)', borderRadius: 2 }} />)}
            </div>
          </div>;
        })}
      </div>
    </> : <p style={{ color: 'var(--ink-2)' }}>No hay afirmaciones que coincidan con el filtro.</p>}
    <Legend items={METHODS.map((method, i) => ({ label: method, color: COLORS[i], kind: 'area' as const }))} />
    {visible.length > 0 && <div style={{ marginTop: '0.75rem' }}>
      <strong style={{ fontSize: 'var(--text-xs)' }}>Primer positivo anotado en top 10 dentro del filtro</strong>
      {METHODS.map((method, i) => {
        const count = countTop10((i + 2) as 2 | 3 | 4);
        return <div key={method} style={{ marginTop: '0.3rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink)', fontSize: 'var(--text-xs)' }}>
            <span>{method}</span><span>{`${count}/${visible.length} (${pct(count / visible.length)})`}</span>
          </div>
          <div style={{ width: '100%', height: 7, background: 'var(--surface-3)' }}><div style={{ width: `${r2(100 * count / visible.length)}%`, height: '100%', background: COLORS[i] }} /></div>
        </div>;
      })}
    </div>}
    <p role="status" style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.65rem 0 0', overflowWrap: 'anywhere' }}>{status}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      Descarga el <a href={CLAIMS_URL}>archivo oficial de SciFact</a>, extrae de él <code>claims_train.jsonl</code> y selecciónalo arriba. Solo se leen sus afirmaciones train; las frases permanecen en el navegador. La huella esperada es <code>{data.claims_train_sha256}</code>. Afirmaciones y anotaciones de Wadden et al., SciFact, <a href={LICENSE_URL}>CC BY 4.0</a>.
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      BM25 ordena los {data.documents} documentos. El denso devuelve solo sus primeros {data.rrf_depth}; RRF fusiona los primeros {data.rrf_depth} de BM25 y del denso con K = {data.rrf_offset}. «Sin positivo anotado» no significa ausencia de otra evidencia pertinente. El rango del primero no mide cuántos de los demás se recuperaron.
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      BM25 y RRF desempatan por ID ascendente en orden lexicográfico; el denso usa el orden devuelto por FAISS. En las 809 consultas ANN hubo un empate de puntuación en el corte del top 10.
    </p>
    <details style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.35rem', overflowWrap: 'anywhere' }}>
      <summary>Procedencia de los rangos</summary>
      <p>Los {data.queries} registros derivan de <code>consultas-scifact-train.jsonl</code>, SHA-256 <code>{data.source_output_sha256}</code>, de la ejecución de la lección; resumen SHA-256 <code>{data.summary_sha256}</code>. Archivo SciFact original SHA-256 <code>{data.original_archive_sha256}</code>; archivo BEIR SciFact SHA-256 <code>{data.beir_archive_sha256}</code>; qrels train SHA-256 <code>{data.train_qrels_sha256}</code>.</p>
    </details>
  </Widget>;
}
