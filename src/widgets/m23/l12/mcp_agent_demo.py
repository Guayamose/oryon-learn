"""Adaptación del arnés ReAct de l13 a herramientas descubiertas por MCP stdio."""
import asyncio
import json
from pathlib import Path
import sys

from jsonschema import Draft202012Validator
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'l13'))
from react_engine import PolicyResponse, run_agent


async def main():
    loop = asyncio.get_running_loop()
    params = StdioServerParameters(command=sys.executable,
        args=[str(Path(__file__).with_name('mcp_server.py'))])
    async with stdio_client(params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tools = {tool.name: tool for tool in (await session.list_tools()).tools}

            async def call_mcp(name, raw):
                try:
                    args = json.loads(raw)
                    errors = list(Draft202012Validator(tools[name].inputSchema).iter_errors(args))
                    if errors:
                        return 'validation_error: ' + errors[0].message
                    result = await session.call_tool(name, args)
                    if result.isError:
                        return 'tool_error: ' + str(result.content)
                    return json.dumps(result.structuredContent, ensure_ascii=False)
                except (TypeError, ValueError) as exc:
                    return 'validation_error: ' + str(exc)

            # El arnés es síncrono: se ejecuta en otro hilo y las llamadas
            # vuelven al bucle donde vive la sesión MCP.
            def adapter(name):
                def call(raw):
                    future = asyncio.run_coroutine_threadsafe(call_mcp(name, raw), loop)
                    return future.result(timeout=10)
                return call

            def count(messages):
                return sum(len(m['content']) for m in messages)

            def policy(messages, allowance):
                # Política determinista de prueba de integración, no modelo real.
                if len(messages) == 2:
                    text = json.dumps({'action': 'add', 'argument': json.dumps({'a': 2, 'b': 3})})
                else:
                    text = json.dumps({'final': '5'})
                return PolicyResponse(text, count(messages), len(text))

            result = await asyncio.to_thread(run_agent, 'Suma dos y tres.', policy,
                {name: adapter(name) for name in tools}, count,
                max_total_tokens=5000, max_context_tokens=3000, max_new_tokens=200)
            print('parada:', result['stop_reason'], 'respuesta:', result['answer'])
            print('observación:', result['events'][0]['observation'])
            assert result['answer'] == '5'
            assert json.loads(result['events'][0]['observation']) == {'result': 5}


if __name__ == '__main__':
    asyncio.run(main())
