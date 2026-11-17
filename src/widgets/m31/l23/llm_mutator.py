"""Proponer expresiones acotadas con un modelo local; nunca ejecutar Python generado."""
import argparse
import json
import multiprocessing as mp
import time
from mini_funsearch import make_instances, parse_expression, excess, evolve


def evaluate_candidate(source, queue):
    try:
        tree = parse_expression(source)
        train = make_instances(23, 12, 30, .1, .7)
        queue.put({'tree': tree, 'train': excess(tree, train)})
    except (ValueError, SyntaxError, RecursionError) as error:
        queue.put({'error': str(error)})


def limited_evaluation(source, seconds=5):
    queue = mp.Queue()
    process = mp.Process(target=evaluate_candidate, args=(source, queue))
    process.start()
    process.join(seconds)
    if process.is_alive():
        process.terminate()
        process.join()
        queue.close()
        return {'error': 'Tiempo de evaluación agotado'}
    result = queue.get(timeout=1) if process.exitcode == 0 else {'error': 'Proceso fallido'}
    queue.close()
    return result


def main():
    import torch
    import transformers
    from transformers import AutoModelForCausalLM, AutoTokenizer
    parser = argparse.ArgumentParser()
    parser.add_argument('--device', choices=['cpu', 'cuda'], default='cpu')
    parser.add_argument('--model', default='Qwen/Qwen2.5-0.5B-Instruct')
    parser.add_argument('--revision', default='7ae557604adf67be50417f59c2c2f167def9a775')
    parser.add_argument('--out', default='llm_results.json')
    parser.add_argument('--offline', action='store_true', help='Usar solo archivos de modelo ya descargados')
    args = parser.parse_args()
    if args.device == 'cuda' and not torch.cuda.is_available(): raise RuntimeError('CUDA no disponible')
    torch.set_num_threads(2)
    torch.manual_seed(23)
    tokenizer = AutoTokenizer.from_pretrained(args.model, revision=args.revision, local_files_only=args.offline)
    model = AutoModelForCausalLM.from_pretrained(args.model, revision=args.revision, local_files_only=args.offline).to(args.device).eval()
    messages = [{'role':'system','content':'Return ONLY one arithmetic expression using r, x, +, -, *, parentheses and small numbers. No explanation.'},
                {'role':'user','content':'For online bin packing, r is remaining bin capacity and x is incoming item size. Higher score chooses a bin. Propose a useful priority expression.'}]
    prompt = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
    inputs = tokenizer(prompt, return_tensors='pt').to(args.device)
    proposals = []
    for i in range(4):
        torch.manual_seed(23+i)
        started = time.perf_counter()
        with torch.no_grad():
            output = model.generate(**inputs, max_new_tokens=24, do_sample=True, temperature=.8,
                                    pad_token_id=tokenizer.eos_token_id)
        candidate = tokenizer.decode(output[0, inputs['input_ids'].shape[1]:], skip_special_tokens=True).strip()
        result = limited_evaluation(candidate)
        proposals.append({'text':candidate, 'evaluation':result, 'seconds':round(time.perf_counter()-started,2)})
        print(json.dumps(proposals[-1], ensure_ascii=False), flush=True)
    train = make_instances(23, 12, 30, .1, .7)
    hold = make_instances(24, 12, 30, .2, .8)
    valid = [p for p in proposals if 'tree' in p['evaluation']]
    # La selección solo consulta entrenamiento; reserva se abre una vez.
    selected = min(valid, key=lambda p:p['evaluation']['train']) if valid else None
    gp, calls = evolve(train, seed=23, islands=1, population=2, generations=1)
    def restore(x):
        return tuple(restore(y) for y in x) if isinstance(x, list) else x
    comparison = {'gp_calls':calls, 'gp_train':excess(gp,train), 'gp_holdout':excess(gp,hold),
                  'llm_proposals':len(proposals), 'llm_valid':len(valid),
                  'llm_train':selected['evaluation']['train'] if selected else None,
                  'llm_holdout':excess(restore(selected['evaluation']['tree']),hold) if selected else None}
    output = {'model':args.model, 'revision':args.revision,
              'torch':torch.__version__, 'transformers':transformers.__version__,
              'device':args.device, 'prompt':messages, 'seeds':[23,24,25,26],
              'proposals':proposals,'comparison':comparison}
    with open(args.out,'w',encoding='utf8') as f: json.dump(output,f,ensure_ascii=False,indent=2)
    print(json.dumps(comparison, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    mp.freeze_support()
    main()
