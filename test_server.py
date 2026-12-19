import io
import unittest
from unittest.mock import patch
from server import classify


class TestRouter(unittest.TestCase):
    def test_valid(self):
        with patch('server.urlopen', return_value=io.BytesIO(b'{"response":"{\\"tool\\":\\"fees\\"}"}')):
            self.assertEqual(classify('cost', ['fees']), 'fees')

    def test_unknown_route(self):
        with patch('server.urlopen', return_value=io.BytesIO(b'{"response":"{\\"tool\\":\\"other\\"}"}')):
            with self.assertRaises(ValueError):
                classify('cost', ['fees'])

    def test_reject_input(self):
        for q, choices in [('', ['fees']), ('q', []), ('q', ['not a name'])]:
            with self.assertRaises(ValueError):
                classify(q, choices)
