"""Deriva etiquetas v2 sin modificar la campaña original."""
import argparse, hashlib, json
from pathlib import Path
import answer_extract_v2 as v2
import train_generate_fast as common

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--input', required=True)
    ap.add_argument('--output', required=True)
    ap.add_argument('--smoke', action='store_true')
    args = ap.parse_args()
    source, output = Path(args.input), Path(args.output)
    if source.resolve() == output.resolve():
        raise ValueError('La salida derivada debe ser distinta del original')
    rows = [json.loads(x) for x in source.read_text(encoding='utf8').splitlines()]
    keys = {(r['problem'], r['sample']) for r in rows}
    if len(keys) != len(rows) or (not args.smoke and keys != {(i,j) for i in range(2000) for j in range(16)}):
        raise ValueError('Corpus incompleto o duplicado')
    changed = 0
    for row in rows:
        old = common.extract(row['text'])
        if (old != row['answer'] or row['label'] != (None if old is None else int(old == row['reference']))):
            raise ValueError('La etiqueta original no coincide con el extractor anterior')
        answer = v2.extract(row['text'], truncated=row['truncated'])
        row['answer_original'], row['label_original'] = row['answer'], row['label']
        row['answer'] = answer
        row['label'] = None if answer is None else int(answer == row['reference'])
        row['extractor_version'] = 'v2-final-line-nontruncated'
        changed += answer != old
    payload = ''.join(json.dumps(r, ensure_ascii=False)+'\n' for r in rows).encode('utf8')
    manifest = {'source_sha256': common.digest(source), 'output_sha256': hashlib.sha256(payload).hexdigest(),
                'extractor_sha256': common.digest(v2.__file__), 'helper_sha256': common.digest(common.__file__),
                'code_sha256': common.digest(__file__), 'rows': len(rows), 'changed': changed, 'smoke': args.smoke}
    meta = output.with_suffix(output.suffix+'.protocol.json')
    if output.exists() and common.digest(output) != manifest['output_sha256']:
        raise ValueError('La salida previa no coincide con la derivación')
    if meta.exists() and json.loads(meta.read_text(encoding='utf8')) != manifest:
        raise ValueError('El manifiesto previo no coincide con la derivación')
    if not output.exists():
        common.atomic_write(output, payload)
    if not meta.exists():
        common.atomic_write(meta, json.dumps(manifest, ensure_ascii=False, indent=2).encode('utf8'))
    print('filas',len(rows),'recuperadas',changed,'SHA256',manifest['output_sha256'],flush=True)

if __name__ == '__main__':
    main()
