"""Single-user localhost service. Start with python3 server.py."""
import json
import os
import sqlite3
import subprocess
from contextlib import closing, contextmanager
from pathlib import Path
from time import perf_counter

import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

import inference

ROOT = Path(__file__).resolve().parent
DB = Path(os.getenv('APP_DB', ROOT / 'workspace.sqlite3'))
SUPPORT = not (ROOT / 'sample.csv').exists()
PORT = 8765
app = FastAPI(title='Relay' if SUPPORT else 'Ledger')
app.add_middleware(TrustedHostMiddleware, allowed_hosts=['127.0.0.1', 'testserver'])


@contextmanager
def connection():
    with closing(sqlite3.connect(DB, timeout=5)) as db:
        db.row_factory = sqlite3.Row
        with db:
            db.execute('''CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY AUTOINCREMENT, question TEXT, result TEXT,
                reviewed INTEGER DEFAULT 0, created TEXT DEFAULT CURRENT_TIMESTAMP)''')
            db.execute('CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY, csv TEXT)')
            yield db


@app.middleware('http')
async def local_only(request: Request, call_next):
    if request.method != 'GET':
        origin = request.headers.get('origin')
        if origin and origin != f'http://127.0.0.1:{PORT}':
            return JSONResponse({'error':'Local clients only'}, status_code=403)
        if request.headers.get('content-type','').split(';')[0] != 'application/json':
            return JSONResponse({'error':'JSON required'}, status_code=415)
        if int(request.headers.get('content-length', '0')) > 2100000:
            return JSONResponse({'error':'Too large'}, status_code=413)
    response = await call_next(request)
    response.headers['Cache-Control'] = 'no-store'
    return response


class Query(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    previous: str = Field(default='', max_length=32)
    symbol: str = Field(default='', max_length=16)
    limit: int = Field(default=200, ge=1, le=10000000)
    model: bool = False
    csv: str | None = Field(default=None, max_length=1000000)


def engine(payload):
    # Fixed program, JSON on stdin, no shell or generated source.
    try:
        proc = subprocess.run(['node', str(ROOT/'tools.js')], input=json.dumps(payload),
                              capture_output=True, text=True, timeout=8, check=True)
        data = json.loads(proc.stdout)
    except (OSError, subprocess.SubprocessError, ValueError) as exc:
        raise HTTPException(503, 'Analysis engine unavailable. Check Node.js.') from exc
    if 'error' in data:
        raise HTTPException(422, data['error'])
    return data


@app.get('/api/status')
def status():
    return {'app':app.title, 'model_configured':bool(os.getenv('MODEL_PATH'))}


@app.get('/api/history')
def history():
    with connection() as db:
        rows = db.execute('SELECT * FROM history ORDER BY id DESC LIMIT 100').fetchall()
        return [dict(row) | {'result':json.loads(row['result'])} for row in rows]


@app.post('/api/reset')
def reset():
    with connection() as db:
        db.execute('DELETE FROM history')
        db.execute('DELETE FROM ledger')
    return {'cleared':True}


if SUPPORT:
    @app.post('/api/review/{case_id}')
    def review(case_id:int):
        with connection() as db:
            row = db.execute('SELECT result FROM history WHERE id=?',(case_id,)).fetchone()
            if not row or not json.loads(row['result'])['handoff']:
                raise HTTPException(404,'Review case not found')
            db.execute('UPDATE history SET reviewed=1 WHERE id=?',(case_id,))
        return {'reviewed':True}
else:
    @app.get('/api/ledger')
    def ledger():
        with connection() as db:
            row = db.execute('SELECT csv FROM ledger WHERE id=1').fetchone()
            return {'csv':row[0] if row else None}


@app.post('/api/tools')
def tools(q: Query):
    """Read-only tool execution. No history changes or inference."""
    return engine(q.model_dump())


@app.post('/api/ask')
def ask(q: Query):
    started = perf_counter()
    payload = q.model_dump()
    if not SUPPORT and q.csv is None:
        payload['csv'] = ledger()['csv']
    data = engine(payload)
    mode = 'API rules'
    suggested = None
    if data['blocked']:
        mode = 'Safety rule'
    elif q.model:
        try:
            selected = inference.select(q.question, data['choices'])
        except Exception:
            mode = 'Model unavailable · API fallback'
        else:
            suggested = selected
            data = engine(payload | {'selected':selected})
            mode = 'Local LLM'
    result = data['result'] | {'suggested':suggested, 'mode':mode, 'tool':data['tool'],
                               'ms':round((perf_counter()-started)*1000,1)}
    with connection() as db:
        if not SUPPORT and q.csv is not None:
            db.execute('INSERT OR REPLACE INTO ledger VALUES(1,?)',(q.csv,))
        cursor = db.execute('INSERT INTO history(question,result) VALUES(?,?)',
                            (q.question,json.dumps(result)))
        return result | {'id':cursor.lastrowid}


@app.get('/')
def home():
    return FileResponse(ROOT/'index.html')


@app.get('/{name}')
def asset(name:str):
    if name not in ('style.css','engine.js','app.js','router.js','index.html','sample.csv','results.json') or not (ROOT/name).is_file():
        raise HTTPException(404)
    return FileResponse(ROOT/name)


if __name__=='__main__':
    uvicorn.run(app,host='127.0.0.1',port=PORT)
