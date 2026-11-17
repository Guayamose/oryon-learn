import { getSession } from '@/lib/runtime/sessions';

/** Lee una expresión JSON del kernel local compartido con las celdas de la lección. */
export async function localJson<T>(expression: string): Promise<T> {
  let output = '', error = '';
  const outcome = await getSession('local').run({ code: `import json as _l12_json\nprint('L12_JSON:' + _l12_json.dumps(${expression}, allow_nan=False))`, onEvent: event => {
    if (event.type === 'stream' && event.name === 'stdout') output += event.text;
    if (event.type === 'error') error = `${event.ename}: ${event.evalue}`;
  } });
  if (!outcome.ok) throw new Error(error || 'La consulta no se completó');
  const line = output.split('\n').find(s => s.startsWith('L12_JSON:'));
  if (!line) throw new Error('No llegó el resultado del kernel');
  return JSON.parse(line.slice('L12_JSON:'.length)) as T;
}
