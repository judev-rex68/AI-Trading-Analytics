const test = require("node:test");
const assert = require("node:assert/strict");
const { parseTrades, analyze, intent, explain, usd } = require("./engine");
const sample = require("fs").readFileSync(__dirname + "/sample.csv", "utf8");
const csv = (s) => parseTrades("date,symbol,pnl\n" + s);
const run = (...amounts) =>
  analyze(
    amounts.map((cents) => ({ date: "2026-01-01", symbol: "A", cents })),
    20000,
  );
test("fixture totals", () => {
  const rows = parseTrades(sample);
  const a = analyze(rows, 20000);
  assert.equal(rows.length, 72);
  assert.equal(a.net, 92000);
  assert.equal(a.dd, 70000);
  assert.equal(a.rate, "44.4%");
  assert.equal(a.factor, "1.28");
  assert.deepEqual([...a.breaches], ["2026-05-14", "2026-05-28"]);
});
test("negative start counts", () => assert.equal(run(-500, 200).dd, 500));
test("limit equality and recovery", () =>
  assert.equal(run(-20000, 40000).breaches.size, 1));
test("zero losses", () => assert.equal(run(2, 0).factor, "N/A"));
test("negative net", () => assert.equal(run(-1).concentration, "N/A"));
test("flat trades count in denominator", () =>
  assert.equal(run(1, 0).rate, "50.0%"));
test("stable date sorting and cents", () => {
  const rows = csv("2026-02-01,B,-1.15\n2026-01-01,A,0.01\n2026-01-01,C,2");
  assert.deepEqual(
    rows.map((r) => r.symbol),
    ["A", "C", "B"],
  );
  assert.equal(analyze(rows, 100).net, 86);
});
test("daily reset", () =>
  assert.equal(
    analyze(csv("2026-01-01,A,-2\n2026-01-02,A,-3"), 500).breaches.size,
    0,
  ));
test("money display", () => assert.equal(usd(-117), "-$1.17"));
test("routing", () =>
  assert.match(explain(intent("drawdown"), run(-500)), /5\.00/));
for (const bad of [
  "",
  "2026-02-29,A,1",
  "2026-02-01,A,NaN",
  "2026-02-01,A,3.145",
  "2026-02-01,<b>,2",
  "2026-02-01,A,1,2",
])
  test("reject " + bad, () => assert.throws(() => csv(bad)));
test("third neighbour score excludes self", () => {
  const { unusualDays } = require("./engine");
  const ranking = unusualDays(
    new Map([1, 1, 2, 3, 4, 5, 100].map((v, i) => [i, v])),
  );
  assert.deepEqual(ranking[0], { date: 6, value: 100, distance: 97 });
});
test("short series abstains", () =>
  assert.match(explain(intent("unusual days"), run(12)), /seven/));
