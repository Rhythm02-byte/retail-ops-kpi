// Reads the design tokens from tokens.css so the charts use exactly the same values as the page.

function read(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function readNumber(name: string): number {
  return Number(read(name));
}

/** Converts a rem token (e.g. "0.75rem") to px for SVG text. */
function remToPx(name: string): string {
  const rem = parseFloat(read(name));
  const base = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return `${rem * base}px`;
}

export function readTokens() {
  return {
    bg: read("--color-bg"),
    text: read("--color-text"),
    muted: read("--color-text-muted"),
    context: read("--color-context"),
    reference: read("--color-reference"),
    accent: read("--color-accent"),
    fontFamily: read("--font-family"),
    fontXs: remToPx("--font-size-xs"),
    fontSm: remToPx("--font-size-sm"),
    weightSemibold: read("--font-weight-semibold"),
    chartHeight: readNumber("--chart-height"),
    chartHeightNarrow: readNumber("--chart-height-narrow"),
    chartSmallHeight: readNumber("--chart-small-height"),
    lineMain: readNumber("--line-width-main"),
    lineSmall: readNumber("--line-width-small"),
    lineReference: readNumber("--line-width-reference"),
  };
}

export type Tokens = ReturnType<typeof readTokens>;
