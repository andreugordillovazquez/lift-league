import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";

import { AppHeader } from "./app-header";

test.each([
  ["competition", "/", "Competition", "/analytics", "Analytics"],
  ["analytics", "/analytics", "Analytics", "/", "Competition"],
] as const)("marks %s as the current navigation destination", (active, href, label, otherHref, otherLabel) => {
  const html = renderToStaticMarkup(<AppHeader active={active} />);
  const current = html.match(new RegExp(`<a(?=[^>]*href="${href}")(?=[^>]*aria-current="page")[^>]*>${label}</a>`));
  const other = html.match(new RegExp(`<a(?=[^>]*href="${otherHref}")[^>]*>${otherLabel}</a>`))?.[0];
  expect(current).not.toBeNull();
  expect(other).toBeDefined();
  expect(other).not.toContain('aria-current="page"');
});
