# Ledger · Trading analytics

A browser-based journal for reviewing closed trades. It answers a practical question. Did the account cross its daily loss limit even if the day ended above that limit?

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

No broker connection, live positions, trading instructions or firm-specific payout rules. Intratrade drawdown cannot be reconstructed from closed trades alone. Refreshing discards imported records.

## Checks

18 JavaScript tests cover the sample totals, stable sorting, daily resets, threshold equality, malformed input, outlier ranking and edge cases. Three Python tests cover the optional router.

Run from this folder with Node.js 20+ and Python 3.10+. Both commands use standard libraries.

```sh
node --test engine.test.js
python3 -m unittest test_server
```

## Optional local model

The default browser demo uses deterministic routing. For local inference, install [Ollama](https://ollama.com/) and start it, then run these commands from the project folder.

```sh
ollama pull qwen2.5:3b
python3 server.py
```

Open [the local desk](http://127.0.0.1:8765) and enable **Local LLM routing**. Run one project at a time. Stop the server with Control+C. The [model](https://ollama.com/library/qwen2.5:3b) is downloaded separately. Only the question and allowed topic names go to the local [generation endpoint](https://docs.ollama.com/api/generate). The server accepts only an allowed topic. A timeout, invalid output or unavailable model triggers the labelled offline fallback.

Python tests use mock model responses. Live model accuracy has not been evaluated. Static hosting supports offline mode only. Keep the Python helper on localhost.

## Publish the browser demo

Place the files in the repository root with `index.html`. In [GitHub Pages settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), select **Deploy from a branch**, choose **main** and **/(root)**, then save. Open the published URL in a private window to verify it before sharing.
