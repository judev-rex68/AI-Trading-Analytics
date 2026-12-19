const fs = require("fs");
const { parseTrades, analyze, explain, intent, topics } = require("./engine");
const q = JSON.parse(fs.readFileSync(0, "utf8"));
try {
  const csv = q.csv ?? fs.readFileSync(__dirname + "/sample.csv", "utf8");
  const rows = parseTrades(csv).filter(
    (r) => !q.symbol || q.symbol === r.symbol,
  );
  if (!rows.length) throw Error("No trades for this symbol.");
  const stats = analyze(rows, q.limit * 100);
  const rule = intent(q.question);
  const tool =
    topics.includes(q.selected) &&
    rule === "summary" &&
    !/summar|overview|win rate|net profit|net p&l/i.test(q.question)
      ? q.selected
      : rule;
  const result = {
    reply: explain(tool, stats),
    count: rows.length,
    net: stats.net,
    drawdown: stats.dd,
    breaches: [...stats.breaches],
  };
  console.log(
    JSON.stringify({ tool, result, choices: topics, blocked: false }),
  );
} catch (err) {
  console.log(JSON.stringify({ error: err.message }));
}
