<script lang="ts">
import Icon from "@iconify/svelte";
import { goto } from "$app/navigation";
import { page } from "$app/state";
import { t } from "#lib/i18n";
import { libraryStore } from "#lib/stores/library/library.store";
import { settingsStore } from "#lib/stores/settings/settings.store";
import { sidebarStore } from "#lib/stores/ui/sidebar.store";
import {
  readTabs,
  tabLink,
  readPlacement,
  rememberTab,
  ongletCourant,
  resolveTabs,
} from "#lib/config/libraryTabs";

let { replie = false }: { replie?: boolean } = $props();

type Tuile = { cle: string; label: string; icone: string; actif: boolean; aller: () => void };

const pathname = $derived(page.url.pathname);
const ouvert = $derived(ongletCourant(pathname));
const libraryId = $derived($libraryStore.librarySelected?.id ?? null);

// « Les deux » = barre latérale + onglets en haut. En haut seul, l'accueil et les
// sections sont dans la barre d'onglets : plus aucune tuile ici.
const tuiles = $derived.by((): Tuile[] => {
  if (readPlacement($settingsStore.library_tabs_position) === "top") return [];
  const accueil: Tuile = {
    cle: "home", label: $t("nav.home"), icone: "material-symbols:home-outline-rounded",
    actif: pathname === "/", aller: () => nav("/"),
  };
  const id = libraryId;
  // Bibliothèque distante : pas de vue Dossiers.
  const onglets = resolveTabs(readTabs($settingsStore.library_tabs))
    .filter((o) => !($libraryStore.librarySelected?.server_id && o.key === "folders"));

  // Sans bibliothèque, les sections mènent à l'import ; les playlists, au profil, restent accessibles.
  if (id == null) {
    const section = pathname === "/import" ? page.url.searchParams.get("section") : null;
    return [accueil, ...onglets.map((o) => ({
      cle: o.key, label: $t(o.labelKey), icone: o.icon,
      actif: o.key === "playlists" ? ouvert === o.key : section === o.key,
      aller: () => nav(o.key === "playlists" ? "/playlists" : `/import?section=${o.key}`),
    }))];
  }

  return [accueil, ...onglets.map((o) => ({
    cle: o.key, label: $t(o.labelKey), icone: o.icon, actif: ouvert === o.key,
    aller: () => { rememberTab(id, o.key); nav(tabLink(id, o.key)); },
  }))];
});

function nav(path: string) {
  goto(path);
  sidebarStore.close();
}
</script>

{#if tuiles.length > 0}
<div class="flex flex-col gap-1">
  {#if !replie}
    <div class="px-2 pt-0.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-(--sb-hd)">
      {$t("nav.library")}
    </div>
  {/if}
  <nav class="flex flex-col {replie ? 'items-center gap-1' : 'gap-0.5'}">
    {#each tuiles as tuile (tuile.cle)}
      <button
        type="button"
        class="sb-nav-item flex items-center cursor-pointer transition-colors
               {replie
                 ? 'w-10.5 h-10.5 justify-center rounded-xl'
                 : 'w-full h-9 px-2.5 gap-2.5 rounded-lg text-[13.5px] font-medium'}
               {tuile.actif
                 ? 'is-active bg-(--sb-gbg) text-(--sb-g)'
                 : 'text-(--sb-tx2) hover:bg-(--sb-hover) hover:text-(--sb-tx)'}"
        onclick={tuile.aller}
        title={tuile.label}
        aria-current={tuile.actif ? "page" : undefined}
      >
        <Icon icon={tuile.icone} width="19" class="sb-icone shrink-0" />
        {#if !replie}
          <span class="min-w-0 flex-1 text-left truncate">{tuile.label}</span>
          {#if tuile.actif}
            <span class="w-1.5 h-1.5 rounded-full bg-current shrink-0 opacity-85" aria-hidden="true"></span>
          {/if}
        {/if}
      </button>
    {/each}
  </nav>
</div>
{/if}
