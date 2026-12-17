<script lang="ts">
import Icon from "@iconify/svelte";
import { goto } from "$app/navigation";
import { t, currentLocale } from "#lib/i18n";
import { recent } from "#lib/stores/recent/recent.store";
import { lecture } from "#lib/stores/player/playback.store";
import { liked } from "#lib/stores/playlist/like.store";
import { handlePlayTrack } from "#lib/actions/player/PlayerAction";
import { handleRemoveRecentItem } from "#lib/actions/recent/RecentAction";
import { toQueue } from "#lib/mapper/queue/mapQueueTrack";
import { mapRecentFile } from "#lib/mapper/recent/mapRecentFile";
import { locate, trackLink, artistLink, albumLink, fileDeLAlbum, type TrackLocation } from "#lib/helper/library/trackLocation";
import { groupByAlbum } from "#lib/helper/recent/groupByAlbum";
import { ilYA } from "#lib/helper/tools/dateTools";
import { displayTitle, readableArtists } from "#lib/helper/tools/stringTools";
import CoverImg from "#lib/components/ui/image/CoverImg.svelte";
import BlurredCover from "#lib/components/ui/image/BlurredCover.svelte";
import TrackContextMenu from "#lib/components/ui/contextmenu/TrackContextMenu.svelte";
import type { RecentFileListView } from "#lib/types/ui/recent/RecentFileListView";

// Le hero montre déjà le morceau chargé (ou le dernier écouté) : on part du suivant.
const cheminCourant = $derived($lecture.path);
const historique = $derived.by(() => {
  const exclu = cheminCourant ?? $recent[0]?.path;
  return $recent.filter((r) => r.path !== exclu);
});

const vedette = $derived(historique[0] ?? null);
// Le premier album est celui de la vedette : la bande commence au suivant.
const bande = $derived(groupByAlbum(historique).slice(1, 6));

let lieux = $state(new Map<string, TrackLocation | null>());
$effect(() => {
  const chemins = [vedette?.path, ...bande.map((a) => a.pistes[0].path)].filter(Boolean) as string[];
  let perime = false;
  locate(chemins).then((m) => { if (!perime) lieux = m; });
  return () => { perime = true; };
});

let occupe = $state<string | null>(null);

/** Joue dans son album quand il est en bibliothèque, sinon dans l'historique. */
async function play(cle: string, path: string, depuisLeDebut = false) {
  if (occupe) return;
  occupe = cle;
  try {
    const file = await fileDeLAlbum(path);
    if (depuisLeDebut && file?.length) await handlePlayTrack(file[0].path, file);
    else await handlePlayTrack(path, file ?? toQueue(historique));
  } finally {
    occupe = null;
  }
}

// Les cartes au-delà du nombre de colonnes restent cachées.
const visibilite = ['flex', 'flex', 'flex', 'hidden @6xl:flex', 'hidden @7xl:flex'];

// Avec pochette, la carte prend le fond du hero (pochette floutée) : sombre, texte clair.
const STYLES = {
  fond: {
    carte: "bg-[#14161A] border-white/10",
    titre: "text-[#F1F0EC]", sous: "text-[#A7B7C9]", survol: "hover:text-white", surtitre: "text-(--acc-400)",
    boutonFond: "bg-white/10 hover:bg-white/16", boutonTexte: "text-[#F1F0EC]",
  },
  uni: {
    carte: "bg-neutral-50 border-neutral-200 dark:bg-[#14161A] dark:border-white/8",
    titre: "text-neutral-900 dark:text-[#F1F0EC]", sous: "text-neutral-500 dark:text-[#858A94]",
    survol: "hover:text-neutral-900 dark:hover:text-white", surtitre: "text-accent-700 dark:text-(--acc-400)",
    boutonFond: "bg-neutral-900/6 hover:bg-neutral-900/10 dark:bg-white/8 dark:hover:bg-white/14",
    boutonTexte: "text-neutral-900 dark:text-[#F1F0EC]",
  },
};

const trackCount = (n: number) => n === 1 ? $t('home.track_one') : $t('home.tracks_n').replace('{n}', String(n));

let menu = $state<{ x: number; y: number; track: RecentFileListView } | null>(null);

function openMenu(e: MouseEvent, track: RecentFileListView) {
  e.preventDefault();
  menu = { x: e.clientX, y: e.clientY, track };
}
</script>

