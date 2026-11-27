"""Puente JSON local para ejecutar acciones en un lote sandbox."""
import json
import sys
from sandbox import run_actions

request=json.load(sys.stdin)
if set(request)!={'actions'} or not isinstance(request['actions'],list):raise ValueError('expected actions')
print(json.dumps(run_actions(request['actions'],timeout=30),ensure_ascii=False))
