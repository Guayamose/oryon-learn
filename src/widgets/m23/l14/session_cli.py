"""Puente JSONL local hacia una sesión WSL persistente, sin cuentas ni red."""
import json
import sys
from sandbox_session import SandboxSession

try:
    with SandboxSession() as session:
        print(json.dumps({'ready':True}),flush=True)
        for line in sys.stdin:
            message=json.loads(line)
            if message=={'close':True}:break
            if set(message)!={'code'}:raise ValueError('invalid request')
            print(json.dumps({'result':session.execute(message['code'])},ensure_ascii=False),flush=True)
except Exception as exc:
    print(json.dumps({'error':type(exc).__name__,'message':str(exc)},ensure_ascii=False),flush=True)
    raise
