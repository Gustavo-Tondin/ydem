// The smoke's flags, shared by test/smoke.js and test/battery.js (no imports: the battery reads it
// outside Electron). The modules run in this order whatever the order of the arguments: --read
// before the selection checks, --edit last.
export const early = ["--read"];
export const late = ["--canvases", "--screens", "--variant", "--arrange", "--edge", "--panel", "--enter", "--move", "--insert", "--text", "--rename", "--page", "--commands", "--design", "--drawing", "--frames", "--clip", "--tag", "--image", "--code", "--bp", "--source", "--breakpoints", "--hide", "--order", "--drag", "--multi",
  "--tokens", "--layout", "--field-menu", "--fill", "--library", "--token-field", "--colors", "--picker", "--styles", "--modes", "--components", "--variants", "--instances", "--export", "--organize", "--handles", "--resize", "--guides", "--nudge", "--panels", "--tabs", "--updates", "--fps"];
// These only look (--read makes copies of its own); the others write, on a copy of the folder.
export const looking = ["--read", "--screens", "--code", "--panels", "--fps"];
// The fixture of the flags that need another one than test/fixtures/site-formato.
export const fixture = { "--source": "site-formato-mobile", "--drawing": "site-desenho", "--frames": "site-desenho", "--clip": "site-desenho" };
