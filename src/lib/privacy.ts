type Listener = () => void;

const listeners = new Set<Listener>();
let manualBlur = false;
let autoBlur = false;

function syncDom() {
  if (typeof document === "undefined") return;
  const active = manualBlur || autoBlur;
  document.documentElement.classList.toggle("is-privacy-blur", active);
  if (active) {
    for (const video of document.querySelectorAll("video")) {
      try {
        if (!video.paused) video.pause();
      } catch {
        /* ignore media pause errors */
      }
    }
  }
}

function notify() {
  syncDom();
  for (const listener of listeners) listener();
}

export function subscribePrivacy(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPrivacySnapshot() {
  return {
    active: manualBlur || autoBlur,
    manual: manualBlur,
    auto: autoBlur,
  };
}

export function isPrivacyBlurred() {
  return manualBlur || autoBlur;
}

export function setManualPrivacyBlur(next: boolean) {
  if (manualBlur === next) return;
  manualBlur = next;
  notify();
}

export function togglePrivacyBlur() {
  manualBlur = !manualBlur;
  if (!manualBlur) autoBlur = false;
  notify();
}

export function setAutoPrivacyBlur(next: boolean) {
  if (autoBlur === next) return;
  autoBlur = next;
  notify();
}

export function clearPrivacyBlur() {
  if (!manualBlur && !autoBlur) return;
  manualBlur = false;
  autoBlur = false;
  notify();
}
