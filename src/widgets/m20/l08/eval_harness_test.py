"""Controles ligeros de contabilidad y normalización, sin modelo descargado."""
import math
from types import SimpleNamespace
import torch
import eval_harness as h


class CharTokenizer:
    def encode(self, text, add_special_tokens=False):
        return SimpleNamespace(ids=[ord(c) % 16 for c in text])
    def decode(self, ids, skip_special_tokens=False):
        return ''.join(chr(x + 65) for x in ids)


class Uniform(torch.nn.Module):
    def forward(self, x):
        return torch.zeros((*x.shape, 16), device=x.device)


adapter = h.Adapter(Uniform().to(h.DEVICE), CharTokenizer(), 3, 5, 7, False)
text = 'abcdefghijklmnop'
for stride in (1, 3, 6):
    report = h.window_ppl(adapter, text, stride)
    assert report['tokens'] == len(text)
    assert math.isclose(report['ppl'], 16, rel_tol=1e-6)
    assert math.isclose(report['nll_nats'], len(text)*math.log(16), rel_tol=1e-6)
result = h.score_choices(adapter, 'x ', ['y'])[0]
assert result['tokens'] == result['bytes'] == 2
assert math.isclose(result['total'], result['unconditional'], abs_tol=1e-6)
assert math.isclose(result['pmi'], 0, abs_tol=1e-6)
assert math.isclose(result['per_byte'], -math.log(16), rel_tol=1e-6)
assert h.extract_gsm('cost is 1,200.0') == h.extract_gsm('#### 1200')
assert h.extract_gsm('sin cifras') is None


class EndImmediately(torch.nn.Module):
    def forward(self, x):
        logits = torch.zeros((*x.shape, 16), device=x.device)
        logits[..., 5] = 10
        return logits


adapter.model = EndImmediately().to(h.DEVICE)
assert h.generate(adapter, 'abc', max_new=5) == ''  # EOS=5, BOS=3.
print('PPL: cada destino una vez; prueba de espacio, PMI/bytes y EOS correctas')
