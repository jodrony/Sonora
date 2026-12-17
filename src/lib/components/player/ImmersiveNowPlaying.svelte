<script lang="ts">
import Icon from "@iconify/svelte";
import { player } from "#lib/stores/player/player.store";
import { queueState } from "#lib/stores/queue/queueState.store";
import {
  nowPlayingOpened,
  nowPlayingTab,
  closeNowPlaying,
  setNowPlayingTab,
} from "#lib/stores/player/nowPlayingOverlay.store";
import { playerService } from "#lib/services/player/player.service";
import { getLyrics, refreshLyrics, type Lyrics } from "#lib/services/lyrics/lyrics.service";
import { parseLrc, findActiveLineIndex, type LrcLine } from "#lib/helper/lyrics/lrcParser";
import { resolveCoverSrc } from "#lib/helper/tools/coverHelper";
import { displayTitle } from "#lib/helper/tools/stringTools";
import { minutesSeconds, formatTime } from "#lib/helper/tools/dateTools";
import { dsdLabel, formatBitrate, formatDsdRate, isDsdFormat } from "#lib/helper/tools/audioFormatTools";
import { playbackPipelineStore, pipelineMode } from "#lib/stores/player/playbackPipeline.store";
import { audioDevicesStore } from "#lib/stores/audio/audioDevices.store";
import { describeOutput } from "#lib/helper/audio/deviceLabel";
import { CHAINE } from "#lib/helper/audio/audioChain";
import { detectOS } from "#lib/helper/tools/osDetection";
import { settingsStore } from "#lib/stores/settings/settings.store";
import { networkPlayerStore } from "#lib/stores/audio/networkPlayer.store";
import { volume } from "#lib/stores/player/volume.store";
import { liked } from "#lib/stores/playlist/like.store";
import { chapters } from "#lib/stores/podcast/chapters.store";
import { t, currentLocale } from "#lib/i18n";
import BlurredCover from "#lib/components/ui/image/BlurredCover.svelte";
import CoverImg from "#lib/components/ui/image/CoverImg.svelte";
import PlayerProgressBar from "#lib/components/player/PlayerProgressBar.svelte";
import LoadingRing from "#lib/components/ui/loader/LoadingRing.svelte";

const SOURCES: Record<string, string> = {
  sidecar: "mini.src_sidecar",
  lrclib: "mini.src_lrclib",
  manual: "mini.src_manual",
  server: "mini.src_server",
};

type LyricsStatus = "idle" | "loading" | "ready" | "empty" | "error";

// Mount/visibility state separated so scale+fade entrance & exit never snap.
let panelRendered = $state(false);
let openTransition = $state(false);
let closeTimer: ReturnType<typeof setTimeout> | undefined;
let rafId = 0;

$effect(() => {
  if ($nowPlayingOpened) {
    clearTimeout(closeTimer);
    panelRendered = true;
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      rafId = requestAnimationFrame(() => {
        openTransition = true;
      });
    });
  } else {
    openTransition = false;
    closeTimer = setTimeout(() => {
      panelRendered = false;
    }, 290);
  }
  return () => {
    clearTimeout(closeTimer);
    cancelAnimationFrame(rafId);
  };
});

function handleKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && $nowPlayingOpened) {
    closeNowPlaying();
  }
}

// ─── Active track & playback metadata ───
const queueTrackList = $derived($queueState.tracks);
const currentIndex = $derived($queueState.currentIndex);
const currentQueueTrack = $derived(currentIndex >= 0 ? queueTrackList[currentIndex] ?? null : null);

const upcomingTracks = $derived(
  currentIndex >= 0
    ? queueTrackList.slice(currentIndex + 1).map((track, offset) => ({
        track,
        realIndex: currentIndex + 1 + offset,
        upNextNumber: offset + 1,
      }))
    : queueTrackList.map((track, offset) => ({
        track,
        realIndex: offset,
        upNextNumber: offset + 1,
      })),
);

const previousTracks = $derived(
  currentIndex > 0
    ? queueTrackList.slice(0, currentIndex).map((track, realIndex) => ({
        track,
        realIndex,
      }))
    : [],
);

