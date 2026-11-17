import { getSession } from '@/lib/runtime/sessions';

export async function pythonJson<T>(expression: string): Promise<T> {
  let output='', error='';
  const result=await getSession('pyodide').run({code:`import json as _att_json\nprint('ATT_JSON:' + _att_json.dumps(${expression}, allow_nan=False))`,onEvent:event=>{
    if(event.type==='stream' && event.name==='stdout') output+=event.text;
    if(event.type==='error') error=`${event.ename}: ${event.evalue}`;
  }});
  if(!result.ok) throw new Error(error || 'El laboratorio no completó la consulta');
  const line=output.split('\n').find(s=>s.startsWith('ATT_JSON:'));
  if(!line) throw new Error('No llegó el resultado del laboratorio');
  return JSON.parse(line.slice('ATT_JSON:'.length)) as T;
}
