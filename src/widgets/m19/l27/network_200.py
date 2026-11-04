model200=train(200,2712)
print(f'Red 200 datos: MSE train={denoise_test(model200,train_pool[:200],2720):.6f}, test={denoise_test(model200,test_data,2721):.6f}.')
