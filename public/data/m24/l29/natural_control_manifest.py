"""Prepara control de las grabaciones naturales emparejadas con las frases F5."""
import argparse,json,os
from pathlib import Path
from vocoder_lab import sha

def main():
    p=argparse.ArgumentParser();p.add_argument('--generated',required=True);p.add_argument('--data',required=True);p.add_argument('--out',required=True);args=p.parse_args()
    source=Path(args.generated);root=Path(args.data);out=Path(args.out);out.mkdir(parents=True,exist_ok=True)
    generated=[json.loads(x) for x in (source/'manifest.jsonl').read_text(encoding='utf8').splitlines() if x.strip()]
    contract=json.loads((root/'subset-manifest.json').read_text(encoding='utf8'))
    lines=[]
    for row in generated:
        key=row['id']
        if key not in contract['test']:raise ValueError('frase no pertenece al conjunto de prueba')
        wav=(root/'subset'/f'{key}.wav').resolve()
        lines.append({'id':key,'audio':os.path.relpath(wav,out.resolve()),'sha256':sha(wav)})
    (out/'manifest.jsonl').write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n' for x in lines),encoding='utf8')
    print('muestras naturales emparejadas',len(lines),flush=True)

if __name__=='__main__':main()
