model2000=train(2000,2713)
print(f'Red 2000 datos: MSE train={denoise_test(model2000,train_pool[:512],2720):.6f}, test={denoise_test(model2000,test_data,2721):.6f}.')
