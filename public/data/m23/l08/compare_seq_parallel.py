"""Comparación exploratoria de trazas existentes; no iguala FLOPs ni verifica sin referencia."""
import argparse
import gzip
import json
import random
from pathlib import Path
from statistics import mean


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--traces', required=True, help='budget-all-1000.jsonl.gz')
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    with gzip.open(args.traces, 'rt', encoding='utf8') as stream:
        rows = [json.loads(line) for line in stream if line.strip()]
    by_key = {(row['problem'], row['condition']): row for row in rows}
    conditions = ('cap256', 'cap512', 'cap1024', 'wait1', 'wait2')
    expected = {(i, c) for i in range(200) for c in conditions}
    if len(rows) != 1000 or set(by_key) != expected:
        raise ValueError('Se necesitan las cinco condiciones de los mismos 200 problemas')
    for i in range(200):
        if len({(by_key[i, c]['unique_id'], by_key[i, c]['gold']) for c in conditions}) != 1:
            raise ValueError(f'Identidad o referencia incompatible: {i}')

    keys = ('input_tokens', 'thought_tokens', 'answer_tokens', 'injected_tokens', 'closing_tokens')
    pair = [[by_key[i, 'cap256'], by_key[i, 'cap512']] for i in range(200)]
    sequential = [[by_key[i, 'wait1']] for i in range(200)]
    def describe(groups):
        outcomes = [int(any(row['correct'] is True for row in group)) for group in groups]
        costs = {key: mean(sum(row[key] for row in group) for group in groups) for key in keys}
        return outcomes, {'aciertos': sum(outcomes), 'problemas': len(groups), 'media_tokens': costs}

    parallel_values, parallel = describe(pair)
    sequential_values, seq = describe(sequential)
    differences = [a-b for a, b in zip(parallel_values, sequential_values)]
    rng = random.Random(73)
    boot = sorted(mean(rng.choice(differences) for _ in differences) for _ in range(2000))
    output = {'dos_intentos_oraculo': parallel, 'una_espera': seq,
              'diferencia_pareada': mean(differences), 'ic95_bootstrap': [boot[49], boot[1949]],
              'advertencia': 'Exploratorio: la referencia selecciona el oráculo, las semillas se comparten y los costes no están igualados. Los tokens no son FLOPs ni latencia; no incluyen todos los costes de prefill y selección.'}
    Path(args.output).write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding='utf8')
    print(json.dumps(output, ensure_ascii=False))


if __name__ == '__main__':
    main()
