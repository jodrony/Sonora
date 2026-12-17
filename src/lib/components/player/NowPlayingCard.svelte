<script lang="ts">
import Icon from "@iconify/svelte";
import { player } from "#lib/stores/player/player.store";
import { queueState } from "#lib/stores/queue/queueState.store";
import { formatTime } from "#lib/helper/tools/dateTools";
import CoverImg from "#lib/components/ui/image/CoverImg.svelte";
import { t } from "#lib/i18n";

type Variant = "default" | "blur";

let { variant = "default" }: { variant?: Variant } = $props();

let status = $derived($player?.status ?? "idle");
let currentIndex = $derived($queueState.currentIndex);
let currentTrack = $derived($queueState.tracks[currentIndex] ?? null);

// Variantes de style :
//  - "default" → fond blanc/dark neutre (QueuePanel)
//  - "blur"    → semi-transparent sur fond sombre flouté (LyricsPanel)
let cardClasses = $derived(
    variant === "blur"
        ? "sonora-glass-subtle sonora-dark-glass"
        : "bg-white dark:bg-[#17191D] border-black/6 dark:border-white/8 shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_16px_rgba(0,0,0,0.03)] dark:shadow-[0_4px_18px_rgba(0,0,0,0.35)]"
);

let titleClasses = $derived(
    variant === "blur"
        ? "text-[#F1F0EC]"
        : "text-neutral-900 dark:text-[#F1F0EC]"
);

let artistClasses = $derived(
    variant === "blur"
        ? "text-[#F1F0EC]/72"
        : "text-neutral-500 dark:text-[#858A94]"
);

let durationClasses = $derived(
    variant === "blur"
        ? "text-[#858A94]"
        : "text-neutral-400 dark:text-[#858A94]"
);

let pauseIconClasses = $derived(
    variant === "blur"
        ? "text-[#858A94]"
        : "text-neutral-400 dark:text-[#858A94]"
);

let coverShadow = $derived(
    variant === "blur"
        ? "shadow-[0_2px_12px_rgba(0,0,0,0.4)] ring-1 ring-white/10"
        : "shadow-[0_2px_8px_rgba(0,0,0,0.1)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.4)] ring-1 ring-black/4 dark:ring-white/8"
);
</script>

{#if currentTrack}
    <div>
        <!-- Section label -->
        <div class="mb-3 flex items-center gap-2.5">
            <div class="relative flex h-2.5 w-2.5 items-center justify-center">
                <span
                    class="relative inline-flex h-2 w-2 rounded-full bg-accent-500"
                ></span>
            </div>
            <h3 class="text-[11px] font-bold uppercase tracking-[0.15em] text-accent-600 dark:text-accent-400">
                {$t("home.now_playing")}
            </h3>
        </div>

        <!-- Current track card -->
        <div
            class="group relative flex items-center gap-4 rounded-2xl p-3.5 border
                   transition-all duration-200 ease-out
                   {cardClasses}"
        >
            <!-- Cover art (full color, zero glass overlay) -->
            <div
                class="relative h-16 w-16 shrink-0 overflow-hidden rounded-md
                       bg-neutral-100 dark:bg-[#0B0C0E] {coverShadow}"
            >
                <CoverImg
                    path={currentTrack.cover}
                    alt={currentTrack.title}
                    class="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                />
            </div>

            <!-- Track info -->
            <div class="relative min-w-0 flex-1 flex flex-col justify-center gap-0.5">
                <span
                    class="truncate text-[14px] font-bold leading-tight {titleClasses}"
                    title={currentTrack.title}
                >
                    {currentTrack.title}
                </span>
                <span class="truncate text-[12px] font-medium {artistClasses}">
                    {currentTrack.artist ?? "Artiste inconnu"}
                </span>
            </div>

            <!-- Right side: visualizer + duration -->
            <div class="shrink-0 flex flex-col items-end justify-center gap-2.5 pr-1">
                {#if status === "playing"}
                    <div class="flex items-end gap-0.75 h-5">
                        <span class="w-0.75 rounded-full bg-accent-500 animate-[eq-bar-1_0.8s_ease-in-out_infinite]"></span>
                        <span class="w-0.75 rounded-full bg-accent-500 animate-[eq-bar-2_0.6s_ease-in-out_infinite_0.1s]"></span>
                        <span class="w-0.75 rounded-full bg-accent-500 animate-[eq-bar-3_0.7s_ease-in-out_infinite_0.2s]"></span>
                        <span class="w-0.75 rounded-full bg-accent-500/60 animate-[eq-bar-1_0.9s_ease-in-out_infinite_0.15s]"></span>
                    </div>
                {:else if status === "paused"}
                    <Icon icon="mynaui:pause" width="18" height="18" class={pauseIconClasses} />
                {/if}
                <span class="text-[11px] font-semibold tabular-nums {durationClasses}">
                    {formatTime(currentTrack.duration ?? 0)}
                </span>
            </div>
        </div>
    </div>
{/if}
