from transformers import AutoTokenizer
model='Qwen/Qwen2.5-0.5B-Instruct'
revision='7ae557604adf67be50417f59c2c2f167def9a775'
tokenizer=AutoTokenizer.from_pretrained(model,revision=revision,local_files_only=True)
tools=[{'type':'function','function':{'name':'add','description':'Add two integers',
  'parameters':{'type':'object','properties':{'a':{'type':'integer'},'b':{'type':'integer'}},
                'required':['a','b']}}}]
messages=[{'role':'user','content':'Add 2 and 3'},
 {'role':'assistant','content':'','tool_calls':[{'type':'function','function':{'name':'add','arguments':{'a':2,'b':3}}}]},
 {'role':'tool','content':'5'}]
text=tokenizer.apply_chat_template(messages,tools=tools,tokenize=False,add_generation_prompt=True)
print(text)
for token in ('<|im_start|>','<|im_end|>','<tool_call>','</tool_call>','<tool_response>','</tool_response>'):
    ids=tokenizer.encode(token,add_special_tokens=False)
    print(repr(token),ids)
