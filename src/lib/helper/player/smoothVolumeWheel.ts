// Shared non-passive wheel normalization and short rAF visual smoothing for
// Sonora volume clusters (Now Playing & bottom player bar).
// Uses the store's native 0–100 scale with zero continuous idle rAF loops.

import { applyVolume, flushVolume } from "#lib/stores/player/volume.store";

const SETTLE_EPSILON = 0.05; // < 0.05% on 0–100 scale (stops rAF immediately)
const RAMP_FACTOR = 0.36;    // ~65–80ms crisp settle at 60Hz, zero overshoot

export type SmoothVolumeOptions = {
  /** Return current displayed volume (0–100). */
  getValue: () => number;
  /** Return true when volume is locked (e.g., native DSD DoP). */
  isDisabled?: () => boolean;
  /** Optional callback to mirror the eased float value locally. */
  onUpdate?: (v: number) => void;
};

/**
 * Normalizes a WheelEvent deltaY into a crisp volume delta on the 0–100 scale.
 * - Notched Windows mouse wheels (~100–120px) => 2% per notch (1% with Shift)
 * - Continuous trackpad deltas => proportional and clamped to avoid slamming
 */
export function normalizeVolumeWheelDelta(e: WheelEvent): number {
  if (e.deltaY === 0) return 0;

  const step = e.shiftKey ? 1 : 2;
  const maxPerEvent = e.shiftKey ? 2 : 4;
  // Scrolling up (negative deltaY) raises volume
  const dir = e.deltaY < 0 ? 1 : -1;
  const abs = Math.abs(e.deltaY);

  if (e.deltaMode === 2) {
    // Pages: always clamp to a single crisp step
    return dir * step;
  }

  if (e.deltaMode === 1) {
    // Lines (typically 3 lines per wheel notch)
    const notches = abs / 3;
    const delta = Math.max(0.4, notches * step);
    return dir * Math.min(maxPerEvent, delta);
  }

  // deltaMode === 0 (pixels)
  if (abs >= 80 && abs <= 140) {
    // Standard notched Windows mouse wheel
    return dir * step;
  }

  // Continuous trackpad or accelerated wheel — scale proportionally and clamp
  const scaled = (abs / 100) * step;
  return dir * Math.min(maxPerEvent, scaled);
}

/**
 * Svelte action attached as `{ passive: false }` across the entire volume
 * cluster (mute button + slider + % readout). Eases wheel ticks via a short
 * rAF ramp that stops immediately on settle, and flushes exact final volume.
 */
export function volumeWheel(node: HTMLElement, options: SmoothVolumeOptions) {
  let opts = options;
  let rafId = 0;
  let target = opts.getValue();
  let current = target;

  const stop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const stepRamp = () => {
    rafId = 0;
    const diff = target - current;
    if (Math.abs(diff) <= SETTLE_EPSILON) {
      current = target;
      opts.onUpdate?.(current);
      applyVolume(current, { immediate: true });
      return;
    }
    current += diff * RAMP_FACTOR;
    opts.onUpdate?.(current);
    applyVolume(current);
    rafId = requestAnimationFrame(stepRamp);
  };

  const onWheel = (e: WheelEvent) => {
    if (opts.isDisabled?.()) return;
    const delta = normalizeVolumeWheelDelta(e);
    if (delta === 0) return;

    e.preventDefault();
    e.stopPropagation();

    // If no ramp is active, sync starting point with live store/UI value
    if (!rafId) {
      const live = opts.getValue();
      current = live;
      target = live;
    }

    target = Math.max(0, Math.min(100, target + delta));
    if (!rafId) {
      rafId = requestAnimationFrame(stepRamp);
    }
  };

  node.addEventListener("wheel", onWheel, { passive: false });

  return {
    update(newOptions: SmoothVolumeOptions) {
      opts = newOptions;
    },
    destroy() {
      stop();
      flushVolume();
      node.removeEventListener("wheel", onWheel);
    },
  };
}
