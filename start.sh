#!/bin/bash
set -eu
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Install Node.js LTS from https://nodejs.org first."; exit 1; }
python3 -c 'import sys; assert sys.version_info >= (3,10), "Python 3.10+ required"'
[ -x .venv/bin/python ] || python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
if [ "${1:-}" != "rules" ]; then
  python -m pip install --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cpu llama-cpp-python==0.3.38
  export MODEL_PATH="$HOME/.cache/portfolio-models/qwen2.5-0.5b-instruct-q4_k_m.gguf"
  mkdir -p "$(dirname "$MODEL_PATH")"
  if [ ! -f "$MODEL_PATH" ]; then
    curl --fail --location --retry 2 "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf" -o "$MODEL_PATH.part"
    mv "$MODEL_PATH.part" "$MODEL_PATH"
  fi
  echo "74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db  $MODEL_PATH" | shasum -a 256 -c -
else
  unset MODEL_PATH
fi
if [ "${1:-}" = "evaluate" ]; then
  python evaluate.py
else
  python server.py
fi
