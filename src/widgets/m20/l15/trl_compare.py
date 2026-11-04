"""Contraste de un lote empaquetado entre SFT manual y TRL SFTTrainer."""
import gc, hashlib, json, os
from pathlib import Path
import torch
from torch.nn import functional as F
from datasets import IterableDataset
from safetensors import safe_open
from transformers import AutoModelForCausalLM, AutoTokenizer

try:
    import trl
    from trl import SFTConfig, SFTTrainer
except ImportError as exc:
    raise ImportError('Instala una versión compatible de TRL y sus dependencias para ejecutar este contraste') from exc

OUT = Path(os.getenv('ORYON_SFT_DIR', './oryon-sft'))
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
MODEL = 'HuggingFaceTB/SmolLM2-135M'
REVISION = '93efa2f097d58c2a74874c7e644dbc9b0cee75a2'

def json_hash(value):
    encoded = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(encoded.encode('utf-8')).hexdigest()

def collate(rows):
    if len(rows) != 1:
        raise ValueError('El contraste usa exactamente un paquete por microbatch')
    row = rows[0]
    lengths = row['segment_lengths']
    if not lengths or any(n <= 0 for n in lengths) or sum(lengths) != len(row['input_ids']):
        raise ValueError('Longitudes incompatibles')
    if len(row['labels']) != len(row['input_ids']):
        raise ValueError('Etiquetas incompatibles')
    ids = torch.tensor([row['input_ids']], dtype=torch.long)
    labels = torch.tensor([row['labels']], dtype=torch.long)
    positions = torch.tensor([sum((list(range(n)) for n in lengths), [])], dtype=torch.long)
    groups = torch.tensor(sum(([i] * n for i, n in enumerate(lengths)), []))
    same = groups[:, None] == groups[None, :]
    allowed = same & torch.ones_like(same, dtype=torch.bool).tril()
    return {'input_ids': ids, 'labels': labels, 'position_ids': positions,
            'attention_mask': allowed[None, None]}

def file_hash(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''): h.update(block)
    return h.hexdigest()

def groups_from_file(filename):
    current = None
    packs = []
    with open(filename, encoding='utf-8') as stream:
        for line in stream:
            row = json.loads(line)
            update = row['update']
            if current is None: current = update
            if update != current:
                yield {'packs': packs}
                packs, current = [], update
            packs.append({k: row[k] for k in ('input_ids', 'labels', 'segment_lengths')})
    if packs: yield {'packs': packs}

def group_collator(rows):
    if len(rows) != 1: raise ValueError('Cada entrada representa una actualización')
    return {'packs': rows[0]['packs']}

class ReplayTrainer(SFTTrainer):
    # Un batch del Trainer equivale a una actualización original completa.
    # No se usa el packing automático ni su acumulación por microbatch.
    def training_step(self, model, inputs, num_items_in_batch=None):
        model.train()
        packs = inputs['packs']
        total = sum(sum(x != -100 for x in p['labels'][1:]) for p in packs)
        if not total: raise ValueError('Actualización sin objetivos')
        sum_loss = 0.
        for pack in packs:
            batch = {k: v.to(self.accelerator.device) for k, v in collate([pack]).items()}
            with self.compute_loss_context_manager():
                loss = self.compute_loss(model, batch, num_items_in_batch=total)
            sum_loss += float(loss.detach().item())
            self.accelerator.backward(loss)
        self.replayed.append({'assistant_tokens': total, 'microbatches': len(packs),
                              'nats_per_token': sum_loss})
        return torch.tensor(sum_loss, device=self.accelerator.device)

