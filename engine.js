"use strict";
const usd = (cents) =>
  (cents < 0 ? "-" : "") +
  "$" +
  (Math.abs(cents) / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

function parseTrades(csv) {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  if (header !== "date,symbol,pnl" || !lines.length || lines.length > 5000)
    throw Error("Use date,symbol,pnl followed by 1–5,000 trades.");
  return lines
    .map((line, i) => {
      const [date, symbol, pnl, ...extra] = line
        .split(",")
        .map((s) => s.trim());
      const day = new Date(date + "T00:00:00Z");
      if (
        extra.length ||
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        isNaN(day) ||
        day.toISOString().slice(0, 10) !== date ||
        !/^[A-Za-z0-9._/-]{1,16}$/.test(symbol || "") ||
        !/^-?\d{1,8}(\.\d{1,2})?$/.test(pnl || "")
      )
        throw Error(
          "Invalid trade on line " + (i + 2) + ". Check the sample format.",
        );
      return {
        date,
        symbol: symbol.toUpperCase(),
        cents: Math.round(Number(pnl) * 100),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

function analyze(rows, limit) {
  let net = 0,
    peak = 0,
    dd = 0,
    wins = 0,
    gain = 0,
    loss = 0;
  const curve = [0],
    daily = new Map(),
    symbols = new Map(),
    breaches = new Set();
  for (const { date, symbol, cents } of rows) {
    net += cents;
    peak = Math.max(net, peak);
    dd = Math.max(dd, peak - net);
    curve.push(net);
    if (cents > 0) {
      wins++;
      gain += cents;
    } else loss -= cents;
    daily.set(date, (daily.get(date) || 0) + cents);
    if (daily.get(date) <= -limit) breaches.add(date);
    symbols.set(symbol, (symbols.get(symbol) || 0) + cents);
  }
  const best = Math.max(0, ...daily.values());
  return {
    net,
    dd,
    curve,
    daily,
    breaches,
    symbols,
    rate: ((100 * wins) / rows.length).toFixed(1) + "%",
    factor: loss ? (gain / loss).toFixed(2) : "N/A",
    concentration: net > 0 ? ((100 * best) / net).toFixed(1) + "%" : "N/A",
  };
}

// Rank unusual daily results by distance to their third nearest peer.
// In one dimension only three neighbours on either side can matter.
function unusualDays(daily) {
  if (daily.size < 7) return [];
  const ordered = [...daily].sort((a, b) => a[1] - b[1]);
  return ordered
    .map(([date, value], i) => {
      const distances = [];
      for (
        let j = Math.max(0, i - 3);
        j <= Math.min(ordered.length - 1, i + 3);
        j++
      ) {
        if (j !== i) distances.push(Math.abs(ordered[j][1] - value));
      }
      return { date, value, distance: distances.sort((a, b) => a - b)[2] };
    })
    .sort((a, b) => b.distance - a.distance);
}
const topics = [
  "unusual_days",
  "drawdown",
  "daily_limit",
  "symbol_breakdown",
  "profit_factor",
  "consistency",
  "summary",
];
function intent(q) {
  if (/unusual|outlier|anomal/i.test(q)) return "unusual_days";
  if (/drawdown|peak|decline/i.test(q)) return "drawdown";
  if (/limit|breach|violate/i.test(q)) return "daily_limit";
  if (/symbol|instrument|gold|xau|pair/i.test(q)) return "symbol_breakdown";
  if (/factor|gross/i.test(q)) return "profit_factor";
  if (/consisten|best day|concentration/i.test(q)) return "consistency";
  return "summary";
}
function explain(topic, a) {
  switch (topic) {
    case "unusual_days": {
      const ranked = unusualDays(a.daily);
      if (!ranked.length)
        return "At least seven trading days are needed to compare daily results.";
      if (!ranked[0].distance) return "No isolated daily results at k = 3.";
      return (
        "Most isolated daily results by distance to the third nearest day (ties in P&L order):\n" +
        ranked
          .filter((r) => r.distance > 0)
          .slice(0, 3)
          .map(
            (r) => r.date + "  " + usd(r.value) + "  ·  gap " + usd(r.distance),
          )
          .join("\n")
      );
    }
    case "daily_limit":
      return a.breaches.size
        ? "Closed trades reached the daily loss limit on " +
            [...a.breaches].join(", ") +
            ". Later gains do not erase a breach."
        : "No daily loss limit breaches in these closed trades.";
    case "drawdown":
      return (
        "The largest drop from a previous cumulative P&L peak was " +
        usd(a.dd) +
        ". Open positions are excluded."
      );
    case "symbol_breakdown":
      return [...a.symbols]
        .sort((a, b) => b[1] - a[1])
        .map(([s, n]) => s + "  " + usd(n))
        .join("\n");
    case "profit_factor":
      return a.factor === "N/A"
        ? "No gross losses. Profit factor is undefined."
        : "Gross profit divided by gross loss was " + a.factor + ".";
    case "consistency":
      return a.net > 0
        ? "The best day contributed " +
            a.concentration +
            " of net profit. Losing days can push this above 100%."
        : "Best-day concentration needs positive net profit.";
    default:
      return (
        "Net P&L was " +
        usd(a.net) +
        " across " +
        a.daily.size +
        " trading days. " +
        a.rate +
        " of trades were profitable."
      );
  }
}
if (typeof module !== "undefined")
  module.exports = {
    parseTrades,
    analyze,
    intent,
    explain,
    usd,
    unusualDays,
    topics,
  };
