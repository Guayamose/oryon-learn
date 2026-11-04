"""Adaptador HF de inferencia para comparar MiniLlama real con lm-eval."""
import json
import os
import torch
from transformers import PretrainedConfig, PreTrainedModel, PreTrainedTokenizerFast
from transformers.modeling_outputs import CausalLMOutput
from lm_eval.api.instance import Instance
from lm_eval.models.huggingface import HFLM
import eval_harness as harness

adapter = harness.load_l07(os.environ['ORYON_L07_CHECKPOINT'], os.environ['ORYON_L07_DATA_DIR'])
special = '<oryon-eot>'
tokenizer = PreTrainedTokenizerFast(tokenizer_object=adapter.tokenizer,
                                    bos_token=special, eos_token=special, pad_token=special)
assert tokenizer.eos_token_id == tokenizer.bos_token_id == adapter.bos


class Config(PretrainedConfig):
    model_type = 'oryon_mini_llama'


class Wrapper(PreTrainedModel):
    config_class = Config
    def __init__(self, model):
        config = Config(vocab_size=tokenizer.eos_token_id+1, n_positions=adapter.context,
                        max_position_embeddings=adapter.context, is_encoder_decoder=False,
                        bos_token_id=adapter.bos, eos_token_id=adapter.eos, pad_token_id=adapter.eos)
        super().__init__(config)
        self.base = model
    def forward(self, input_ids=None, attention_mask=None, **kwargs):
        return CausalLMOutput(logits=self.base(input_ids))


wrapped = Wrapper(adapter.model).eval()
lm = HFLM(pretrained=wrapped, tokenizer=tokenizer, backend='causal',
          batch_size=1, max_length=adapter.context, add_bos_token=False)
examples = [('A man is', ' sitting on a roof.'), ('A lady walks', ' to a barbell.')]
requests = [Instance(request_type='loglikelihood', doc={}, arguments=pair, idx=i)
            for i, pair in enumerate(examples)]
reference = lm.loglikelihood(requests, disable_tqdm=True)
rows = []
for (context, continuation), (score, greedy) in zip(examples, reference):
    assert adapter.encode(context) == tokenizer.encode(context, add_special_tokens=False)
    assert adapter.encode(context+continuation) == tokenizer.encode(context+continuation, add_special_tokens=False)
    own = harness.score_choices(adapter, context, [continuation])[0]['total']
    rows.append({'context':context,'continuation':continuation,'ours':own,
                 'lm_eval':float(score),'difference':own-float(score),'greedy':bool(greedy)})
assert max(abs(row['difference']) for row in rows) < 3e-4
path = harness.OUT/'l07-lm-eval-comparison.json'
path.write_text(json.dumps({'checkpoint_sha256':harness.file_sha(os.environ['ORYON_L07_CHECKPOINT']),
                            'examples':'fragmentos de dos contextos HellaSwag', 'pairs':rows},
                           ensure_ascii=False,indent=2),encoding='utf-8')
print('MiniLlama: comparación lm-eval en dos pares:', path, flush=True)
