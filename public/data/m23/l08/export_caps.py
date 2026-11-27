"""Exporta las 600 trazas cap emparejadas de una campaña real terminada."""
import argparse,gzip,hashlib,json,os
from pathlib import Path

CAPS=('cap256','cap512','cap1024')
REQUIRED=('problem','condition','level','thought','answer','correct','input_tokens',
          'thought_tokens','closing_tokens','answer_tokens','forced_close')
def sha(path):
 h=hashlib.sha256()
 with Path(path).open('rb') as f:
  for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
 return h.hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('--traces',required=True);p.add_argument('--output',required=True)
 p.add_argument('--protocol-output',required=True);p.add_argument('--count',type=int,default=200);a=p.parse_args()
 if a.count!=200:raise ValueError('Contrato requiere exactamente 200 problemas')
 root=Path(a.traces);protocol=json.loads((root/'protocol.json').read_text(encoding='utf8'))
 if protocol['rows']!=[0,199] or any(k not in protocol['conditions'] for k in CAPS):
  raise ValueError('El protocolo no corresponde a la campaña de 200 problemas')
 lines=[];identity={}
 for name in CAPS:
  for i in range(a.count):
   row=json.loads((root/f'{i:03d}-{name}.json').read_text(encoding='utf8'))
   if any(k not in row for k in REQUIRED) or row['problem']!=i or row['condition']!=name:
    raise ValueError(f'Traza incompatible: {i} {name}')
   if not isinstance(row['thought'],str) or (row['correct'] is not None and type(row['correct']) is not bool):
    raise ValueError('Contenido o veredicto inválido')
   if any(not isinstance(row[k],int) or row[k]<0 for k in ('input_tokens','thought_tokens','closing_tokens','answer_tokens')):
    raise ValueError('Conteo de tokens inválido')
   identity.setdefault(i,row['unique_id'])
   if identity[i]!=row['unique_id']:raise ValueError('Los problemas no están emparejados')
   lines.append(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
 assert len(lines)==600 and len(set(identity.values()))==200
 output=Path(a.output);output.parent.mkdir(parents=True,exist_ok=True)
 temporary=output.with_suffix(output.suffix+'.tmp')
 with temporary.open('wb') as raw:
  with gzip.GzipFile(fileobj=raw,mode='wb',mtime=0,filename='') as z:
   z.write(''.join(lines).encode('utf8'))
 os.replace(temporary,output)
 target=Path(a.protocol_output);tmp=target.with_suffix(target.suffix+'.tmp')
 tmp.write_text(json.dumps(protocol,ensure_ascii=False,indent=2),encoding='utf8');os.replace(tmp,target)
 print('trazas',len(lines),'datos SHA256',sha(output),'protocolo SHA256',sha(target))

if __name__=='__main__':main()
