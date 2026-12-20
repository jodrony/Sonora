<script lang="ts">
  import type { HTMLImgAttributes } from "svelte/elements";
  let {
    src,
    alt = "",
    class: classe = "",
    onfail,
    ...rest
  }: {
    src: string;
    alt?: string;
    onfail?: () => void;
  } & Omit<HTMLImgAttributes, "src" | "alt"> = $props();
  let loaded = $state(false);
  let errored = $state(false);

  $effect(() => {
    void src;
    loaded = false;
    errored = false;
  });
</script>

<!-- `rest` d'abord : sinon sa classe écrasait l'opacité, et une image introuvable montrait l'icône cassée. -->
<img
  {...rest}
  {src}
  {alt}
  loading="lazy"
  decoding="async"
  onload={() => { loaded = true; errored = false; }}
  onerror={() => { errored = true; onfail?.(); }}
  class="{classe} transition-opacity duration-300 {loaded && !errored ? 'opacity-100' : 'opacity-0'}"
/>
