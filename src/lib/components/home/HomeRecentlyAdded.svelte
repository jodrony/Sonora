<script lang="ts">
import Icon from "@iconify/svelte";
import { goto } from "$app/navigation";
import { t } from "#lib/i18n";
import { dateToYear } from "#lib/helper/tools/dateTools";
import CoverImg from "#lib/components/ui/image/CoverImg.svelte";
import type { AlbumListView } from "#lib/types/ui/library/album/AlbumListView";
import CloudMark from "#lib/components/ui/status/CloudMark.svelte";

let { libraryId, albums }: { libraryId: number; albums: AlbumListView[] } = $props();

// Les plus récents d'abord ; `created_at` est une date ISO, l'ordre des chaînes suffit.
const affiches = $derived(
  [...albums].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')).slice(0, 6)
);
</script>

{#if affiches.length > 0}
<section class="flex flex-col gap-4">
  <div class="flex items-baseline justify-between gap-4">
    <h2 class="text-[22px] font-bold tracking-tight text-neutral-900 dark:text-[#F1F0EC]">{$t('home.recently_added')}</h2>
    <button type="button" onclick={() => goto(`/library/${libraryId}/albums`)}
            class="shrink-0 text-sm font-semibold text-accent-700 dark:text-(--acc-400) hover:underline cursor-pointer">
      {$t('home.see_all')}
    </button>
  </div>

  <div class="grid grid-cols-2 @xl:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-6 gap-4.5">
    {#each affiches as album (album.id)}
      <!-- `w-full` : WebKit (macOS) n'étire pas un bouton dans sa colonne, un titre long débordait. -->
      <button type="button" onclick={() => goto(`/library/${libraryId}/albums/${album.id}`)}
              class="group w-full min-w-0 overflow-hidden flex flex-col gap-2 text-left cursor-pointer">
        <div class="aspect-square rounded-[12px] overflow-hidden bg-neutral-200 dark:bg-[#14161A]
                    border border-neutral-200 dark:border-white/8">
          {#if album.cover_url}
            <CoverImg path={album.cover_url} alt={album.title} size="2x"
                      class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" />
          {:else}
            <div class="w-full h-full flex items-center justify-center">
              <Icon icon="lucide:disc-3" width={32} class="text-neutral-400 dark:text-[#858A94]/65" />
            </div>
          {/if}
        </div>
        <span class="block text-[14.5px] font-semibold truncate text-neutral-900 dark:text-[#F1F0EC]" title={album.title}>{album.title}</span>
        <span class="block text-[12.5px] -mt-1 truncate text-neutral-500 dark:text-[#858A94]">
          <CloudMark {libraryId} size={12} />{" "}{[album.artist || $t('common.unknown_artist'), album.year ? dateToYear(String(album.year)) : ''].filter(Boolean).join(' · ')}
        </span>
      </button>
    {/each}
  </div>
</section>
{/if}
