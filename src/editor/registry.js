// The editor's panels (D10): the left panel's tabs under Canvases and the right panel's views. The
// App draws each tab bar from its list and shows the part of the id picked (its snippet of the same
// name); a new panel is a line here and its snippet in the App, never another {#if}.
// `when(state)`: whether the tab can be used (else inert); `state` is {editing}.
const editing = ({ editing }) => editing;

export const LEFT = [
  { id: "pages", label: "Layers", icon: "stack" },
  { id: "components", label: "Components", icon: "diamonds-four", when: editing },
  { id: "assets", label: "Assets", icon: "swatches", when: editing },
];

export const RIGHT = [
  { id: "style", label: "Design" },
  { id: "code", label: "Code" },
];
