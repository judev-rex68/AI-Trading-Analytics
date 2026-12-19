# Ledger · Trading analytics

A browser-based journal for reviewing closed trades. It answers a practical question. Did the account cross its daily loss limit even if the day ended above that limit?

**Two modes** · [Browser demo](https://judev-rex68.github.io/AI-Trading-Analytics/) uses offline rules. [Local mode](#run-the-backend) adds FastAPI, SQLite and constrained model inference. The screenshot shows local mode.

**Open `index.html` in a browser.** The built-in dataset contains 72 fictional trades across 24 days. No sign-in, build step or API key is required.

![Ledger dashboard showing the sample profit curve and two daily limit breaches](preview.png)

## Reproduce a result

1. Select **Load sample** and set the loss limit to 200.
2. Verify **$920.00** net P&L, **44.4%** win rate, **$700.00** maximum drawdown and **1.28** profit factor.
3. Choose **Show limit breaches**. On May 14 and May 28, the first two closes total −$235. The last close adds $65, so the day ends at −$170. Checking only the closing value would miss both breaches.
4. Change the limit to 250 and compare the flagged dates. Use **Filter view** to isolate XAUUSD. The entire dashboard and text export now refer to those 24 trades only.
5. Choose **Find unusual days** to rank daily results. Download the report for the current view.

## Data contract

Use [sample.csv](sample.csv) as a template. The built-in copy in `app.js` allows the demo to open directly from disk.

```csv
date,symbol,pnl
2026-05-14,XAUUSD,-110
2026-05-14,EURUSD,-125
2026-05-14,NAS100,65
```

Use ISO dates in one consistent trading time zone. Supply net realised USD amounts after costs. Keep the closing order within each date. The parser sorts dates stably. The deliberately narrow import format accepts unquoted rows, up to two decimal places, 5,000 trades and 1 MB. Invalid imports leave the prior view intact.

## How the numbers work

| Metric | Definition |
| --- | --- |
| Net P&L | Sum of integer cents, converted to USD for display |
| Win rate | Positive closes divided by all closes, including flat trades |
| Maximum drawdown | Largest decline from a running peak, starting at zero |
| Profit factor | Gross gains divided by absolute gross losses. Undefined without losses |
| Daily breach | Any cumulative daily result at or below the negative limit |
| Concentration | Best day's net divided by positive total net. Can exceed 100% |
| Unusual days | Rank by distance to the third closest other daily P&L in dollars |

The anomaly ranking uses one-dimensional k-nearest neighbours. After sorting, only three elements to either side can matter, giving O(n log n) time for n days. It requires seven days and reports up to three positive distances. A large gap can indicate a large win or loss. It does not predict the next trade.

## Design boundaries

`engine.js` handles parsing, calculations and questions. `app.js` handles file import, filtering, SVG rendering and export. The question router selects a prewritten analysis tool. Unknown offline questions return the overall summary. The model cannot calculate or edit the ledger. The export is a snapshot of the filtered view.

No broker connection, live positions, trading instructions or firm-specific payout rules. Intratrade drawdown cannot be reconstructed from closed trades alone. In browser mode refreshing discards imported records.

## Checks

18 JavaScript tests cover the sample totals, stable sorting, daily resets, threshold equality, malformed input, outlier ranking and edge cases. Eight Python tests cover the API and safeguards.

## Evaluation

The rules selected the expected tool on **16/23** questions. Qwen selected it on **14/23**. Preserving explicit metric requests and using model suggestions for less specific wording gave **19/23**. For example, a request about the worst decline was protected against an incorrect daily-limit suggestion. Four combined routing errors remained.

[Labelled inputs](eval.csv) · [Per-question decisions and timing](results.json) · [Evaluation script](evaluate.py)

These are hand-written routing examples. The first 15 informed prompt development. Eight further questions were added after prompt selection. On those eight, Qwen matched 4 labels. Median API latency in the recorded local test was 397.6 ms, including tool dispatch. Hardware affects timing. The evaluation uses the actual model through FastAPI's in-process client and a temporary database. It measures topic selection only. It does not establish production reliability or business impact.

## Run the backend

Use Python 3.12, Node.js 20 or newer and a Mac terminal opened in the extracted project folder. Read [start.sh](start.sh) before running it. The script creates a virtual environment, installs dependencies and downloads a shared 491 MB [Qwen2.5-0.5B-Instruct Q4_K_M model](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) with a checksum check. The model and database stay outside version control.

```bash
bash start.sh
```

Open [the app](http://127.0.0.1:8765) and ask **Explain drawdown**. Watch the trace below the response. The checkbox requests local inference. The trace confirms whether it actually ran or fell back to rules. Run one project at a time. Stop with Control+C. If no compatible inference wheel is available, building the package may require Xcode Command Line Tools. Run `bash start.sh rules` for the API and SQLite without model installation.

### Verify and reproduce

```bash
node --test engine.test.js
.venv/bin/python -m unittest test_server
bash start.sh evaluate
```

The last command replaces the local results file with a new run. It stops on fallback. Keep the model and prompt fixed for comparisons.

### Architecture and privacy

The browser calls FastAPI. The server invokes the shared Node.js engine via JSON on standard input. A constrained decoder in [inference.py](inference.py) restricts Qwen to known labels. Only the question and routing examples are included in the model prompt. The engine owns the facts. This is a bounded routing workflow, with no autonomous financial actions or generated account data.

- GET `/api/status` reports configuration. [Interactive API documentation](http://127.0.0.1:8765/docs) is available while the server runs.
- POST `/api/tools` runs a read-only rule lookup. POST `/api/ask` adds optional inference and saves the result.
- GET `/api/history` returns the latest 100 entries. POST `/api/reset` clears all saved data. Send JSON bodies for POST, including `{}` for reset.

Asking a question stores the latest full CSV, even if a filter is active, and the answer. GET `/api/ledger` returns the saved CSV. Reloading restores all rows with default filters. Use **Clear saved data** to reset.

This is a single-user local demo. Data is unencrypted in `workspace.sqlite3` until reset. Use synthetic data only. Never upload this database, a local environment, private CSVs or model files to GitHub. Keep the API bound to localhost. GitHub Pages serves the static UI only.

Try the API in a second terminal.

```bash
curl -X POST http://127.0.0.1:8765/api/ask -H 'Content-Type: application/json' -d '{"question":"Explain drawdown","model":true}'
```
