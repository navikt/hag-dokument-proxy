const header = document.getElementById("header");
const viewer = document.getElementById("viewer");
const feedbackBtn = document.getElementById("feedbackBtn");
const overlay = document.getElementById("modalOverlay");
const textarea = document.getElementById("feedbackText");
const toast = document.getElementById("toast");
let toastTimer;

// Serveren redirecter iframen til en feilside hvis PDF-en ikke kan hentes.
// Da viser vi feilsiden i hele vinduet, uten header og tilbakemeldingsknapp.
viewer.addEventListener("load", () => {
  let iframePath;
  try {
    iframePath = viewer.contentWindow.location.pathname;
  } catch {
    header.hidden = false;
    return;
  }

  if (iframePath === window.location.pathname) {
    header.hidden = false;
  } else {
    window.location.replace(iframePath);
  }
});

viewer.src = `${window.location.pathname}?format=pdf`;

function closeModal() {
  overlay.classList.remove("open");
  feedbackBtn.focus();
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2500);
}

feedbackBtn.addEventListener("click", () => {
  overlay.classList.add("open");
  textarea.value = "";
  textarea.focus();
});

document.getElementById("cancelBtn").addEventListener("click", closeModal);

overlay.addEventListener("click", (event) => {
  if (event.target === overlay) closeModal();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && overlay.classList.contains("open")) {
    closeModal();
  }
});

document.getElementById("submitBtn").addEventListener("click", () => {
  closeModal();
  showToast("Takk for tilbakemeldingen!");
});
