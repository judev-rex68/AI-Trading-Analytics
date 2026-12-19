"""Run labelled questions through the same ASGI endpoints used by the UI."""
import csv
import json
import os
import statistics
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient
import server


def evaluate():
    rows = []
    with tempfile.TemporaryDirectory() as folder, TestClient(server.app) as client:
        server.DB = Path(folder)/'evaluation.db'
        with open('eval.csv', encoding='utf8') as f:
            for case in csv.DictReader(f):
                q = {'question':case['question']}
                base = client.post('/api/tools', json=q).raise_for_status().json()
                out = client.post('/api/ask', json=q | {'model':True}).raise_for_status().json()
                if out['mode'] != 'Local LLM':
                    raise RuntimeError('Expected a real model call. Got ' + out['mode'])
                rows.append(case | {'baseline':base['tool'], 'model':out['suggested'], 'executed':'review' if out.get('handoff') else out['tool'],
                                    'ms':out['ms'], 'handoff':out.get('handoff')})
    report = {'model':'Qwen2.5-0.5B-Instruct Q4_K_M', 'questions':len(rows),
              'rules_correct':sum(r['baseline']==r['expected'] for r in rows),
              'validation_first_15':sum(r['model']==r['expected'] for r in rows[:15]),'extra_last_8':sum(r['model']==r['expected'] for r in rows[15:]),'llm_correct':sum(r['model']==r['expected'] for r in rows),
              'median_ms':statistics.median(r['ms'] for r in rows), 'cases':rows}
    print({k:v for k,v in report.items() if k!='cases'})
    print([(r['expected'],r['model']) for r in rows if r['expected']!=r['model']])
    Path('results.json').write_text(json.dumps(report,indent=2)+'\n')


if __name__=='__main__':
    if not os.getenv('MODEL_PATH'):
        raise SystemExit('Set MODEL_PATH to the documented model file.')
    evaluate()
