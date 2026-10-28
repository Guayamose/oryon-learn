import { useState } from 'react';
import { Widget, Slider, Select, Segmented, Readout } from '@/widgets/kit';

type Scenario = 'valida' | 'sin_consulta' | 'k_excesivo' | 'desconocida';
type Call = { id: string; name: string; args: Record<string, unknown> };
type Result = { id: string; status: 'ok' | 'error'; content: string; originalLength: number; truncated: boolean };

const DOCUMENTS = [
  { id: 'f1', text: 'La memoria guarda los resultados de herramientas para consultarlos después.' },
  { id: 'f2', text: 'Una búsqueda devuelve fragmentos con identificadores que permiten citar su origen.' },
  { id: 'f3', text: 'El límite de salida reduce el texto que ocupa espacio en el contexto.' },
];

const SCENARIOS: { value: Scenario; label: string }[] = [
  { value: 'valida', label: 'Búsqueda válida' },
  { value: 'sin_consulta', label: 'Falta consulta' },
  { value: 'k_excesivo', label: 'k fuera de rango' },
  { value: 'desconocida', label: 'Herramienta desconocida' },
];

function makeCall(id: string, scenario: Scenario): Call {
  if (scenario === 'sin_consulta') return { id, name: 'buscar', args: { k: 2 } };
  if (scenario === 'k_excesivo') return { id, name: 'buscar', args: { consulta: 'contexto', k: 8 } };
  if (scenario === 'desconocida') return { id, name: 'borrar', args: { consulta: 'contexto', k: 2 } };
  return { id, name: 'buscar', args: { consulta: id === 'A' ? 'contexto' : 'herramientas', k: 2 } };
}

/** Simula validación, respuestas limitadas y asociación por ID en dos llamadas. */
function simulate(call: Call, maxChars: number): Result {
  let error: string | null = null;
  if (call.name !== 'buscar') error = 'Herramienta desconocida. Disponible: buscar.';
  else if (typeof call.args.consulta !== 'string' || !call.args.consulta.trim()) error = 'consulta debe ser una cadena no vacía.';
  else if (!Number.isInteger(call.args.k) || Number(call.args.k) < 1 || Number(call.args.k) > 5) error = 'k debe ser un entero entre 1 y 5.';
  else if (Object.keys(call.args).some((key) => !['consulta', 'k'].includes(key))) error = 'Argumento no permitido.';
  if (error) return { id: call.id, status: 'error', content: error, originalLength: error.length, truncated: false };
  const query = String(call.args.consulta).toLocaleLowerCase('es');
  const matches = DOCUMENTS.filter((doc) => doc.text.toLocaleLowerCase('es').includes(query)).slice(0, Number(call.args.k));
  const content = matches.length ? matches.map((doc) => `[${doc.id}] ${doc.text}`).join('\n') : 'Sin coincidencias.';
  return { id: call.id, status: 'ok', content: content.slice(0, maxChars), originalLength: content.length, truncated: content.length > maxChars };
}

const panelStyle = { minWidth: 0, border: '1px solid var(--line)', borderRadius: 8, padding: '0.7rem', background: 'var(--viz-surface)' };
const codeStyle = { whiteSpace: 'pre-wrap' as const, overflowWrap: 'anywhere' as const, color: 'var(--ink)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' };

/** Permite explorar una simulación determinista del protocolo de llamadas y resultados. */
export default function ToolProtocolExplorer() {
  const [a, setA] = useState<Scenario>('valida');
  const [b, setB] = useState<Scenario>('sin_consulta');
  const [limit, setLimit] = useState(50);
  const [order, setOrder] = useState<'igual' | 'inverso'>('inverso');
  const calls = [makeCall('A', a), makeCall('B', b)];
  const results = calls.map((call) => simulate(call, limit));
  const displayed = order === 'inverso' ? [...results].reverse() : results;
  const reset = () => { setA('valida'); setB('sin_consulta'); setLimit(50); setOrder('inverso'); };

  return <Widget layout="bottom" onReset={reset}
    hint="Cambia los argumentos y el orden de entrega. Observa dónde se rechaza una llamada y cómo el ID identifica cada resultado."
    controls={<>
      <Select label="Llamada A" value={a} options={SCENARIOS} onChange={setA} />
      <Select label="Llamada B" value={b} options={SCENARIOS} onChange={setB} />
      <Slider label="Límite de contenido, caracteres" value={limit} min={10} max={120} step={10} onChange={setLimit} format={(n) => String(n)} />
      <Segmented label="Orden de entrega" value={order} onChange={setOrder} options={[{ value: 'igual', label: 'A, B' }, { value: 'inverso', label: 'B, A' }]} />
    </>}
    readouts={<>
      <Readout label="Llamadas aceptadas por el esquema" value={`${results.filter((x) => x.status === 'ok').length}/2`} />
      <Readout label="Respuestas recortadas" value={String(results.filter((x) => x.truncated).length)} />
    </>}
  >
    <p style={{ margin: '0 0 0.65rem', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
      Simulación con tres fichas ficticias. No ejecuta herramientas ni mide un modelo. Buscar exige una consulta no vacía y k entero entre 1 y 5; compara la consulta como subcadena, sin distinguir mayúsculas.
    </p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 15rem), 1fr))', gap: '0.65rem', minWidth: 0 }}>
      <section style={panelStyle} aria-label="Llamadas propuestas">
        <strong style={{ color: 'var(--ink)' }}>1. Llamadas propuestas</strong>
        {calls.map((call) => <pre key={call.id} style={codeStyle}>{JSON.stringify(call, null, 2)}</pre>)}
      </section>
      <section style={panelStyle} aria-label="Respuestas del despachador" aria-live="polite">
        <strong style={{ color: 'var(--ink)' }}>2. Respuestas por ID</strong>
        {displayed.map((result) => <div key={result.id} style={{ marginTop: '0.65rem', borderLeft: `3px solid ${result.status === 'ok' ? 'var(--viz-3)' : 'var(--viz-2)'}`, paddingLeft: '0.55rem', minWidth: 0 }}>
          <div style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)', fontWeight: 650 }}>{result.id}: {result.status === 'ok' ? 'búsqueda simulada' : 'error de validación'}</div>
          <pre style={codeStyle}>{result.content}</pre>
          {result.status === 'ok' && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.3rem 0 0' }}>
            {result.truncated ? `Contenido recortado: ${result.content.length} de ${result.originalLength} caracteres.` : `Contenido completo: ${result.originalLength} caracteres.`}
          </p>}
        </div>)}
      </section>
    </div>
    <p style={{ margin: '0.65rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
      El límite solo recorta el contenido de resultados correctos; el ID, el estado, la marca de recorte y los errores se conservan. Cambiar el orden de entrega no cambia a qué llamada corresponde cada respuesta. Los caracteres no son tokens.
    </p>
  </Widget>;
}
