import {
  closeNowPlaying,
  openNowPlaying,
  queueTabActive,
  toggleNowPlaying,
} from "#lib/stores/player/nowPlayingOverlay.store";

export const queuePanelOpened = queueTabActive;

export function openQueuePanel() {
  openNowPlaying("queue");
}

export function closeQueuePanel() {
  closeNowPlaying();
}

export function toggleQueuePanel() {
  toggleNowPlaying("queue");
}
