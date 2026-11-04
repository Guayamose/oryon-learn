"""Pruebas ligeras de redacción y límites, sin importar modelos."""
import ast
import ipaddress
import re
from pathlib import Path

source = Path(__file__).with_name('web_pipeline.py').read_text(encoding='utf-8')
tree = ast.parse(source)
function = next(x for x in tree.body if isinstance(x, ast.FunctionDef) and x.name == 'pii_redact')
scope = {'re':re, 'ipaddress':ipaddress}
exec(compile(ast.Module(body=[function],type_ignores=[]),'<redactor>','exec'),scope)
redact = scope['pii_redact']
text, counts = redact('Escribe a ana@example.test. La versión v1.2.3.4 funciona.')
assert text == 'Escribe a [EMAIL]. La versión v1.2.3.4 funciona.'
assert counts == {'email':1,'ipv4':0,'phone_es':0}
text, counts = redact('Equipo 192.168.1.1, teléfono +34 612 34 56 78.')
assert text == 'Equipo [IPV4], teléfono [PHONE_ES].'
assert counts == {'email':0,'ipv4':1,'phone_es':1}
text, counts = redact('No es IP: 999.888.777.666; variable abc612345678x.')
assert text == 'No es IP: 999.888.777.666; variable abc612345678x.'
assert counts == {'email':0,'ipv4':0,'phone_es':0}
print('Correo seguido de punto, IPv4, teléfono y falsos positivos controlados: correcto')