def main():
    report = json.loads((OUT / 'sft-report.json').read_text(encoding='utf-8'))
    if report.get('checkpoint_saved') is False:
        raise ValueError('Este informe se creó con ORYON_SFT_SKIP_SAVE=1 y no tiene checkpoint; repite el ajuste sin esa opción para comparar con TRL.')
    if not (OUT / 'final' / 'model.safetensors').is_file():
        raise FileNotFoundError('Falta final/model.safetensors: se necesita el checkpoint del ajuste para comparar con TRL.')
    row = json.loads((OUT / 'sft-trl-batch.json').read_text(encoding='utf-8'))
    if json_hash(row) != report['trl_batch_sha256']:
        raise ValueError('El lote no corresponde al informe SFT')
    packs_path = OUT / 'sft-training-packs.jsonl'
    if file_hash(packs_path) != report['training_packs_sha256']:
        raise ValueError('Los paquetes no corresponden al informe SFT')
    reference_steps = report['training']
    group_count = 0
    for group, expected in zip(groups_from_file(str(packs_path)), reference_steps, strict=True):
        count = sum(sum(x != -100 for x in p['labels'][1:]) for p in group['packs'])
        processed = sum(len(p['input_ids']) for p in group['packs'])
        if (count != expected['assistant_tokens'] or processed != expected['processed_tokens']
                or len(group['packs']) != expected['microbatches']):
            raise AssertionError('El presupuesto registrado no coincide con los paquetes')
        group_count += 1
    if group_count != len(reference_steps) or not group_count:
        raise ValueError('No hay actualizaciones registradas')
    torch.manual_seed(report['seed'])
    tok = AutoTokenizer.from_pretrained(MODEL, revision=REVISION, local_files_only=OFFLINE)
    tok.pad_token = tok.eos_token
    model = AutoModelForCausalLM.from_pretrained(MODEL, revision=REVISION,
                local_files_only=OFFLINE, dtype=torch.float32, attn_implementation='sdpa').to(DEVICE)
    model.config.use_cache = False
    dataset = IterableDataset.from_generator(groups_from_file, gen_kwargs={'filename': str(packs_path)})
    args = SFTConfig(output_dir=str(OUT / 'trl-check'), max_steps=group_count,
        per_device_train_batch_size=1, gradient_accumulation_steps=1,
        learning_rate=2e-5, weight_decay=.01, max_grad_norm=1., lr_scheduler_type='constant',
        packing=False, max_length=None, dataset_kwargs={'skip_prepare_dataset': True},
        remove_unused_columns=False, bf16=False, fp16=False, report_to=[],
        save_strategy='no', logging_steps=1, seed=report['seed'],
        gradient_checkpointing=DEVICE.type == 'cuda')
    optimizer = torch.optim.AdamW(model.parameters(), lr=2e-5, weight_decay=.01)
    trainer = ReplayTrainer(model=model, args=args, train_dataset=dataset,
                            processing_class=tok, data_collator=group_collator,
                            optimizers=(optimizer, None))
    if trainer.accelerator.num_processes != 1:
        raise ValueError('Este contraste está definido para un solo proceso')
    trainer.replayed = []
    batch = collate([row])
    for name in ('input_ids', 'labels'):
        if batch[name].tolist() != [row[name]]:
            raise AssertionError(f'TRL alteró {name}')
    expected_positions = sum((list(range(n)) for n in row['segment_lengths']), [])
    if row['position_ids'] != expected_positions:
        raise AssertionError('Las posiciones guardadas no coinciden con las longitudes')
    if batch['position_ids'].tolist() != [expected_positions]:
        raise AssertionError('TRL alteró las posiciones')
    inputs = {name: tensor.to(DEVICE) for name, tensor in batch.items()}
    model.eval()
    with torch.no_grad():
        logits = model(input_ids=inputs['input_ids'], attention_mask=inputs['attention_mask'],
                       position_ids=inputs['position_ids'], use_cache=False).logits
        targets = inputs['labels'][:, 1:]
        count = int((targets != -100).sum())
        if not count:
            raise ValueError('El lote no contiene objetivos supervisados')
        reference = F.cross_entropy(logits[:, :-1].float().reshape(-1, logits.shape[-1]),
                                     targets.reshape(-1), ignore_index=-100, reduction='sum') / count
        trl_loss = trainer.compute_loss(model, dict(inputs))
        if not torch.allclose(reference, trl_loss, rtol=1e-5, atol=1e-6):
            raise AssertionError('Las pérdidas manual y TRL no coinciden')
    before = float(reference.item()); observed = float(trl_loss.item())
    del logits, inputs, batch, reference, trl_loss
    gc.collect()
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    trainer.train()
    if trainer.state.global_step != group_count or len(trainer.replayed) != group_count:
        raise AssertionError('TRL no completó todas las actualizaciones')
    comparisons = []
    for expected, actual in zip(reference_steps, trainer.replayed, strict=True):
        comparisons.append({'step': expected['step'], 'manual_nats_per_token': expected['nats_per_token'],
                            'trl_nats_per_token': actual['nats_per_token'],
                            'absolute_difference': abs(expected['nats_per_token'] - actual['nats_per_token']),
                            'assistant_tokens': actual['assistant_tokens'], 'microbatches': actual['microbatches']})
    state = model.state_dict()
    max_error = 0.
    reference_path = OUT / 'final' / 'model.safetensors'
    with safe_open(str(reference_path), framework='pt', device='cpu') as checkpoint:
        keys = checkpoint.keys()
        for name in keys:
            if name not in state: raise ValueError(f'Parámetro no encontrado: {name}')
            error = (state[name].detach().float().cpu() - checkpoint.get_tensor(name).float()).abs()
            max_error = max(max_error, float(error.max().item()))
    result = {'trl_version': trl.__version__, 'model': MODEL, 'revision': REVISION,
              'batch_sha256': report['trl_batch_sha256'], 'assistant_tokens': count,
              'manual_nats_per_token': before, 'trl_nats_per_token': observed,
              'training_steps': trainer.state.global_step, 'step_comparisons': comparisons,
              'final_weight_max_abs_difference': max_error, 'compared_weight_tensors': len(keys),
              'scope': 'Recorrido completo de los paquetes registrados en un solo proceso; diferencias numéricas medidas, no se presupone igualdad bit a bit.',
              'note': 'Se usa la máscara explícita por bloques; no se presupone aislamiento del packing predeterminado de TRL. El conteo fiable se obtiene de labels, no de la suma de una máscara 4D.'}
    (OUT / 'trl-compare.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    print('NLL inicial manual / TRL:', result['manual_nats_per_token'], result['trl_nats_per_token'])
    print('Diferencias y recuentos por paso:', json.dumps(result['step_comparisons'], ensure_ascii=False))
    print('Máximo error en pesos:', result['final_weight_max_abs_difference'], 'tensores:', result['compared_weight_tensors'])
    del trainer, model
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    print('Contraste:', OUT / 'trl-compare.json')

if __name__ == '__main__':
    main()
