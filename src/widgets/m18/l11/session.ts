import { getSession } from '@/lib/runtime/sessions';

/** Consulta el kernel Pyodide de la lección con una única salida JSON identificable. */
export async function pythonJson<T>(expression: string): Promise<T> {
  let output = '', error = '';
  const outcome = await getSession('pyodide').run({
    code: `import json as _gpt_json\nprint('GPT_JSON:' + _gpt_json.dumps(${expression}, allow_nan=False))`,
    onEvent: event => {
      if (event.type === 'stream' && event.name === 'stdout') output += event.text;
      if (event.type === 'error') error = `${event.ename}: ${event.evalue}`;
    },
  });
  if (!outcome.ok) throw new Error(error || 'El kernel no pudo completar la operación');
  const line = output.split('\n').find(s => s.startsWith('GPT_JSON:'));
  if (!line) throw new Error('El kernel no devolvió datos');
  return JSON.parse(line.slice('GPT_JSON:'.length)) as T;
}
