import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
import server


class Backend(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        original=server.DB
        self.addCleanup(setattr,server,'DB',original)
        server.DB=Path(tmp.name)/'test.sqlite3'
        self.client=TestClient(server.app)
        self.addCleanup(self.client.close)
        self.q='Where is W-104?' if server.SUPPORT else 'Explain drawdown'

    def ask(self,**extra):
        return self.client.post('/api/ask',json={'question':self.q,**extra})

    def test_history(self):
        self.assertEqual(self.ask().status_code,200)
        with TestClient(server.app) as client:
            self.assertEqual(client.get('/api/history').json()[0]['question'],self.q)
        self.client.post('/api/reset',json={}).raise_for_status()
        self.assertEqual(self.client.get('/api/history').json(),[])

    def test_tool_has_no_writes(self):
        r=self.client.post('/api/tools',json={'question':self.q}).json()
        self.assertEqual(r['tool'],'withdrawal' if server.SUPPORT else 'drawdown')
        self.assertEqual(self.client.get('/api/history').json(),[])

    def test_no_database_download(self):
        self.assertEqual(self.client.get('/workspace.sqlite3').status_code,404)

    def test_origin(self):
        res=self.client.post('/api/reset',json={},headers={'Origin':'https://example.org'})
        self.assertEqual(res.status_code,403)

    def test_bad_question(self):
        self.assertEqual(self.ask(question='').status_code,422)

    @patch('inference.select',side_effect=ValueError)
    def test_fallback(self,_):
        self.assertIn('fallback',self.ask(model=True).json()['mode'])

    @patch('inference.select',return_value='fees' if server.SUPPORT else 'profit_factor')
    def test_conflict(self,_):
        result=self.ask(model=True).json()
        if server.SUPPORT:
            self.assertTrue(result['handoff'])
        else:
            self.assertEqual(result['tool'],'drawdown')

    def test_domain(self):
        if server.SUPPORT:
            with patch('inference.select') as model:
                item=self.ask(question='suspicious login',model=True).json()
                model.assert_not_called()
            self.assertEqual(item['priority'],'Urgent')
            self.client.post('/api/review/'+str(item['id']),json={}).raise_for_status()
            self.assertTrue(self.client.get('/api/history').json()[0]['reviewed'])
        else:
            data='date,symbol,pnl\n2026-05-01,ABC,-2.31'
            self.assertEqual(self.ask(csv=data).json()['net'],-231)
            self.assertEqual(self.ask(csv='bad').status_code,422)
            self.assertEqual(self.client.get('/api/ledger').json()['csv'],data)
