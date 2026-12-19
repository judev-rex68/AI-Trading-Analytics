"""Constrained local tool selection. Model output never becomes executable code."""
import os
import atexit
import threading
from pathlib import Path

LOCK = threading.Lock()
_model = None


def select(question, names):
    global _model
    from llama_cpp import Llama, LlamaGrammar
    with LOCK:
        if _model is None:
            _model = Llama(model_path=str(Path(os.environ['MODEL_PATH']).expanduser()),
                           n_ctx=1024, n_threads=3, verbose=False, seed=42)
            atexit.register(_model.close)
        definitions = {
            'withdrawal':'outgoing payout or cash out',
            'deposit':'incoming credit or money added by card',
            'verification':'identity checks and proof of address',
            'access':'sign-in credentials and account recovery',
            'fees':'trading costs and invoices',
            'security':'fraud alerts',
            'other':'unrelated',
            'drawdown':'peak to trough decrease',
            'daily_limit':'risk threshold violations',
            'profit_factor':'gross profit divided by gross loss',
            'summary':'overall P&L and win percentage',
            'unusual_days':'anomalous results',
            'symbol_breakdown':'profit by market or ticker',
            'consistency':'largest day share of net gains'
        }
        examples = ''.join('<|im_start|>user\n'+definitions[name]+'<|im_end|>\n'
                           '<|im_start|>assistant\n'+name+'<|im_end|>\n' for name in names)
        prompt = ('<|im_start|>system\nClassify each message with a single label from: '
                  + ', '.join(names) + '.<|im_end|>\n'+examples+
                  '<|im_start|>user\n'+question+'<|im_end|>\n<|im_start|>assistant\n')
        grammar = LlamaGrammar.from_string('root ::= ' + ' | '.join(
            '"' + name + '"' for name in names), verbose=False)
        result = _model(prompt, grammar=grammar, max_tokens=12, temperature=0)
        name = result['choices'][0]['text'].strip()
        if name not in names:
            raise ValueError('Invalid tool name')
        return name
