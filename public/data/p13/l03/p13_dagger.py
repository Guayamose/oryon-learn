"""Agregación DAgger y BC con igual número de etiquetas; usa módulos de p13-l02."""
import json
import time
from pathlib import Path
import numpy as np
import torch
from p13_pusht import TareaEmpujeT, ExpertoEmpujeT, leer_lerobot
from p13_bc import Politica, matriz, normalizador, evaluar


def intervenciones(env, policy, operador, max_steps=300):
    """Operador devuelve (tiene_control, acción); mide consultas, no inventa anotadores."""
    if max_steps <= 0:
        raise ValueError('max_steps debe ser positivo')
    rows, intervention_time, count, steps, success = [], 0., 0, 0, False
    wall_start = time.perf_counter()
    for t in range(max_steps):
        obs = env.observar(False)
        start = time.perf_counter()
        control, action = operador(obs, t)
        duration = time.perf_counter() - start
        if getattr(operador, 'cancelado', False):
            break
        if control:
            action = np.asarray(action, dtype='float32')
            count += 1
            intervention_time += duration
        else:
            action = policy(obs)
        applied, _, success, done = env.actuar(action)
        steps += 1
        if control:
            rows.append((obs, np.asarray(applied).copy()))
        if done:
            break
    return {'labels': rows, 'intervention_steps': count, 'supervision_seconds': time.perf_counter()-wall_start,
            'intervention_seconds': intervention_time,
            'steps': steps, 'success': bool(success)}


class OperadorPygame:
    """Espacio cede control al ratón; Esc cancela. Mismo marco y frecuencia que p13-l01."""
    def __init__(self, tarea, escala=5):
        import pygame
        self.pg = pygame
        pygame.init()
        self.tarea, self.escala = tarea, escala
        self.screen = pygame.display.set_mode((96*escala, 96*escala))
        self.clock = pygame.time.Clock()
        self.font = pygame.font.Font(None, 26)
        self.control, self.cancelado = False, False
        self.pos = (48*escala, 48*escala)

    def __call__(self, obs, t):
        pg = self.pg
        for event in pg.event.get():
            if event.type == pg.QUIT or (event.type == pg.KEYDOWN and event.key == pg.K_ESCAPE):
                self.cancelado = True
            elif event.type == pg.KEYDOWN and event.key == pg.K_SPACE:
                self.control = True
            elif event.type == pg.KEYUP and event.key == pg.K_SPACE:
                self.control = False
            elif event.type == pg.MOUSEMOTION:
                self.pos = event.pos
        frame = self.tarea.env.imagen()
        surface = pg.surfarray.make_surface(np.transpose(frame, (1, 0, 2)))
        self.screen.blit(pg.transform.scale(surface, self.screen.get_size()), (0, 0))
        title = 'HUMANO: mantener espacio' if self.control else 'POLITICA: espacio para intervenir'
        self.screen.blit(self.font.render(title, True, (0, 0, 0), (255, 255, 255)), (5, 5))
        pg.display.flip()
        self.clock.tick(self.tarea.hz)
        action = np.asarray(self.pos, dtype=float) / self.escala / 96 * 512
        return self.control, action

    def cerrar(self):
        if self.tarea.env.renderer is not None:
            self.tarea.env.renderer.close()
            self.tarea.env.renderer = None
        self.pg.display.quit()


def entrenar(x, y, stats, seed, device, epochs=60):
    xm, xs, am, ast = stats
    torch.manual_seed(seed)
    gen = torch.Generator(device='cpu').manual_seed(seed)
    net = Politica().to(device)
    opt = torch.optim.Adam(net.parameters(), lr=3e-4)
    tx = torch.as_tensor((x-xm)/xs, dtype=torch.float32, device=device)
    ty = torch.as_tensor((y-am)/ast, dtype=torch.float32, device=device)
    for _ in range(epochs):
        for idx in torch.randperm(len(tx), generator=gen).split(512):
            idx = idx.to(device)
            loss = (net(tx[idx])-ty[idx]).square().mean()
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
    return net


