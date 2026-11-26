// Height of the browser window a frame stands for; also the height of a page that sizes
// itself by the viewport (100vh), which would otherwise grow forever.
export const VIEWPORT = 900;

// Page height from two probes of `scrollHeight`: with the window at VIEWPORT (`a`) and at
// VIEWPORT + 100 (`b`). If the page grows with the window, it follows the viewport and
// stays at VIEWPORT, scrolling inside.
export function fitHeight(a, b) {
  const scrolls = a > VIEWPORT && b !== a;
  return { height: scrolls ? VIEWPORT : Math.max(a, VIEWPORT), scrolls };
}
