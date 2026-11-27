"""Servidor de dos herramientas sin efectos externos; transporte stdio."""
from mcp.server.fastmcp import FastMCP

server = FastMCP('oryon-demo')


@server.tool()
def add(a: int, b: int) -> int:
    """Suma dos enteros."""
    return a + b


@server.tool()
def word_count(text: str) -> int:
    """Cuenta palabras separadas por espacios."""
    return len(text.split())


if __name__ == '__main__':
    server.run(transport='stdio')
