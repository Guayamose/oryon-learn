"""Sesenta tareas CSV deterministas con respuestas calculadas sin un modelo."""
import csv
from pathlib import Path
from random import Random


def build_tasks(root, count=60, seed=905):
    root = Path(root)
    root.mkdir(parents=True, exist_ok=True)
    rng = Random(seed)
    result = []
    for i in range(count):
        directory = root / f'task_{i:03d}'
        directory.mkdir(exist_ok=True)
        rows = [{'id': j, 'region': ('north', 'south')[j % 2],
                 'amount': rng.randint(1, 90), 'units': rng.randint(1, 9)} for j in range(1, 13)]
        with (directory / 'sales.csv').open('w', encoding='utf-8', newline='') as handle:
            writer = csv.DictWriter(handle, fieldnames=['id', 'region', 'amount', 'units'])
            writer.writeheader()
            writer.writerows(rows)
        clients = [{'id': j, 'active': int(j % 3 != 0)} for j in range(1, 13)]
        with (directory / 'clients.csv').open('w', encoding='utf-8', newline='') as handle:
            writer = csv.DictWriter(handle, fieldnames=['id', 'active'])
            writer.writeheader()
            writer.writerows(clients)
        kind = i % 8
        if kind == 0:
            question = 'In sales.csv, sum the amount column over all rows. Return one number.'
            answer = sum(x['amount'] for x in rows)
        elif kind == 1:
            question = 'In sales.csv, sum amount for rows where region is north. Return one number.'
            answer = sum(x['amount'] for x in rows if x['region'] == 'north')
        elif kind == 2:
            question = 'In sales.csv, count rows whose units are at least 5. Return one number.'
            answer = sum(x['units'] >= 5 for x in rows)
        elif kind == 3:
            question = 'In sales.csv, compute the maximum amount among south rows. Return one number.'
            answer = max(x['amount'] for x in rows if x['region'] == 'south')
        elif kind == 4:
            question = ('Join sales.csv to clients.csv by id. Sum sales amount where clients.active is 1. '
                        'Return one number.')
            active = {x['id'] for x in clients if x['active'] == 1}
            answer = sum(x['amount'] for x in rows if x['id'] in active)
        elif kind == 5:
            question = 'Subtract the sum of south amounts from the sum of north amounts. Return one number.'
            answer = sum(x['amount'] for x in rows if x['region']=='north') - sum(x['amount'] for x in rows if x['region']=='south')
        elif kind == 6:
            question = 'Add the maximum north amount to the maximum south amount. Return one number.'
            answer = max(x['amount'] for x in rows if x['region']=='north') + max(x['amount'] for x in rows if x['region']=='south')
        else:
            question = 'Subtract the count of rows with at least 7 units from the count with at least 3 units. Return one number.'
            answer = sum(x['units']>=3 for x in rows) - sum(x['units']>=7 for x in rows)
        result.append({'id': i, 'family': kind, 'question': question, 'answer': answer,
                       'directory': str(directory)})
    return result
