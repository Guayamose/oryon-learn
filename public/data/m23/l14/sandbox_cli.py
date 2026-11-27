"""Puente JSON local para llamar al sandbox de l14 desde Windows/WSL."""
import json
import sys
from sandbox import run_sandboxed

request=json.load(sys.stdin)
if set(request) != {'code'} or not isinstance(request['code'],str):
    raise ValueError('se espera un objeto con código textual')
print(json.dumps(run_sandboxed(request['code'],timeout=30),ensure_ascii=False))
