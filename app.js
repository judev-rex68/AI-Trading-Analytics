const sample = `
date,symbol,pnl
2026-05-04,XAUUSD,-65
2026-05-04,EURUSD,-105
2026-05-04,NAS100,120
2026-05-05,EURUSD,175
2026-05-05,NAS100,-65
2026-05-05,XAUUSD,175
2026-05-06,NAS100,105
2026-05-06,XAUUSD,155
2026-05-06,EURUSD,155
2026-05-07,XAUUSD,175
2026-05-07,EURUSD,-45
2026-05-07,NAS100,-105
2026-05-08,EURUSD,-65
2026-05-08,NAS100,155
2026-05-08,XAUUSD,-65
2026-05-11,NAS100,105
2026-05-11,XAUUSD,120
2026-05-11,EURUSD,155
2026-05-12,XAUUSD,120
2026-05-12,EURUSD,-105
2026-05-12,NAS100,-80
2026-05-13,EURUSD,155
2026-05-13,NAS100,-65
2026-05-13,XAUUSD,-105
2026-05-14,NAS100,-110
2026-05-14,XAUUSD,-125
2026-05-14,EURUSD,65
2026-05-15,XAUUSD,-105
2026-05-15,EURUSD,120
2026-05-15,NAS100,-65
2026-05-18,EURUSD,-80
2026-05-18,NAS100,-105
2026-05-18,XAUUSD,120
2026-05-19,NAS100,120
2026-05-19,XAUUSD,-45
2026-05-19,EURUSD,-105
2026-05-20,XAUUSD,-105
2026-05-20,EURUSD,-80
2026-05-20,NAS100,105
2026-05-21,EURUSD,-80
2026-05-21,NAS100,105
2026-05-21,XAUUSD,-105
2026-05-22,NAS100,105
2026-05-22,XAUUSD,105
2026-05-22,EURUSD,-80
2026-05-25,XAUUSD,175
2026-05-25,EURUSD,-45
2026-05-25,NAS100,-80
2026-05-26,EURUSD,105
2026-05-26,NAS100,-105
2026-05-26,XAUUSD,175
2026-05-27,NAS100,175
2026-05-27,XAUUSD,-65
2026-05-27,EURUSD,-105
2026-05-28,XAUUSD,-110
2026-05-28,EURUSD,-125
2026-05-28,NAS100,65
2026-05-29,EURUSD,105
2026-05-29,NAS100,-80
2026-05-29,XAUUSD,-65
2026-06-01,NAS100,175
2026-06-01,XAUUSD,-45
2026-06-01,EURUSD,120
2026-06-02,XAUUSD,120
2026-06-02,EURUSD,-105
2026-06-02,NAS100,-65
2026-06-03,EURUSD,-45
2026-06-03,NAS100,-65
2026-06-03,XAUUSD,-45
2026-06-04,NAS100,-80
2026-06-04,XAUUSD,105
2026-06-04,EURUSD,175
`;
const $ = (id) => document.getElementById(id);
let loadedCSV;
let records,
  stats,
  revision = 0;
