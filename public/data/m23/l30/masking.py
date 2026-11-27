"""Máscara por prefijos de plantilla, con verificación estricta de IDs."""


def build_loss_mask(messages, tokenizer):
    def render(part, generation):
        ids = tokenizer.apply_chat_template(part, tokenize=True,
                                             add_generation_prompt=generation)
        if hasattr(ids, 'keys'):
            ids = ids['input_ids']
        return list(ids)
    full = render(messages, False)
    mask = [0] * len(full)
    for i, message in enumerate(messages):
        if message['role'] != 'assistant':
            continue
        prefix = render(messages[:i], True)
        end = render(messages[:i + 1], False)
        if not (len(prefix) < len(end) <= len(full) and
                end[:len(prefix)] == prefix and full[:len(end)] == end):
            raise ValueError('template is not prefix-stable for assistant turn')
        for j in range(len(prefix), len(end)):
            mask[j] = 1
    return full, mask
