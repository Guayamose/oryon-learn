"""Difusión de l07 con embedding de texto congelado en la condición FiLM."""
import torch
from torch import nn
from diffusion_model import DiffusionPolicy, time_embedding


class TextDiffusionPolicy(DiffusionPolicy):
    def __init__(self, text_dim=384, width=64):
        super().__init__(state_dim=2, action_dim=2, width=width)
        self.cond = nn.Sequential(nn.Linear(64 + 2 + self.time_dim + text_dim, width * 2),
                                  nn.SiLU(), nn.Linear(width * 2, width * 2))

    def forward(self, noisy, timestep, image, state, text):
        if noisy.shape[1] % 2:
            raise ValueError('El horizonte debe ser par')
        cond = self.cond(torch.cat((self.vision(image), state, time_embedding(timestep, self.time_dim), text), dim=-1))
        x = self.input(noisy.transpose(1, 2)); skip = self.down_block(x, cond)
        x = self.middle(self.down(skip), cond); x = self.up(x) + skip
        return self.output(self.up_block(x, cond)).transpose(1, 2)


@torch.no_grad()
def text_embeddings(texts, model_id, revision=None):
    """Media enmascarada de MiniLM, normalizada en L2; se calcula una vez."""
    from transformers import AutoTokenizer, AutoModel
    tokenizer = AutoTokenizer.from_pretrained(model_id, revision=revision)
    model = AutoModel.from_pretrained(model_id, revision=revision).eval()
    batch = tokenizer(texts, padding=True, truncation=True, return_tensors='pt')
    hidden = model(**batch).last_hidden_state
    mask = batch['attention_mask'].unsqueeze(-1)
    pooled = (hidden * mask).sum(dim=1) / mask.sum(dim=1).clamp(min=1)
    return torch.nn.functional.normalize(pooled, dim=-1).cpu()
