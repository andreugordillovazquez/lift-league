import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";

import { StrengthLevels } from "./strength-levels";

const state = vi.hoisted(() => ({ values: [] as unknown[] }));
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useState: () => [state.values.shift(), vi.fn()],
}));

test("shows comparable history and missing observations in the accessible table", () => {
  state.values = ["F", "65", true, ""];
  const html = renderToStaticMarkup(<StrengthLevels observations={[
    { id: "79D0BB3A", title: "Bench", date: "2026-12-01T10:00:00.000Z", estimatedOneRepMaxKg: 50 },
    { id: "79D0BB3A", title: "Bench", date: "2026-12-08T10:00:00.000Z", estimatedOneRepMaxKg: null },
    { id: "79D0BB3A", title: "Bench", date: "2026-12-15T10:00:00.000Z", estimatedOneRepMaxKg: 60 },
    { id: "custom", title: "Custom", date: "2026-12-15T10:00:00.000Z", estimatedOneRepMaxKg: 60 },
  ]} />);
  expect(html).toContain("Sin referencia");
  expect(html).toContain("Strength score over time for Bench");
  expect(html).toContain("2026-12-08");
  expect(html).toContain("Insufficient data");
  expect(html).toContain("<table");
  expect(html).not.toContain('stroke="#baff66"');
  expect((html.match(/<circle/g) ?? [])).toHaveLength(2);
});
