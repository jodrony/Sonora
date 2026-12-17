<script lang="ts">
import Icon from "@iconify/svelte";
import { resolveCoverSrc, type CoverSize } from "#lib/helper/tools/coverHelper";
import { whenNearViewport } from "#lib/helper/tools/nearViewport";
import FadeImg from "./FadeImg.svelte";
import type { HTMLImgAttributes } from "svelte/elements";

let { path, alt = "", size = 'full', ...rest }: {
    path: string | null | undefined;
    alt?: string;
    size?: CoverSize;
} & Omit<HTMLImgAttributes, "src" | "alt"> = $props();

let src = $state<string | null>(null);
let failed = $state(false);

// La miniature n'est demandée qu'à l'approche de l'écran : une grille de 900 cartes
// lançait 900 demandes au backend d'un coup (et autant de miniatures à fabriquer).
let near = $state(false);
let anchor = $state<HTMLElement | null>(null);
$effect(() => {
    if (near || !anchor) return;
    return whenNearViewport(anchor, () => (near = true));
});

$effect(() => {
    const currentPath = path;
    failed = false;
    if (!currentPath || currentPath === "/images/no-cd.png") {
        src = null;
        return;
    }
    if (!near) return;
    // Pochette changée avant la réponse : l'ancienne ne doit pas s'afficher.
    let vivant = true;
    resolveCoverSrc(currentPath, size).then(url => {
        if (vivant) src = url;
    });
    return () => { vivant = false; };
});
</script>

{#if src && !failed}
    <FadeImg {src} {alt} onfail={() => (failed = true)} {...rest} />
{:else}
    <!-- Même place que l'image à venir : placeholder Graphite propre sans icône cassée. -->
    <span
        bind:this={anchor}
        class="flex items-center justify-center bg-neutral-200/80 dark:bg-[#14161A] text-neutral-400 dark:text-[#858A94]/65 {rest.class ?? ''}"
        aria-hidden="true"
    >
        <Icon icon="lucide:disc-3" width="42%" />
    </span>
{/if}
