"""Embedding deterministico exclusivo da homologacao local; nao chama provedores."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path != '/v1/embeddings':
            self.send_error(404)
            return
        dados = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        entradas = dados.get('input', [])
        if isinstance(entradas, str):
            entradas = [entradas]
        dimensao = 3072 if dados.get('model') == 'text-embedding-3-large' else 1536
        corpo = json.dumps({'data': [{'index': i, 'embedding': [1.0] + [0.0] * (dimensao - 1)} for i, _ in enumerate(entradas)]}).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(corpo)

    def log_message(self, *_args):
        pass


if __name__ == '__main__':
    ThreadingHTTPServer(('0.0.0.0', 18089), Handler).serve_forever()
