// Builds the list of steps from data; marks the body; tries the network (the converter blocks it).
const steps = ["Desenhar", "Converter", "Editar"];
const list = document.querySelector(".steps");
for (const s of steps) {
  const li = document.createElement("li");
  li.className = "steps__item";
  li.textContent = s;
  list.append(li);
}
document.body.dataset.js = "ran";
fetch("https://example.com/track").catch(() => {});
const img = new Image();
img.src = "https://example.com/pixel.png";