{#snippet lien(texte: string | null | undefined, vers: string | null, classes: string, survol: string)}
  {#if texte}
    {#if vers}
      <a href={vers} class="{classes} {survol} hover:underline">{texte}</a>
    {:else}
      <span class={classes}>{texte}</span>
    {/if}
  {/if}
{/snippet}

{#if vedette}
{@const titre = vedette.title ?? displayTitle(null, vedette.path, $t('common.unknown_title'))}
{@const lieu = lieux.get(vedette.path) ?? null}
{@const aime = $liked.paths.has(vedette.path)}
{@const c = vedette.thumbnail_path ? STYLES.fond : STYLES.uni}
<section id="recemment-joues" class="scroll-mt-6 flex flex-col gap-5">
  <div class="flex items-baseline justify-between gap-4">
    <h2 class="text-[22px] font-bold tracking-tight text-neutral-900 dark:text-[#F1F0EC]">{$t('home.recently_played')}</h2>
    <div class="flex items-center gap-5 shrink-0">
      <button type="button" onclick={() => recent.clearRecent()}
              class="text-sm text-neutral-500 dark:text-[#858A94] hover:text-neutral-800 dark:hover:text-[#F1F0EC] cursor-pointer transition-colors">
        {$t('home.clear_history')}
      </button>
      <button type="button" onclick={() => goto('/playlist/recent')}
              class="text-sm font-semibold text-accent-700 dark:text-(--acc-400) hover:underline cursor-pointer">
        {$t('home.see_all')}
      </button>
    </div>
  </div>

  <div class="grid grid-cols-1 @3xl:grid-cols-[340px_minmax(0,1fr)] @6xl:grid-cols-[400px_minmax(0,1fr)] gap-7 items-start">

    <!-- Le dernier morceau écouté -->
    <div role="group" oncontextmenu={(e) => openMenu(e, vedette)}
         class="recent-vedette relative overflow-hidden flex flex-col gap-4 p-5 rounded-2xl border min-w-0 {c.carte}">
      {#if vedette.thumbnail_path}
        <div class="absolute inset-0 pointer-events-none" aria-hidden="true">
          <BlurredCover path={vedette.thumbnail_path} saturation={1.8} flou={5} rayon={36}
                         class="w-full h-full object-cover scale-125 opacity-95" />
        </div>
        <div class="vedette-voile absolute inset-0 pointer-events-none" aria-hidden="true"></div>
      {/if}

      <div class="relative flex items-center gap-4.5 min-w-0">
        <button type="button" onclick={() => play('vedette', vedette.path)} aria-label={titre}
                class="group relative w-26 h-26 rounded-[10px] overflow-hidden shrink-0 cursor-pointer
                       bg-neutral-200 dark:bg-[#14161A] shadow-[0_10px_28px_rgba(0,0,0,0.4)]">
          {#if vedette.thumbnail_path}
            <CoverImg path={vedette.thumbnail_path} size="2x" class="w-full h-full object-cover" />
          {:else}
            <span class="w-full h-full flex items-center justify-center">
              <Icon icon="lucide:disc-3" width={32} class="text-neutral-400 dark:text-[#858A94]/65" />
            </span>
          {/if}
          <span class="absolute inset-0 flex items-center justify-center bg-black/40 text-white
                       opacity-0 group-hover:opacity-100 transition-opacity duration-150">
            <Icon icon="mynaui:play-solid" width={30} />
          </span>
        </button>

        <div class="flex flex-col gap-1 min-w-0 flex-1">
          <span class="text-[11.5px] font-bold uppercase tracking-widest truncate {c.surtitre}">
            {$t('home.played_ago').replace('{ago}', ilYA(vedette.last_played_at, $currentLocale, "short"))}
          </span>
          {@render lien(titre, trackLink(lieu),
            `text-[20px] font-bold tracking-[-0.015em] leading-[1.15] line-clamp-2 ${c.titre}`, c.survol)}
          <span class="text-[13.5px] truncate {c.sous}">
            {@render lien(readableArtists(vedette.artist), artistLink(lieu), "", c.survol)}{#if vedette.artist && vedette.album}{" · "}{/if}{@render lien(vedette.album, albumLink(lieu), "", c.survol)}
          </span>
        </div>
      </div>

      <div class="relative flex items-center gap-2.5 min-w-0">
        <button type="button" onclick={() => play('vedette', vedette.path)} disabled={occupe !== null}
                class="h-11 px-5 rounded-full bg-accent-500 hover:bg-accent-400 text-(--rg-on-g) font-bold text-[15px]
                       flex items-center gap-2 shrink-0 whitespace-nowrap cursor-pointer transition-colors
                       disabled:opacity-60 disabled:cursor-wait">
          <Icon icon="mynaui:play-solid" width={18} /> {$t('home.replay')}
        </button>
        {#if albumLink(lieu)}
          <button type="button" onclick={() => play('vedette', vedette.path, true)} disabled={occupe !== null}
                  class="h-11 px-4.5 rounded-full font-semibold text-[15px] min-w-0 cursor-pointer transition-colors
                         disabled:opacity-60 disabled:cursor-wait {c.boutonFond} {c.boutonTexte}">
            <span class="block truncate">{$t('library.play_album')}</span>
          </button>
        {/if}
        <button type="button" onclick={() => liked.toggle(vedette.path)}
                aria-label={$t('home.like')} title={$t('home.like')}
                class="favori shrink-0 w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors
                       {c.boutonFond} {aime ? 'text-pink-500 dark:text-pink-400' : c.boutonTexte}">
          <Icon icon={aime ? "mynaui:heart-solid" : "mynaui:heart"} width={18} />
        </button>
      </div>
    </div>

    <!-- Les albums écoutés avant -->
    {#if bande.length > 0}
      <!-- Autant d'albums que de colonnes : 3, 4 puis 5 selon la place. -->
      <div class="grid grid-cols-3 @6xl:grid-cols-4 @7xl:grid-cols-5 gap-4" role="list">
        {#each bande as a, i (a.cle)}
          {@const lieuA = lieux.get(a.pistes[0].path) ?? null}
          <div role="listitem"
               class="flex-col gap-2 min-w-0 {visibilite[i] ?? 'flex'}">
            <button type="button" onclick={() => play(a.cle, a.pistes[0].path)}
                    title={$t('home.resume_album')} aria-label="{$t('home.resume_album')} : {a.album}"
                    class="group relative aspect-square rounded-[12px] overflow-hidden cursor-pointer
                           bg-neutral-200 dark:bg-[#14161A] border border-black/6 dark:border-white/8 shadow-[0_8px_24px_rgba(0,0,0,0.28)]
                           transition-transform duration-300 hover:-translate-y-1">
              {#if a.pochette}
                <CoverImg path={a.pochette} size="2x" class="w-full h-full object-cover" />
              {:else}
                <span class="w-full h-full flex items-center justify-center">
                  <Icon icon="lucide:disc-3" width={36} class="text-neutral-400 dark:text-[#858A94]/65" />
                </span>
              {/if}
              <span class="absolute inset-0 flex items-center justify-center bg-black/30
                           opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                <span class="w-12 h-12 rounded-full bg-accent-500 text-(--rg-on-g) flex items-center justify-center
                             shadow-[0_8px_20px_rgba(0,0,0,0.4)]">
                  <Icon icon={occupe === a.cle ? "lucide:loader-circle" : "mynaui:play-solid"} width={22}
                        class={occupe === a.cle ? "animate-spin" : ""} />
                </span>
              </span>
              <span class="absolute right-2 bottom-2 px-2 py-0.75 rounded-[10px] bg-black/70 text-white
                           text-[12px] font-semibold leading-tight">
                {trackCount(a.pistes.length)}
              </span>
            </button>

            <div class="flex flex-col min-w-0 px-0.5">
              {@render lien(a.album, albumLink(lieuA),
                "text-[15px] font-semibold truncate text-neutral-900 dark:text-[#f2f5f3]", STYLES.uni.survol)}
              <span class="text-[13px] truncate text-neutral-500 dark:text-[#9aa39e]">
                {@render lien(a.artiste, artistLink(lieuA), "", STYLES.uni.survol)}{#if a.artiste}{" · "}{/if}{ilYA(a.derniereEcoute, $currentLocale, "short")}
              </span>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</section>
{/if}

{#if menu}
  <!-- « Supprimer » retire de l'historique, pas du disque. -->
  <TrackContextMenu
    track={menu.track}
    x={menu.x}
    y={menu.y}
    showDelete={true}
    deleteLabel={$t('home.remove_from_history')}
    ondelete={() => handleRemoveRecentItem(mapRecentFile(menu!.track))}
    onclose={() => menu = null}
  />
{/if}
