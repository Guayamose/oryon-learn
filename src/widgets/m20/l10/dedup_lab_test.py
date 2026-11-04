"""Pruebas acotadas de colisiones de hash y eliminación de spans."""
import importlib.util, json, tempfile
from pathlib import Path

spec = importlib.util.spec_from_file_location('dedup_lab','src/widgets/m20/l10/dedup_lab.py')
lab = importlib.util.module_from_spec(spec); spec.loader.exec_module(lab)
with tempfile.TemporaryDirectory(dir='.reports/codex/m20-l10') as temp:
    root = Path(temp); source = root/'input'; source.mkdir()
    rows = [{'id':'a','text':'alpha\nbeta\n\n','split':'test'}, {'id':'b','text':'alpha\ngamma\n','split':'train'},
            {'id':'c','text':'alpha\nbeta\n\n','split':'train'}]
    (source/'corpus-redacted.jsonl').write_text(''.join(json.dumps(x)+'\n' for x in rows),encoding='utf-8')
    (source/'records.json').write_text(json.dumps({'records':[{'id':x['id'],'source':'test','redacted_tokens':0} for x in rows]}),encoding='utf-8')
    lab.SOURCE = source; lab.OUT = root/'output'; lab.WORKERS = 1
    original_digest = lab.digest
    lab.digest = lambda data: 'colision_controlada' if data in (b'alpha\n',b'beta\n',b'alpha\nbeta\n\n',b'alpha\ngamma\n') else original_digest(data)
    lab.os.environ['ORYON_COMPARE_DATATROVE'] = '0'
    lab.main()
    cleaned = [json.loads(x) for x in (lab.OUT/'lines-deduplicated-private.jsonl').read_text(encoding='utf-8').splitlines()]
    assert cleaned[0]['text'] == 'alpha\nbeta\n\n'
    assert cleaned[1]['text'] == 'gamma\n'
    assert cleaned[2]['text'] == '\n'
    assert [x['split'] for x in cleaned] == ['test','train','train']
    report = json.loads((lab.OUT/'dedup-report.json').read_text(encoding='utf-8'))
    assert report['repeated_nonempty_lines'] == 3
    retained = [json.loads(x) for x in (lab.OUT/'retained-private.jsonl').read_text(encoding='utf-8').splitlines()]
    assignments = [json.loads(x) for x in (lab.OUT/'assignments-private.jsonl').read_text(encoding='utf-8').splitlines()]
    assert [x['id'] for x in retained] == ['a','b']
    assert assignments[2]['representative_id'] == 'a' and assignments[2]['split'] == 'train'
    assert report['cross_split_components'] == 1
    shared = ' '.join(f'word{i}' for i in range(60))
    result = lab.suffix_repetitions([shared,'start '+shared+' end'],minimum=50)
    assert result['removed_tokens_per_document'] == [0,60]
    assert result['cleaned_token_sequences'][1] == ['start','end']
    one = ' '.join(f'x{i}' for i in range(8))
    assert lab.suffix_repetitions([one,one,one],minimum=8)['removed_tokens_per_document'] == [0,8,8]
    assert lab.suffix_repetitions([one+' gap '+one],minimum=8)['removed_tokens_per_document'] == [8]
    assert lab.suffix_repetitions([one*100],max_tokens=9,minimum=8)['tokens_indexed'] == 9
    dsu = lab.DSU(4); lab.union_exact_texts(dsu,['', '', 'short', 'other'])
    assert dsu.find(0) == dsu.find(1) and dsu.find(0) != dsu.find(2)
print('Colisión forzada y eliminación de spans: correctas')
