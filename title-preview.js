const title = document.getElementById("event-title");
const status = document.getElementById("font-status");
const fontButtons = document.querySelectorAll(".font-card");

for (const button of fontButtons) {
  button.addEventListener("click", () => {
    title.dataset.font = button.dataset.font;
    for (const option of fontButtons) {
      option.setAttribute("aria-pressed", String(option === button));
    }
    status.textContent = `Hero title now uses ${button.dataset.label}.`;
  });
}
