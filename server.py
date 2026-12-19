"""Optional local routing service. Run with Python 3.10+."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
HOST = '127.0.0.1:8765'
FILES = {'/': 'text/html', '/index.html': 'text/html', '/style.css': 'text/css',
         '/router.js': 'text/javascript', '/engine.js': 'text/javascript',
         '/app.js': 'text/javascript', '/sample.csv': 'text/csv'}


def classify(question, choices):
    if not isinstance(question, str) or not 1 <= len(question) <= 500:
        raise ValueError
    if not isinstance(choices, list) or not 1 <= len(choices) <= 12:
        raise ValueError
    if not all(isinstance(c, str) and c.isidentifier() and len(c) < 40 for c in choices):
        raise ValueError
    payload = dict(model='qwen2.5:3b', stream=False, format='json',
                   options={'temperature': 0, 'num_predict': 64},
                   prompt='Select the closest topic. Return JSON {"tool":"name"} only. '
                          'Allowed names: ' + ', '.join(choices) + '\nQuestion: ' + question)
    request = Request('http://127.0.0.1:11434/api/generate', json.dumps(payload).encode(),
                      {'Content-Type': 'application/json'})
    with urlopen(request, timeout=27) as response:
        tool = json.loads(json.load(response)['response'])['tool']
    if tool not in choices:
        raise ValueError
    return tool


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, content, mime='application/json'):
        self.send_response(status)
        self.send_header('Content-Type', mime + '; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        if self.headers.get('Host') != HOST or self.path not in FILES:
            return self.send_error(404)
        file = ROOT / (self.path[1:] or 'index.html')
        if not file.is_file():
            return self.send_error(404)
        self.reply(200, file.read_bytes(), FILES[self.path])

    def do_POST(self):
        if (self.headers.get('Host') != HOST or self.path != '/route'
                or self.headers.get('Origin') != 'http://' + HOST
                or self.headers.get_content_type() != 'application/json'):
            return self.send_error(403)
        try:
            size = int(self.headers.get('Content-Length', 0))
            if not 0 < size <= 4096:
                return self.send_error(413)
            body = json.loads(self.rfile.read(size))
            tool = classify(body['question'], body['choices'])
        except (ValueError, TypeError, KeyError, OSError, IndexError):
            return self.reply(503, b'{"error":"routing unavailable"}')
        self.reply(200, json.dumps(dict(tool=tool)).encode())


if __name__ == '__main__':
    print('Open http://' + HOST)
    ThreadingHTTPServer(('127.0.0.1', 8765), Handler).serve_forever()
