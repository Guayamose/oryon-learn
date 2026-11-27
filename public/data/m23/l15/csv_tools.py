"""Una herramienta de consulta restringida a las dos tablas de una tarea."""
import csv
import json
from pathlib import Path


def tools_for(directory):
    directory=Path(directory)
    def query(raw):
        spec=json.loads(raw)
        if not isinstance(spec,dict) or set(spec)-{'op','region','min_units'}:
            raise ValueError('invalid specification')
        op=spec.get('op')
        if op not in {'sum_amount','count_rows','max_amount','sum_active'}:
            raise ValueError('unknown operation')
        if 'region' in spec and spec['region'] not in {'north','south'}:
            raise ValueError('unknown region')
        if 'min_units' in spec and (type(spec['min_units']) is not int or not 1<=spec['min_units']<=9):
            raise ValueError('invalid threshold')
        with (directory/'sales.csv').open(encoding='utf-8',newline='') as f:
            rows=list(csv.DictReader(f))
        if 'region' in spec: rows=[r for r in rows if r['region']==spec['region']]
        if 'min_units' in spec: rows=[r for r in rows if int(r['units'])>=spec['min_units']]
        if op=='sum_active':
            with (directory/'clients.csv').open(encoding='utf-8',newline='') as f:
                active={r['id'] for r in csv.DictReader(f) if r['active']=='1'}
            rows=[r for r in rows if r['id'] in active]
        if op=='count_rows': result=len(rows)
        elif op in ('sum_amount','sum_active'): result=sum(int(r['amount']) for r in rows)
        else:
            if not rows: raise ValueError('maximum of empty subset')
            result=max(int(r['amount']) for r in rows)
        return str(result)
    def combine(raw):
        spec=json.loads(raw)
        if not isinstance(spec,dict) or set(spec)!={'op','a','b'} or spec['op'] not in ('add','subtract'):
            raise ValueError('invalid arithmetic specification')
        if type(spec['a']) is not int or type(spec['b']) is not int:
            raise ValueError('operands must be integers')
        return str(spec['a']+spec['b'] if spec['op']=='add' else spec['a']-spec['b'])
    return {'query':query,'combine':combine}
