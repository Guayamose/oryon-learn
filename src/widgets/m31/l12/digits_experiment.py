"""Comparación fija de dos MLP en digits; diez semillas, un test común."""
import json
import numpy as np
import torch
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split

def run():
    torch.set_num_threads(1)
    if not torch.cuda.is_available():
        raise RuntimeError('La ejecución documentada requiere CUDA')
    device = torch.device('cuda')
    digits = load_digits()
    x = digits.data.astype(np.float32) / 16
    y = digits.target.astype(np.int64)
    train, test = train_test_split(np.arange(len(y)), test_size=.2, stratify=y, random_state=43)
    X = torch.tensor(x, device=device); Y = torch.tensor(y, device=device)
    predictions = []
    for seed in range(10):
        row = []
        # Generador de lotes común y separado de la inicialización de cada arquitectura.
        order_rng = np.random.default_rng(seed+1000)
        orders = [order_rng.permutation(train) for _ in range(20)]
        for width in (64,128):
            torch.manual_seed(seed)
            net=torch.nn.Sequential(torch.nn.Linear(64,width),torch.nn.ReLU(),torch.nn.Linear(width,10)).to(device)
            opt=torch.optim.Adam(net.parameters(),lr=.001)
            for order in orders:
                for start in range(0,len(order),128):
                    batch=order[start:start+128]
                    opt.zero_grad(set_to_none=True)
                    loss=torch.nn.functional.cross_entropy(net(X[batch]),Y[batch])
                    loss.backward(); opt.step()
            net.eval()
            with torch.no_grad(): pred=net(X[test]).argmax(1).cpu().numpy()
            row.append(pred)
        predictions.append(row)
        print('seed',seed,'acc',*(float(np.mean(v==y[test])) for v in row),flush=True)
    predictions=np.asarray(predictions)
    scores=(predictions==y[test][None,None,:]).astype(np.int8)
    np.savez_compressed('digits_comparacion.npz',predictions=predictions,truth=y[test],test_indices=test,scores=scores)
    result={'device':torch.cuda.get_device_name(), 'n_train':len(train), 'n_test':len(test), 'seeds':10, 'epochs':20,
            'accuracy_by_seed':scores.mean(axis=2).tolist(), 'difference_mean':float((scores[:,1,:]-scores[:,0,:]).mean())}
    print(json.dumps(result,ensure_ascii=False))

if __name__ == '__main__': run()
