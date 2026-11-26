type Sides = { back: () => void; forward: () => void };

let phoenix: Sides | null = null;
let installed = false;
let locked = false;
let timer = 0;

export function setPhoenixSides(handler: Sides | null) {
  phoenix = handler;
}

export function sideClickBlocked() {
  return locked;
}

function isSide(event: MouseEvent) {
  return event.button === 3 || event.button === 4 || event.button > 4;
}

export function visibleRealm(): "phoenix" | "chimera" {
  if (typeof document === "undefined") return "phoenix";
  return document.querySelector(".realm-chimera.is-on") ? "chimera" : "phoenix";
}

let acted = 0;

function goSide(button: number) {
  const now = Date.now();
  if (now - acted < 350) return;
  acted = now;
  if (visibleRealm() !== "phoenix" || !phoenix) return;
  if (button === 3) phoenix.back();
  else if (button === 4) phoenix.forward();
}

export function installSideRouter() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const down = (event: MouseEvent) => {
    if (!isSide(event)) return;
    event.preventDefault();
    locked = true;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      locked = false;
    }, 700);
  };
  const up = (event: MouseEvent) => {
    if (event.button !== 3 && event.button !== 4) return;
    event.preventDefault();
    event.stopPropagation();
    goSide(event.button);
  };
  const eat = (event: MouseEvent) => {
    if (!locked && !isSide(event)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (event.type === "auxclick") goSide(event.button);
  };
  window.addEventListener("pointerdown", down, true);
  window.addEventListener("mousedown", down, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("mouseup", up, true);
  window.addEventListener("click", eat, true);
  window.addEventListener("auxclick", eat, true);
}
