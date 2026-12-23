type Point = { label: string; value: number | null; comparison?: number | null };

export function LineChart({
  points,
  label,
  unit,
  comparison,
  area = false,
}: {
  points: Point[];
  label: string;
  unit: string;
  comparison?: string;
  area?: boolean;
}) {
  const values = points.flatMap((point) =>
    [point.value, point.comparison].filter((value): value is number => value != null),
  );
  if (!values.length) return <p className="analytics-empty">Not enough recorded data yet.</p>;
  const max = Math.max(...values, 1);
  const x = (index: number) => points.length === 1 ? 300 : 25 + (index * 550) / (points.length - 1);
  const y = (value: number) => 165 - (Math.max(0, value) / max) * 140;
  const line = (key: "value" | "comparison") =>
    points.map((point, index) => {
      const value = point[key];
      return value == null ? null : `${x(index)},${y(value)}`;
    });

  function segments(key: "value" | "comparison") {
    const groups: string[][] = [[]];
    for (const point of line(key)) {
      if (point === null) groups.push([]);
      else groups[groups.length - 1].push(point);
    }
    return groups.filter((group) => group.length > 0);
  }

  return (
    <div>
      <svg viewBox="0 0 600 190" role="img" aria-label={label} className="h-48 w-full overflow-visible">
        {[0, 0.5, 1].map((level) => (
          <line key={level} x1="25" x2="575" y1={y(max * level)} y2={y(max * level)} stroke="currentColor" opacity=".1" />
        ))}
        {segments("comparison").map((segment, index) => (
          <polyline key={`c${index}`} points={segment.join(" ")} fill="none" stroke="#71839e" strokeWidth="2" strokeDasharray="5 5" />
        ))}
        {segments("value").map((segment, index) => (
          <g key={`v${index}`}>
            {area && segment.length > 1 && <polygon points={`${segment[0].split(",")[0]},165 ${segment.join(" ")} ${segment.at(-1)?.split(",")[0]},165`} fill="#baff66" opacity=".12" />}
            <polyline points={segment.join(" ")} fill="none" stroke="#baff66" strokeWidth="3" strokeLinejoin="round" />
          </g>
        ))}
        {points.map((point, index) => point.value === null ? null : (
          <circle key={index} cx={x(index)} cy={y(point.value)} r="3.5" fill="#baff66">
            <title>{point.label}: {point.value.toFixed(1)} {unit}</title>
          </circle>
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-xs text-slate-400">
        <span>{points[0]?.label}</span><span>{points.at(-1)?.label}</span>
      </div>
      {comparison && <p className="mt-2 text-xs text-slate-400">Dashed line: {comparison}.</p>}
      <details className="mt-3 text-xs text-slate-400">
        <summary className="cursor-pointer">View chart data</summary>
        <ul className="mt-2 space-y-1">
          {points.map((point, index) => (
            <li key={`${point.label}-${index}`}>
              {point.label}: {point.value === null ? "—" : `${point.value.toFixed(1)} ${unit}`}
              {point.comparison != null && ` · ${comparison}: ${point.comparison.toFixed(1)} ${unit}`}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export function BarChart({ points, label, unit }: { points: Point[]; label: string; unit: string }) {
  const values = points.flatMap((point) => point.value === null ? [] : [point.value]);
  if (!values.length) return <p className="analytics-empty">Not enough recorded data yet.</p>;
  const max = Math.max(...values, 1);
  return (
    <div role="group" aria-label={label}>
      <div className="flex h-40 items-end gap-2 border-b border-white/10">
        {points.map((point, index) => (
          <div key={`${point.label}-${index}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[10px] text-slate-400">{point.value === null ? "—" : Number(point.value.toFixed(1))}</span>
            <div
              className="w-full max-w-12 rounded-t-md bg-lime-300/80"
              style={{ height: `${point.value === null ? 0 : (point.value / max) * 80}%` }}
              title={`${point.label}: ${point.value ?? "—"} ${unit}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2 text-center text-[10px] text-slate-400">
        {points.map((point, index) => <span className="min-w-0 flex-1 truncate" key={`${point.label}-${index}`}>{point.label}</span>)}
      </div>
      <ul className="sr-only">
        {points.map((point, index) => <li key={`${point.label}-${index}`}>{point.label}: {point.value === null ? "not available" : `${formatValue(point.value)} ${unit}`}</li>)}
      </ul>
    </div>
  );
}

function formatValue(value: number) {
  return Number(value.toFixed(1));
}