function plot(curve) {
  const low = Math.min(...curve),
    high = Math.max(...curve) || (low === 0 ? 1 : 0);
  const y = (v) => 205 - ((v - low) * 188) / (high - low);
  const points = curve
    .map((v, i) => 86 + (510 * i) / (curve.length - 1) + "," + y(v))
    .join(" ");
  // Only numeric data and fixed SVG markup enter this template.
  $("plot").innerHTML =
    '<defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#24ae90" stop-opacity=".3"/><stop offset="1" stop-color="#24ae90" stop-opacity=".02"/></linearGradient></defs>' +
    Array.from({ length: 5 }, (_, i) => {
      const v = low + ((high - low) * i) / 4;
      return (
        '<path d="M86 ' +
        y(v) +
        ' H596" stroke="#dfe7e8"/><text x="0" y="' +
        (y(v) + 4) +
        '" fill="#526975" font-size="12">' +
        (v / 100).toLocaleString("en-US", {
          style: "currency",
          currency: "USD",
          notation: "compact",
          maximumFractionDigits: 2,
        }) +
        "</text>"
      );
    }).join("") +
    '<polygon fill="url(#fade)" points="86,205 ' +
    points +
    ' 596,205"/><polyline fill="none" stroke="#008569" stroke-width="3" points="' +
    points +
    '"/>';
}
function render() {
  revision++;
  $("answer").textContent = $("trace").textContent = "";
  const limit = $("limit");
  $("save").disabled = !limit.value || !limit.validity.valid;
  if ($("save").disabled) {
    $("risk").textContent = "Enter a whole number from 1 to 10,000,000.";
    stats = null;
    return;
  }
  const rows = records.filter(
    (r) => !$("filter").value || r.symbol === $("filter").value,
  );
  stats = analyze(rows, Number(limit.value) * 100);
  $("net").textContent = usd(stats.net);
  $("net").className = stats.net < 0 ? "bad" : "good";
  $("dd").textContent = usd(stats.dd);
  for (const k of ["rate", "factor"]) $(k).textContent = stats[k];
  $("share").textContent = stats.concentration;
  $("risk").textContent =
    stats.breaches.size +
    " of " +
    stats.daily.size +
    " days hit the limit.\n" +
    [...stats.breaches].join(" · ");
  $("from").textContent = rows[0].date;
  $("to").textContent = rows.at(-1).date + " · " + rows.length + " trades";
  plot(stats.curve);
  const body = document.querySelector("tbody");
  body.replaceChildren();
  rows.forEach((r, i) => {
    const tr = body.insertRow();
    for (const v of [r.date, r.symbol, usd(r.cents), usd(stats.curve[i + 1])])
      tr.insertCell().textContent = v;
    tr.cells[2].className = r.cents < 0 ? "bad" : "good";
  });
}
function load(csv, name) {
  records = parseTrades(csv);
  loadedCSV = csv;
  $("error").textContent = "";
  $("source").textContent = name + " · " + records.length + " closed trades";
  $("filter").replaceChildren(
    new Option("All symbols", ""),
    ...[...new Set(records.map((r) => r.symbol))].map((s) => new Option(s, s)),
  );
  if (!$("limit").validity.valid || !$("limit").value) $("limit").value = 200;
  render();
}
$("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 1000000) throw Error("File exceeds 1 MB.");
    load(await file.text(), file.name);
  } catch (err) {
    $("error").textContent = err.message + " Previous data retained.";
  }
  e.target.value = "";
};
$("upload").onclick = () => $("file").click();
$("reset").onclick = () => load(sample, "Synthetic sample");
$("filter").onchange = $("limit").oninput = render;
$("save").onclick = () => {
  const report = [
    $("source").textContent,
    $("filter").value || "All symbols",
    "Daily limit USD " + $("limit").value,
    ...topics.map((t) => explain(t, stats)),
  ].join("\n\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([report], { type: "text/plain" }));
  link.download = "review.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
const form = document.querySelector("form");
form.onsubmit = async (e) => {
  e.preventDefault();
  if (!stats) {
    $("answer").textContent = "Correct the loss limit first.";
    return;
  }
  const q = form.elements[0].value,
    id = ++revision;
  $("trace").textContent = "Routing…";
  try {
    const result = localAPI
      ? await api("ask", {
          question: q,
          model: model.checked,
          csv: loadedCSV,
          symbol: $("filter").value,
          limit: Number($("limit").value),
        })
      : null;
    if (id !== revision) return;
    const tool = result?.tool || intent(q);
    $("answer").textContent = result?.reply || explain(tool, stats);
    $("trace").textContent =
      (result?.mode || "Offline") +
      " → " +
      tool +
      " → " +
      (stats.curve.length - 1) +
      " closed trades" +
      (result ? " · " + result.ms + " ms" : "");
    if (result) showHistory(await api("history"));
  } catch (err) {
    failed(err);
    $("trace").textContent = "Unable to save this question.";
  }
};
function showHistory(rows) {
  $("saved").hidden = false;
  $("entries").replaceChildren();
  for (const row of rows) {
    const box = document.createElement("details");
    const title = document.createElement("summary");
    title.textContent = row.created + " UTC · " + row.question;
    box.append(title, document.createTextNode(row.result.reply));
    $("entries").append(box);
  }
}
$("clear").onclick = async () => {
  if (!confirm("Clear the saved ledger and all saved questions?")) return;
  try {
    await api("reset", {});
    location.reload();
  } catch (err) {
    failed(err);
  }
};
document.querySelectorAll(".chips button").forEach(
  (b) =>
    (b.onclick = () => {
      form.elements[0].value = b.textContent;
      form.requestSubmit();
    }),
);
$("reset").click();

if (localAPI) {
  connect()
    .then(async (rows) => {
      const data = await api("ledger");
      if (data.csv) load(data.csv, "Saved ledger");
      showHistory(rows);
    })
    .catch(failed);
}
