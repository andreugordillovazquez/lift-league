import { createReadStream, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Usage: node scripts/derive-strength-references.mjs <openipf.csv> <output.json>");

function parseCsv(line) {
  const fields = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      fields.push(value);
      value = "";
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error("Multiline CSV fields are not supported");
  fields.push(value);
  return fields;
}

const groups = new Map();
let headers;
for await (const line of createInterface({ input: createReadStream(input), crlfDelay: Infinity })) {
  const values = parseCsv(line);
  if (!headers) {
    headers = Object.fromEntries(values.map((value, index) => [value, index]));
    for (const column of ["Name", "Sex", "Equipment", "Age", "BodyweightKg", "Date", "Best3SquatKg", "Best3BenchKg", "Best3DeadliftKg"]) {
      if (headers[column] === undefined) throw new Error(`Missing column: ${column}`);
    }
    continue;
  }
  if (values.length !== Object.keys(headers).length) throw new Error("Malformed CSV row");
  const get = (column) => values[headers[column]];
  const sex = get("Sex");
  const age = Number(get("Age"));
  const bodyweight = Number(get("BodyweightKg"));
  const date = get("Date");
  if (!["M", "F"].includes(sex) || get("Equipment") !== "Raw" ||
      !get("Age") || age < 18 || age >= 40 ||
      !Number.isFinite(bodyweight) || bodyweight < 40 || bodyweight >= 150 ||
      date < "2015-01-01" || date > "2026-12-18") continue;
  const bin = Math.floor(bodyweight / 10) * 10;
  for (const [exercise, column] of [["squat", "Best3SquatKg"], ["bench", "Best3BenchKg"], ["deadlift", "Best3DeadliftKg"]]) {
    const lift = Number(get(column));
    if (!get(column) || !Number.isFinite(lift) || lift <= 0) continue;
    const key = `${sex}:${bin}:${exercise}`;
    if (!groups.has(key)) groups.set(key, new Map());
    const competitors = groups.get(key);
    const name = get("Name");
    if (!name) continue;
    competitors.set(name, Math.max(lift, competitors.get(name) ?? 0));
  }
}

const references = {};
for (const [key, competitors] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
  if (competitors.size < 100) continue;
  const sorted = [...competitors.values()].sort((a, b) => a - b);
  const percentile = (p) => {
    const position = (sorted.length - 1) * p;
    const low = Math.floor(position);
    const high = Math.ceil(position);
    return Math.round((sorted[low] + (sorted[high] - sorted[low]) * (position - low)) * 100) / 100;
  };
  references[key] = { count: competitors.size, values: [0.1, 0.3, 0.6, 0.9, 0.99].map(percentile) };
}
writeFileSync(output, `${JSON.stringify(references, null, 2)}\n`, { flag: "wx" });
