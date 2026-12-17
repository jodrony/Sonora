const GLOW_SELECTOR = [
  ".lecteur:not(.fixed)",
  ".mini-lecteur",
  ".sonora-glass",
  ".sonora-glass-subtle",
  ".sonora-glass-elevated",
  ".sonora-immersive-panel",
  ".sonora-mode-switcher",
  ".hero-reprise",
  ".recent-vedette",
  "aside.sidebar nav button.sb-nav-item",
  "aside.sidebar .group > button",
  ".card-album",
  ".card-artist",
  ".sonora-queue-row",
  ".sonora-playing-now-card",
  ".sonora-immersive-icon-btn",
  ".sonora-immersive-play",
  ".lecteur-lecture",
  ".biblio-maquette button.bg-\\(--rg-g\\)",
].join(", ");

const MAGNETIC_SELECTOR = [
  ".lecteur-lecture",
  ".sonora-immersive-play",
  ".sonora-mode-switcher",
  ".dark button.bg-accent-500",
  ".biblio-maquette button.bg-\\(--rg-g\\)",
].join(", ");

const TILT_SELECTOR = ".sonora-art-tilt";

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

function clearGlow(el: HTMLElement | null) {
  if (!el) return;
  el.style.setProperty("--hover-active", "0");
}

function clearMagnetic(el: HTMLElement | null) {
  if (!el) return;
  el.style.setProperty("--mag-x", "0px");
  el.style.setProperty("--mag-y", "0px");
}

function clearTilt(el: HTMLElement | null) {
  if (!el) return;
  el.style.setProperty("--tilt-x", "0deg");
  el.style.setProperty("--tilt-y", "0deg");
  el.style.setProperty("--tilt-active", "0");
}

/**
 * Delegated pointer controller for dynamic cursor specular lighting,
 * cursor-tracking rim highlights, subtle magnetic pull, and restrained
 * album-art 3D tilt. Does zero idle work when the pointer is still.
 */
export function initPointerEffects(): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }

  const root = document.documentElement;
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");

  const isDisabled = () =>
    mq.matches ||
    root.getAttribute("data-effets") === "legers" ||
    root.getAttribute("data-contrast") === "high";

  let rafId = 0;
  let lastX = 0;
  let lastY = 0;
  let lastTarget: EventTarget | null = null;

  let activeGlow: HTMLElement | null = null;
  let activeMag: HTMLElement | null = null;
  let activeTilt: HTMLElement | null = null;

  const resetAll = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    clearGlow(activeGlow);
    clearMagnetic(activeMag);
    clearTilt(activeTilt);
    activeGlow = null;
    activeMag = null;
    activeTilt = null;
    lastTarget = null;
  };

  const flush = () => {
    rafId = 0;
    if (isDisabled()) {
      resetAll();
      return;
    }

    const target = lastTarget instanceof HTMLElement ? lastTarget : null;
    const glowEl = target?.closest?.(GLOW_SELECTOR) as HTMLElement | null;
    const magEl = target?.closest?.(MAGNETIC_SELECTOR) as HTMLElement | null;
    const tiltEl = target?.closest?.(TILT_SELECTOR) as HTMLElement | null;

    if (activeGlow && activeGlow !== glowEl) {
      clearGlow(activeGlow);
    }
    if (glowEl) {
      const rect = glowEl.getBoundingClientRect();
      const x = Math.round(lastX - rect.left);
      const y = Math.round(lastY - rect.top);
      glowEl.style.setProperty("--mx", `${x}px`);
      glowEl.style.setProperty("--my", `${y}px`);
      glowEl.style.setProperty("--glass-x", `${x}px`);
      glowEl.style.setProperty("--glass-y", `${y}px`);
      glowEl.style.setProperty("--hover-active", "1");
    }
    activeGlow = glowEl;

    if (activeMag && activeMag !== magEl) {
      clearMagnetic(activeMag);
    }
    if (magEl && magEl.getAttribute("disabled") == null) {
      const rect = magEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = clamp((lastX - (rect.left + rect.width / 2)) / (rect.width / 2), -1, 1);
        const ny = clamp((lastY - (rect.top + rect.height / 2)) / (rect.height / 2), -1, 1);
        const maxShift = magEl.classList.contains("sonora-mode-switcher") ? 1.5 : 2.8;
        magEl.style.setProperty("--mag-x", `${(nx * maxShift).toFixed(2)}px`);
        magEl.style.setProperty("--mag-y", `${(ny * maxShift).toFixed(2)}px`);
      }
    }
    activeMag = magEl;

    if (activeTilt && activeTilt !== tiltEl) {
      clearTilt(activeTilt);
    }
    if (tiltEl) {
      const rect = tiltEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = clamp((lastX - (rect.left + rect.width / 2)) / (rect.width / 2), -1, 1);
        const ny = clamp((lastY - (rect.top + rect.height / 2)) / (rect.height / 2), -1, 1);
        const rotY = (nx * 3).toFixed(2);
        const rotX = (-ny * 3).toFixed(2);
        const px = Math.round(lastX - rect.left);
        const py = Math.round(lastY - rect.top);
        tiltEl.style.setProperty("--tilt-x", `${rotX}deg`);
        tiltEl.style.setProperty("--tilt-y", `${rotY}deg`);
        tiltEl.style.setProperty("--mx", `${px}px`);
        tiltEl.style.setProperty("--my", `${py}px`);
        tiltEl.style.setProperty("--tilt-active", "1");
      }
    }
    activeTilt = tiltEl;
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "touch" || isDisabled()) return;
    lastX = e.clientX;
    lastY = e.clientY;
    lastTarget = e.target;
    if (!rafId) rafId = requestAnimationFrame(flush);
  };

  const onPointerOut = (e: PointerEvent) => {
    if (!e.relatedTarget) resetAll();
  };

  const onMediaChange = () => {
    if (isDisabled()) resetAll();
  };

  document.addEventListener("pointermove", onPointerMove, { passive: true });
  document.addEventListener("pointerleave", resetAll, { passive: true });
  document.addEventListener("pointerout", onPointerOut, { passive: true });
  window.addEventListener("blur", resetAll, { passive: true });
  mq.addEventListener("change", onMediaChange);

  return () => {
    resetAll();
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerleave", resetAll);
    document.removeEventListener("pointerout", onPointerOut);
    window.removeEventListener("blur", resetAll);
    mq.removeEventListener("change", onMediaChange);
  };
}