const audioFile = $derived($player?.audioFile);
const audioTags = $derived(audioFile?.tags);
const pathFile = $derived($player?.pathFile ?? currentQueueTrack?.path ?? null);
const hasTrack = $derived(!!(pathFile || currentQueueTrack));
const isPlaying = $derived($player?.status === "playing");
const enAttente = $derived(isPlaying && !!$player?.isPreparing);
const rawDuration = $derived($player?.duration || currentQueueTrack?.duration || 0);
const duration = $derived(Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0);
const rawJsPosition = $derived($player?.jsPosition ?? 0);
const jsPosition = $derived(Number.isFinite(rawJsPosition) && rawJsPosition >= 0 ? rawJsPosition : 0);
const jsPositionPercent = $derived(duration > 0 ? Math.min(100, Math.max(0, (jsPosition / duration) * 100)) : 0);
const episode = $derived(audioTags?.media_type === "podcast");
const listeChapitres = $derived(episode ? $chapters.list : []);

const trackTitle = $derived(
  currentQueueTrack?.title
    ? currentQueueTrack.title
    : displayTitle(audioTags?.title, pathFile, $t("common.unknown_title")),
);
const trackArtist = $derived(
  audioTags?.artist ?? currentQueueTrack?.artist ?? $t("common.unknown_artist"),
);
const trackAlbum = $derived(audioTags?.album ?? "");
const trackYear = $derived(audioTags?.year ?? "");

const nombre = $derived(new Intl.NumberFormat($currentLocale, { maximumFractionDigits: 1 }));
const khz = (hz: number) => `${nombre.format(hz / 1000)} kHz`;
const formatBadge = $derived(
  !audioFile
    ? null
    : isDsdFormat(audioFile.audio_format)
      ? dsdLabel(audioFile.sample_rate)
      : audioFile.audio_format?.toUpperCase() ?? null,
);
const specSummary = $derived.by(() => {
  if (!audioFile) return null;
  const parts: string[] = [];
  if (formatBadge) parts.push(formatBadge);
  if (audioFile.bits_per_sample && !isDsdFormat(audioFile.audio_format)) {
    parts.push(`${audioFile.bits_per_sample}-bit`);
  }
  if (audioFile.sample_rate) {
    parts.push(isDsdFormat(audioFile.audio_format) ? formatDsdRate(audioFile.sample_rate) : khz(audioFile.sample_rate));
  }
  return parts.join(" · ");
});

const debitTaille = $derived(
  [
    audioFile?.bitrate ? formatBitrate(audioFile.bitrate) : null,
    audioFile?.file_size
      ? $t("player.size_mb").replace("{n}", String(Math.round(audioFile.file_size / 1024 / 1024)))
      : null,
  ]
    .filter(Boolean)
    .join(" · "),
);

const surWindows = detectOS() === "windows";
const wasapiConfigured = $derived($settingsStore.wasapi_exclusive === "true");
const modeChaine = $derived(pipelineMode($playbackPipelineStore, $volume));
const chaine = $derived(modeChaine ? CHAINE[modeChaine] : null);
const nomSortie = $derived.by(() => {
  const brut = $playbackPipelineStore?.device_name;
  const d = $audioDevicesStore.devices.find((x) =>
    brut ? x.name === brut || x.displayName === brut : x.displayName === $audioDevicesStore.activeDisplayName,
  );
  return d ? describeOutput(d).nom : brut ? describeOutput({ name: brut }).nom : null;
});

const repetitions = ["off", "one", "all"] as const;
const libelleRepetition = $derived(
  $queueState.repeatMode === "one"
    ? $t("player.repeat_one")
    : $queueState.repeatMode === "all"
      ? $t("player.repeat_all")
      : $t("player.repeat_off"),
);

// ─── Artwork resolution (sharp foreground + static blurred ambient backdrop) ───
const embeddedCover = $derived(audioTags?.attached_images?.[0]?.image_src ?? null);
const sharpCoverPath = $derived(currentQueueTrack?.cover ?? embeddedCover ?? "/images/no-cd.png");

let bgCoverSrc = $state<string | null>(null);
let bgCoverChemin = $state<string | null>(null);

$effect(() => {
  const queueCover = currentQueueTrack?.cover;
  const embedded = embeddedCover;

  bgCoverChemin = null;

  if (queueCover && queueCover !== "/images/no-cd.png" && !queueCover.startsWith("data:") && !queueCover.startsWith("http") && !queueCover.startsWith("blob:")) {
    bgCoverChemin = queueCover;
    bgCoverSrc = null;
    return;
  }

  if (queueCover && (queueCover.startsWith("http") || queueCover.startsWith("data:"))) {
    bgCoverSrc = queueCover;
    return;
  }

  if (embedded && embedded !== "/images/no-cd.png") {
    if (embedded.startsWith("data:") || embedded.startsWith("http")) {
      bgCoverSrc = embedded;
    } else {
      let alive = true;
      resolveCoverSrc(embedded, "2x").then((url) => {
        if (alive) bgCoverSrc = url;
      });
      return () => {
        alive = false;
      };
    }
    return;
  }

  bgCoverSrc = null;
});