def recoger(net, stats, label_budget, beta, initial_seed, device):
    """Consulta al experto en cada estado; mezcla la acción por paso y conserva todas las etiquetas."""
    if not 0 <= beta <= 1 or label_budget <= 0:
        raise ValueError('beta o presupuesto inválido')
    xm, xs, am, ast = stats
    rng = np.random.default_rng(initial_seed)
    xs_new, ys_new = [], []
    env = TareaEmpujeT()
    elapsed_expert = 0.
    episode = 0
    while len(xs_new) < label_budget:
        seed = initial_seed + episode
        env.reiniciar(seed)
        expert = ExpertoEmpujeT(env.env, semilla=seed)
        for _ in range(300):
            o = env.observar(False)
            x = np.r_[o['observation.state'], o['observation.environment_state']].astype('float32')
            start = time.perf_counter()
            expert.plan = []
            a_star = np.clip(expert() * 1000, 0, 512).astype('float32')
            elapsed_expert += time.perf_counter() - start
            with torch.no_grad():
                a = net(torch.as_tensor(((x-xm)/xs)[None], device=device)).cpu().numpy()[0] * ast + am
            xs_new.append(x)
            ys_new.append(a_star)
            _, _, _, done = env.actuar(a_star if rng.random() < beta else a)
            if done or len(xs_new) == label_budget:
                break
        episode += 1
    return np.stack(xs_new), np.stack(ys_new), {'episodes': episode, 'oracle_seconds': elapsed_expert}


def comparar(root, output, train_seed=0, budgets=(200, 200, 200), betas=(0.6, 0.3, 0.0), epochs=60,
             eval_seeds=None, device=None):
    if len(budgets) != len(betas):
        raise ValueError('Se necesita un beta por iteración')
    info, _, episodes, _ = leer_lerobot(root)
    a, b = map(int, info['splits']['train'].split(':'))
    initial, extra = episodes[a:a+10], episodes[a+10:b]
    x0 = np.concatenate([matriz(e) for e in initial])
    y0 = np.concatenate([e['action'] for e in initial]).astype('float32')
    pool_x = np.concatenate([matriz(e) for e in extra])
    pool_y = np.concatenate([e['action'] for e in extra]).astype('float32')
    xm, xs = normalizador(x0)
    am, ast = normalizador(y0)
    stats = tuple(np.asarray(v, dtype='float32') for v in (xm, xs, am, ast))
    rng = np.random.default_rng(train_seed)
    pool = rng.permutation(len(pool_x))
    if sum(budgets) > len(pool):
        raise ValueError('No hay suficientes etiquetas adicionales de demostración')
    device = torch.device(device or ('cuda' if torch.cuda.is_available() else 'cpu'))
    test_seeds = list(range(20000, 20100)) if eval_seeds is None else list(eval_seeds)
    if not test_seeds:
        raise ValueError('Se necesitan semillas de evaluación')
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    dagger_x, dagger_y = x0.copy(), y0.copy()
    dagger_net = entrenar(dagger_x, dagger_y, stats, train_seed, device, epochs)
    history, used = [], 0
    for iteration, (budget, beta) in enumerate(zip(budgets, betas)):
        new_x, new_y, timing = recoger(dagger_net, stats, budget, beta, 40000 + iteration * 1000 + train_seed * 100, device)
        np.savez_compressed(output / f'estados-{iteration+1}.npz', observations=new_x, expert_actions=new_y)
        dagger_x, dagger_y = np.concatenate([dagger_x, new_x]), np.concatenate([dagger_y, new_y])
        used += budget
        bc_x, bc_y = np.concatenate([x0, pool_x[pool[:used]]]), np.concatenate([y0, pool_y[pool[:used]]])
        dagger_net = entrenar(dagger_x, dagger_y, stats, train_seed, device, epochs)
        bc_net = entrenar(bc_x, bc_y, stats, train_seed, device, epochs)
        d = evaluar(dagger_net, stats, test_seeds, x0, device)
        b = evaluar(bc_net, stats, test_seeds, x0, device)
        result = {'iteration': iteration + 1, 'beta': beta, 'additional_labels': used,
                  'initial_labels': len(x0), 'timing': timing, 'dagger': d, 'bc': b}
        history.append(result)
        torch.save({'state_dict': dagger_net.state_dict(), 'stats': stats}, output / f'dagger-{iteration+1}.pt')
        print('iteración', iteration+1, 'etiquetas añadidas', used, 'dagger', d['successes'], '/', len(test_seeds), 'BC', b['successes'], '/', len(test_seeds), flush=True)
        (output / 'results.json').write_text(json.dumps(history, ensure_ascii=False, indent=2), encoding='utf-8')
    return history
