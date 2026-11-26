// The kind of a breakpoint by its width, as Framer names them: [name, icon].
export const kind = (width) => (width >= 1024 ? ["Desktop", "monitor"] : width >= 600 ? ["Tablet", "device-tablet"] : ["Phone", "device-mobile"]);