function handleSeek(percent: number) {
  if (duration) playerService.seekTo((percent / 100) * duration);
}

function handlePlayQueueIndex(index: number) {
  if (index === currentIndex) {
    playerService.handleTogglePlay();
    return;
  }
  queueState.setCurrentIndex(index);
}

// ─── Lyrics tab state ───
let lyricsStatus = $state<LyricsStatus>("idle");
let lyrics = $state<Lyrics | null>(null);
let lyricsError = $state<string | null>(null);
let isRefreshing = $state(false);
let syncedLines = $state<LrcLine[]>([]);
let lyricsScrollEl = $state<HTMLDivElement | null>(null);
let lineRefs: Record<number, HTMLElement> = {};
let lastScrolledIndex = -1;

const currentMs = $derived(($player?.jsPosition ?? 0) * 1000);
const activeLineIndex = $derived(
  syncedLines.length > 0 ? findActiveLineIndex(syncedLines, currentMs) : -1,
);

$effect(() => {
  if (!$nowPlayingOpened || $nowPlayingTab !== "lyrics") return;
  if (!pathFile) {
    lyricsStatus = "idle";
    lyrics = null;
    syncedLines = [];
    return;
  }
  fetchLyrics(pathFile);
});

async function fetchLyrics(path: string) {
  lyricsStatus = "loading";
  lyricsError = null;
  lyrics = null;
  syncedLines = [];
  lastScrolledIndex = -1;
  try {
    const result = await getLyrics(path);
    if (path !== pathFile) return;
    applyLyrics(result);
  } catch (e) {
    if (path !== pathFile) return;
    lyricsStatus = "error";
    lyricsError = String(e ?? $t("lyrics.unknown_error"));
  }
}

async function handleRefreshLyrics() {
  if (!pathFile || isRefreshing) return;
  isRefreshing = true;
  lyricsError = null;
  const path = pathFile;
  try {
    const result = await refreshLyrics(path);
    if (path !== pathFile) return;
    applyLyrics(result);
  } catch (e) {
    lyricsStatus = "error";
    lyricsError = String(e ?? $t("lyrics.unknown_error"));
  } finally {
    isRefreshing = false;
  }
}

function applyLyrics(result: Lyrics | null) {
  lyrics = result;
  if (!result || result.source === "none" || (!result.plain && !result.synced)) {
    lyricsStatus = "empty";
    return;
  }
  if (result.synced) {
    syncedLines = parseLrc(result.synced);
  }
  lyricsStatus = "ready";
}

$effect(() => {
  const idx = activeLineIndex;
  if ($nowPlayingTab !== "lyrics" || lyricsStatus !== "ready" || syncedLines.length === 0 || idx < 0) return;
  if (!lyricsScrollEl) return;

  const el = lineRefs[idx];
  if (!el) {
    lastScrolledIndex = idx;
    return;
  }

  const isSeek = Math.abs(idx - lastScrolledIndex) > 3 || lastScrolledIndex === -1;
  lastScrolledIndex = idx;

  el.scrollIntoView({
    behavior: isSeek ? "instant" : "smooth",
    block: "center",
  });
});

function handleSeekToLine(timeMs: number) {
  playerService.seekTo(timeMs / 1000);
}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if panelRendered}
  <div
    class="sonora-immersive absolute inset-0 z-20 flex flex-col overflow-hidden"
    class:sonora-immersive-open={openTransition}
    role="region"
    aria-label="Now Playing and Queue"
  >
    <!-- Static ambient artwork backdrop behind Obsidian canvas (zero idle animation) -->
    <div class="sonora-immersive-backdrop absolute inset-0 -z-10 overflow-hidden pointer-events-none">
      {#if bgCoverChemin}
        <BlurredCover
          path={bgCoverChemin}
          saturation={1.65}
          flou={6}
          rayon={64}
          class="sonora-immersive-backdrop-img w-full h-full object-cover scale-115"
        />
      {:else if bgCoverSrc}
        <img
          src={bgCoverSrc}
          alt=""
          class="sonora-immersive-backdrop-img w-full h-full object-cover scale-115"
        />
      {:else}
        <div class="sonora-immersive-fallback-glow w-full h-full"></div>
      {/if}
      <div class="sonora-immersive-scrim absolute inset-0"></div>
    </div>

    <!-- Main two-column immersive workspace stage -->
    <div class="relative z-10 flex-1 min-h-0 px-6 md:px-10 py-6 md:py-8 grid grid-cols-1 lg:grid-cols-[minmax(320px,0.92fr)_minmax(380px,1.08fr)] gap-6 lg:gap-10 max-w-[1440px] w-full mx-auto items-center">
      <!-- ═══ LEFT PANE : Sharp Album Artwork & Liquid Glass Controls ═══ -->
      <section class="flex flex-col items-center justify-center min-w-0 w-full max-w-[440px] mx-auto">
        <!-- Sharp full-color album artwork (zero frosted glass over art, subtle 1px inner rim & restrained 3D tilt) -->
        <div class="sonora-stage-art sonora-art-tilt relative w-full max-w-[330px] xl:max-w-[360px] aspect-square rounded-[20px] overflow-hidden bg-(--np-art-bg) shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_28px_64px_rgba(0,0,0,0.62)]">
          <CoverImg
            path={sharpCoverPath}
            alt={trackTitle}
            class="w-full h-full object-cover"
          />
          <div class="sonora-art-specular pointer-events-none absolute inset-0 rounded-[20px]"></div>
          <div class="pointer-events-none absolute inset-0 rounded-[20px] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.10)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.10)]"></div>
        </div>

        <div class="sonora-stage-meta w-full flex flex-col items-center">
          <!-- Editorial Title & Metadata -->
          <div class="w-full mt-6 text-center px-2">
            <h2 class="font-display text-[24px] md:text-[27px] font-semibold leading-tight tracking-[-0.02em] text-(--np-tx) truncate" title={trackTitle}>
              {hasTrack ? trackTitle : $t("player.no_track")}
            </h2>
            <p class="mt-1.5 text-[14px] font-medium text-(--np-tx2) truncate">
              {hasTrack ? trackArtist : "—"}
              {#if trackAlbum}
                <span class="text-(--np-mu)"> · {trackAlbum}</span>
              {/if}
              {#if trackYear}
                <span class="text-(--np-mu) tabular-nums"> ({trackYear})</span>
              {/if}
            </p>
          </div>

          <!-- Seek bar + Tabular timestamps -->
          <div class="w-full mt-5 px-1">
            <PlayerProgressBar
              variant="immersive"
              position={jsPositionPercent}
              marks={duration ? listeChapitres.map((c) => (c.start / duration) * 100) : []}
              onseek={handleSeek}
            />
            <div class="mt-1.5 flex items-center justify-between text-[12px] font-medium tabular-nums text-(--np-mu)">
              <span>{minutesSeconds(jsPosition)}</span>
              <span>{minutesSeconds(duration)}</span>
            </div>
          </div>

          <!-- Liquid Glass Transport Cluster -->
          <div class="mt-4 flex items-center justify-center gap-2.5">
            <button
              type="button"
              class="sonora-immersive-icon-btn w-10 h-10 rounded-full flex items-center justify-center cursor-pointer {$queueState.isShuffled ? 'text-(--np-accent-tx) is-active' : 'text-(--np-tx2)'}"
              title={$t("player.shuffle")}
              aria-label={$t("player.shuffle")}
              aria-pressed={$queueState.isShuffled}
              onclick={() => queueState.setIsShuffled(!$queueState.isShuffled)}
            >
              <Icon icon="material-symbols-light:shuffle-rounded" width={21} />
            </button>

            <button
              type="button"
              class="sonora-immersive-icon-btn w-11 h-11 rounded-full flex items-center justify-center cursor-pointer text-(--np-tx)"
              title={$t("player.prev")}
              aria-label={$t("player.prev")}
              onclick={() => playerService.prevTrack()}
            >
              <Icon icon="material-symbols-light:skip-previous-rounded" width={30} />
            </button>

            <button
              type="button"
              class="sonora-immersive-play relative w-14 h-14 mx-1.5 rounded-full flex items-center justify-center cursor-pointer"
              title={enAttente ? $t("player.preparing") : isPlaying ? $t("player.pause") : $t("player.play")}
              aria-label={isPlaying ? $t("player.pause") : $t("player.play")}
              aria-busy={enAttente}
              onclick={() => playerService.handleTogglePlay()}
            >
              <Icon
                icon={isPlaying ? "material-symbols-light:pause-rounded" : "material-symbols-light:play-arrow-rounded"}
                width={34}
              />
              <LoadingRing actif={enAttente} />
            </button>

            <button
              type="button"
              class="sonora-immersive-icon-btn w-11 h-11 rounded-full flex items-center justify-center cursor-pointer text-(--np-tx)"
              title={$t("player.next")}
              aria-label={$t("player.next")}
              onclick={() => playerService.nextTrack()}
            >
              <Icon icon="material-symbols-light:skip-next-rounded" width={30} />
            </button>

            <button
              type="button"
              class="sonora-immersive-icon-btn w-10 h-10 rounded-full flex items-center justify-center cursor-pointer {$queueState.repeatMode !== 'off' ? 'text-(--np-accent-tx) is-active' : 'text-(--np-tx2)'}"
              title={libelleRepetition}
              aria-label={libelleRepetition}
              onclick={() =>
                queueState.setRepeatMode(
                  repetitions[(repetitions.indexOf($queueState.repeatMode) + 1) % 3],
                )
              }
            >
              <Icon
                icon={$queueState.repeatMode === "one" ? "material-symbols-light:repeat-one-rounded" : "material-symbols-light:repeat-rounded"}
                width={21}
              />
            </button>

            {#if hasTrack && pathFile && !episode}
              {@const aime = $liked.paths.has(pathFile)}
              <button
                type="button"
                class="sonora-immersive-icon-btn w-10 h-10 rounded-full flex items-center justify-center cursor-pointer {aime ? 'text-rose-600 dark:text-[#DCA8B4] is-active' : 'text-(--np-tx2)'}"
                title={$t("player.like")}
                aria-label={$t("player.like")}
                aria-pressed={aime}
                onclick={() => pathFile && liked.toggle(pathFile)}
              >
                <Icon
                  icon={aime ? "material-symbols-light:favorite-rounded" : "material-symbols-light:favorite-outline-rounded"}
                  width={21}
                />
              </button>
            {/if}
          </div>

          <!-- Technical audiophile strip subtly anchored below transport controls -->
          {#if specSummary || debitTaille || chaine || nomSortie}
            <div class="mt-4 flex flex-wrap items-center justify-center gap-1.5">
              {#if specSummary}
                <span class="sonora-immersive-chip inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-medium tabular-nums text-(--np-tx)">
                  <span class="w-1.5 h-1.5 rounded-full bg-(--acc-600,#A88450) dark:bg-(--acc-500,#D6BE96)"></span>
                  <span>{specSummary}</span>
                  {#if debitTaille}
                    <span class="text-(--np-mu)">·</span>
                    <span class="text-(--np-tx2)">{debitTaille}</span>
                  {/if}
                </span>
              {/if}
              {#if chaine && !$networkPlayerStore.selected}
                <span class="sonora-immersive-chip inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-(--np-accent-tx)">
                  <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                  <span>{$t(chaine.cle)}</span>
                </span>
              {/if}
              {#if surWindows && wasapiConfigured && !$playbackPipelineStore?.repli && !$networkPlayerStore.selected}
                <span class="sonora-immersive-chip inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-emerald-700 dark:text-[#A4C8B4]">
                  <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                  <span>WASAPI</span>
                </span>
              {/if}
              {#if $networkPlayerStore.selected}
                <span class="sonora-immersive-chip inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-(--np-tx2) max-w-48">
                  <Icon icon="lucide:radio" width={12} class="shrink-0" />
                  <span class="truncate">{$networkPlayerStore.selected.name}</span>
                </span>
              {:else if nomSortie}
                <span class="sonora-immersive-chip inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-(--np-tx2) max-w-48">
                  <Icon icon="material-symbols-light:speaker-outline-rounded" width={13} class="shrink-0" />
                  <span class="truncate">{nomSortie}</span>
                </span>
              {/if}
            </div>
          {/if}
        </div>
      </section>

      <!-- ═══ RIGHT PANE : Detached Liquid Glass Queue / Lyrics Card ═══ -->
      <section class="sonora-immersive-panel sonora-stage-panel flex flex-col h-[52vh] lg:h-[min(76vh,700px)] min-h-[340px] w-full overflow-hidden">
        <!-- Card Header: Capsule Tab Switcher + Contextual Actions -->
        <div class="flex items-center justify-between gap-3 px-5 pt-4 pb-3.5 border-b border-(--np-divider) shrink-0">
          <!-- Liquid Glass Queue | Lyrics capsule with gliding pill -->
          <div
            class="sonora-tab-capsule relative grid grid-cols-2 p-1 rounded-full"
            role="tablist"
            aria-label="Queue or Lyrics"
          >
            <span
              class="sonora-tab-indicator absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full pointer-events-none"
              style:transform={$nowPlayingTab === "lyrics" ? "translateX(100%)" : "translateX(0%)"}
            ></span>

            <button
              type="button"
              role="tab"
              aria-selected={$nowPlayingTab === "queue"}
              onclick={() => setNowPlayingTab("queue")}
              class="relative z-10 flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-full text-[13px] font-medium cursor-pointer transition-colors duration-180
                     {$nowPlayingTab === 'queue' ? 'text-(--np-tx)' : 'text-(--np-mu) hover:text-(--np-tx)'}"
            >
              <Icon icon="lucide:list-music" width={14} />
              <span>{$t("player.queue")}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={$nowPlayingTab === "lyrics"}
              onclick={() => setNowPlayingTab("lyrics")}
              class="relative z-10 flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-full text-[13px] font-medium cursor-pointer transition-colors duration-180
                     {$nowPlayingTab === 'lyrics' ? 'text-(--np-tx)' : 'text-(--np-mu) hover:text-(--np-tx)'}"
            >
              <Icon icon="lucide:mic-vocal" width={14} />
              <span>{$t("player.lyrics")}</span>
            </button>
          </div>

          <!-- Contextual controls -->
          <div class="flex items-center gap-2 shrink-0">
            {#if $nowPlayingTab === "queue"}
              <span class="text-[12px] font-medium tabular-nums text-(--np-mu)">
                {upcomingTracks.length} up next
              </span>
              {#if upcomingTracks.length > 0}
                <button
                  type="button"
                  onclick={() => queueState.clearUpcoming()}
                  class="px-3 py-1.5 rounded-full text-[12px] font-medium text-(--np-tx2) hover:text-(--np-tx) hover:bg-(--np-row-hover) cursor-pointer transition-colors"
                >
                  Clear
                </button>
              {/if}
            {:else}
              {#if lyricsStatus === "ready" && syncedLines.length > 0}
                <span class="px-2.5 py-1 rounded-full text-[11px] font-medium bg-(--acc-500)/18 text-(--np-accent-tx) border border-(--acc-500)/30">
                  {$t("lyrics.synced")}
                </span>
              {/if}
              {#if lyricsStatus === "ready" || lyricsStatus === "empty"}
                <button
                  type="button"
                  onclick={handleRefreshLyrics}
                  disabled={isRefreshing}
                  aria-label={$t("lyrics.search_again")}
                  title={$t("lyrics.search_again")}
                  class="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer text-(--np-tx2) hover:text-(--np-tx) hover:bg-(--np-row-hover) transition-colors"
                >
                  <Icon icon="lucide:refresh-cw" width={14} class={isRefreshing ? "animate-spin" : ""} />
                </button>
              {/if}
            {/if}
          </div>
        </div>

        <!-- Tab Body (crossfades on switch) -->
        {#key $nowPlayingTab}
          <div class="sonora-tab-content flex-1 min-h-0 flex flex-col">
            {#if $nowPlayingTab === "queue"}
              <div class="sonora-queue-scroll flex-1 overflow-y-auto scrollbar-app px-3 pt-3 pb-[14px] space-y-1">
                {#if queueTrackList.length === 0}
                  <div class="flex flex-col items-center justify-center h-full text-center px-6">
                    <div class="w-12 h-12 rounded-2xl bg-(--np-capsule-bg) flex items-center justify-center mb-3 border border-(--np-capsule-bd)">
                      <Icon icon="lucide:list-music" width={22} class="text-(--np-mu)" />
                    </div>
                    <p class="text-[14px] font-medium text-(--np-tx)">{$t("queue.empty")}</p>
                    <p class="mt-1 text-[12.5px] text-(--np-mu)">Select an album or track to build your listening queue.</p>
                  </div>
                {:else}
                  <!-- Active Track Snapshot Card -->
                  {#if currentQueueTrack}
                    <div class="px-2 pt-1 pb-2.5">
                      <div class="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-(--np-eyebrow) mb-2 px-1">
                        <span class="w-1.5 h-1.5 rounded-full bg-(--acc-600,#A88450) dark:bg-(--acc-500,#D6BE96) shadow-[0_0_8px_rgba(214,190,150,0.8)]"></span>
                        <span>Playing Now</span>
                      </div>
                      <div class="sonora-playing-now-card relative flex items-center gap-3 p-2.5 pl-3.5 rounded-[14px] overflow-hidden">
                        <span class="sonora-playing-now-bar absolute left-1.5 top-2.5 bottom-2.5 w-0.75 rounded-full" aria-hidden="true"></span>
                        <div class="w-10.5 h-10.5 shrink-0 rounded-[9px] overflow-hidden bg-(--np-art-bg) shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]">
                          <CoverImg path={currentQueueTrack.cover ?? "/images/no-cd.png"} alt={currentQueueTrack.title} class="w-full h-full object-cover" />
                        </div>
                        <div class="min-w-0 flex-1">
                          <div class="text-[13.5px] font-semibold text-(--np-tx) truncate">{currentQueueTrack.title}</div>
                          <div class="text-[12px] text-(--np-tx2) truncate">{currentQueueTrack.artist ?? $t("common.unknown_artist")}</div>
                        </div>
                        <span class="text-[12px] font-medium tabular-nums text-(--np-accent-tx) pr-1">
                          {currentQueueTrack.duration ? formatTime(currentQueueTrack.duration) : "--:--"}
                        </span>
                      </div>
                    </div>

                    <!-- Refined Tapered Hairline Divider -->
                    <div class="px-2 py-1">
                      <div class="sonora-queue-divider h-px w-full"></div>
                    </div>
                  {/if}

                  <!-- Up Next Tracks -->
                  <div class="px-2 pt-2.5">
                    <div class="flex items-center justify-between px-1 mb-2">
                      <span class="text-[11px] font-semibold uppercase tracking-[0.08em] text-(--np-eyebrow)">
                        Up Next
                      </span>
                    </div>

                    {#if upcomingTracks.length === 0}
                      <div class="px-3 py-6 text-center text-[13px] text-(--np-mu)">
                        End of queue reached.
                      </div>
                    {:else}
                      <div class="space-y-1">
                        {#each upcomingTracks as item (item.track.queueId)}
                          <div class="sonora-queue-row group flex items-center gap-3 p-2 rounded-[14px]">
                            <button
                              type="button"
                              onclick={() => handlePlayQueueIndex(item.realIndex)}
                              class="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <span class="w-5 text-center text-[12px] font-medium tabular-nums text-(--np-mu) group-hover:text-(--np-accent-tx)">
                                {item.upNextNumber}
                              </span>
                              <div class="w-10 h-10 shrink-0 rounded-[9px] overflow-hidden bg-(--np-art-bg) ring-1 ring-black/8 dark:ring-white/10">
                                <CoverImg path={item.track.cover ?? "/images/no-cd.png"} alt={item.track.title} class="w-full h-full object-cover" />
                              </div>
                              <div class="min-w-0 flex-1">
                                <div class="text-[13.5px] font-medium text-(--np-tx) truncate">
                                  {item.track.title}
                                </div>
                                <div class="text-[12px] text-(--np-mu) truncate">
                                  {item.track.artist ?? $t("common.unknown_artist")}
                                </div>
                              </div>
                            </button>

                            <span class="text-[12px] font-medium tabular-nums text-(--np-mu) shrink-0">
                              {item.track.duration ? formatTime(item.track.duration) : "--:--"}
                            </span>

                            <button
                              type="button"
                              onclick={() => queueState.removeTrack(item.track.queueId)}
                              aria-label={$t("common.delete")}
                              title={$t("common.delete")}
                              class="w-7 h-7 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 text-(--np-mu) hover:text-(--np-tx) hover:bg-(--np-row-hover) cursor-pointer transition-opacity"
                            >
                              <Icon icon="lucide:x" width={14} />
                            </button>
                          </div>
                        {/each}
                      </div>
                    {/if}
                  </div>

                  <!-- Previously Played (if any) -->
                  {#if previousTracks.length > 0}
                    <div class="px-2 pt-3 pb-2">
                      <div class="text-[11px] font-semibold uppercase tracking-[0.08em] text-(--np-mu) px-1 mb-1.5">
                        Previously Played
                      </div>
                      <div class="space-y-1 opacity-75 hover:opacity-100 transition-opacity">
                        {#each previousTracks as item (item.track.queueId)}
                          <button
                            type="button"
                            onclick={() => handlePlayQueueIndex(item.realIndex)}
                            class="sonora-queue-row w-full flex items-center gap-3 p-2 rounded-[14px] text-left cursor-pointer"
                          >
                            <div class="w-9 h-9 shrink-0 rounded-[8px] overflow-hidden bg-(--np-art-bg) ring-1 ring-black/8 dark:ring-white/10">
                              <CoverImg path={item.track.cover ?? "/images/no-cd.png"} alt={item.track.title} class="w-full h-full object-cover" />
                            </div>
                            <div class="min-w-0 flex-1">
                              <div class="text-[13px] font-medium text-(--np-tx) truncate">{item.track.title}</div>
                              <div class="text-[11.5px] text-(--np-mu) truncate">{item.track.artist ?? $t("common.unknown_artist")}</div>
                            </div>
                            <span class="text-[12px] font-medium tabular-nums text-(--np-mu)">
                              {item.track.duration ? formatTime(item.track.duration) : "--:--"}
                            </span>
                          </button>
                        {/each}
                      </div>
                    </div>
                  {/if}
                {/if}
              </div>
            {:else}
              <!-- Lyrics View -->
              <div
                class="flex-1 overflow-y-auto scrollbar-app px-6 py-4"
                bind:this={lyricsScrollEl}
              >
                {#if !pathFile || lyricsStatus === "idle"}
                  <div class="flex flex-col items-center justify-center h-full text-center">
                    <Icon icon="lucide:music" width={34} class="text-(--np-mu) opacity-50 mb-3" />
                    <p class="text-[14px] text-(--np-mu)">{$t("lyrics.no_track")}</p>
                  </div>
                {:else if lyricsStatus === "loading"}
                  <div class="flex flex-col items-center justify-center h-full text-center">
                    <div class="w-11 h-11 rounded-full bg-(--np-capsule-bg) flex items-center justify-center mb-3">
                      <Icon icon="lucide:loader-2" width={19} class="animate-spin text-(--np-tx)" />
                    </div>
                    <p class="text-[14px] text-(--np-tx) font-medium">{$t("lyrics.searching")}</p>
                    <p class="text-[12px] text-(--np-mu) mt-1">{$t("lyrics.searching_desc")}</p>
                  </div>
                {:else if lyricsStatus === "error"}
                  <div class="flex flex-col items-center justify-center h-full text-center px-4">
                    <Icon icon="lucide:wifi-off" width={22} class="text-rose-500 dark:text-[#DCA8B4] mb-3" />
                    <p class="text-[14px] font-medium text-(--np-tx) mb-1">{$t("lyrics.offline")}</p>
                    <p class="text-[12px] text-(--np-mu) mb-4">{lyricsError}</p>
                    <button
                      type="button"
                      onclick={() => pathFile && fetchLyrics(pathFile)}
                      class="px-4 py-1.5 rounded-full text-[12.5px] font-medium bg-(--np-capsule-bg) text-(--np-tx) hover:bg-(--np-row-hover) border border-(--np-capsule-bd) cursor-pointer"
                    >
                      {$t("common.retry")}
                    </button>
                  </div>
                {:else if lyricsStatus === "empty"}
                  <div class="flex flex-col items-center justify-center h-full text-center px-4">
                    <Icon icon="lucide:file-x" width={22} class="text-(--np-mu) mb-3" />
                    <p class="text-[14px] font-medium text-(--np-tx) mb-1">{$t("lyrics.empty")}</p>
                    <p class="text-[12px] text-(--np-mu) mb-4 max-w-65">{$t("lyrics.empty_desc")}</p>
                    <button
                      type="button"
                      onclick={handleRefreshLyrics}
                      class="px-4 py-1.5 rounded-full text-[12.5px] font-medium bg-(--np-capsule-bg) text-(--np-tx) hover:bg-(--np-row-hover) border border-(--np-capsule-bd) cursor-pointer"
                    >
                      {$t("lyrics.search_again")}
                    </button>
                  </div>
                {:else if syncedLines.length > 0}
                  <div class="flex flex-col gap-1.5 py-6">
                    {#each syncedLines as line, i (i)}
                      <button
                        type="button"
                        bind:this={lineRefs[i]}
                        onclick={() => handleSeekToLine(line.timeMs)}
                        class:lyric-active={i === activeLineIndex}
                        class:lyric-past={i < activeLineIndex}
                        class:lyric-future={i > activeLineIndex}
                        class="lyric-line block w-full text-left cursor-pointer px-3 py-2.5 rounded-[14px]
                               font-display text-[26px] md:text-[30px] leading-[1.2] font-bold tracking-[-0.02em]
                               transition-all duration-300 ease-out hover:bg-(--np-row-hover)"
                      >
                        {line.text || "♪"}
                      </button>
                    {/each}
                    <div class="h-32"></div>
                  </div>
                {:else if lyrics?.plain}
                  <div class="text-[17px] leading-relaxed font-medium text-(--np-tx) opacity-85 whitespace-pre-line py-6">
                    {lyrics.plain}
                  </div>
                {/if}
                {#if lyricsStatus === "ready" && lyrics?.source}
                  <div class="mt-2 pt-3 border-t border-(--np-divider) text-[11.5px] text-(--np-mu)">
                    {SOURCES[lyrics.source] ? $t(SOURCES[lyrics.source]) : lyrics.source}
                  </div>
                {/if}
              </div>
            {/if}
          </div>
        {/key}
      </section>
    </div>
  </div>
{/if}
