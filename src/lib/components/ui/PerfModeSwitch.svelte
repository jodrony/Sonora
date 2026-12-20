<script lang="ts">
  import Icon from "@iconify/svelte";
  import { perfMode, type PerfMode } from "#lib/stores/ui/perfMode.store";
  import { enterMiniPlayer } from "#lib/stores/ui/miniPlayer.store";

  let open = $state(false);
  let anchorEl: HTMLElement | null = $state(null);

  const isLowPower = $derived($perfMode === "low-power");

  const options: { id: PerfMode; label: string; desc: string; icon: string }[] = [
    {
      id: "standard",
      label: "Standard",
      desc: "Full glass & ambient canvas",
      icon: "lucide:sparkles",
    },
    {
      id: "low-power",
      label: "Low Power",
      desc: "Flat surfaces, reduced GPU/CPU",
      icon: "lucide:zap-off",
    },
    {
      id: "mini",
      label: "Mini Player",
      desc: "Compact UI · reduces GPU/JS load (WebView2 stays resident)",
      icon: "lucide:picture-in-picture-2",
    },
  ];

  function select(mode: PerfMode) {
    open = false;
    if (mode === "mini") {
      void enterMiniPlayer();
      return;
    }
    perfMode.set(mode);
  }

  $effect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (anchorEl && target && !anchorEl.contains(target)) open = false;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") open = false;
    };
    const timer = setTimeout(() => {
      document.addEventListener("click", onPointerDown);
    }, 20);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  });
</script>

<div class="relative" bind:this={anchorEl}>
  <button
    type="button"
    onclick={() => (open = !open)}
    aria-label="Performance mode"
    aria-expanded={open}
    aria-haspopup="menu"
    title={isLowPower ? "Performance mode: Low Power" : "Performance mode: Standard"}
    class="sonora-perf-trigger relative flex items-center justify-center w-8 h-8 rounded-full cursor-pointer
           {isLowPower
             ? 'text-[#9A7442] dark:text-[#C9A779] bg-[#C9A779]/14 border border-[#C9A779]/35'
             : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-white/8 border border-transparent'}"
  >
    <Icon icon={isLowPower ? "lucide:zap-off" : "lucide:gauge"} width={17} height={17} />
    {#if isLowPower}
      <span
        class="pointer-events-none absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#C9A779]"
        aria-hidden="true"
      ></span>
    {/if}
  </button>

  {#if open}
    <div
      role="menu"
      aria-label="Performance mode"
      class="sonora-perf-popover absolute top-11 right-0 z-50 w-[262px] rounded-[14px] p-1.5 select-none"
    >
      <div class="px-2.5 pt-1.5 pb-1 text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#5C6370] dark:text-[#858A94]">
        Performance
      </div>
      {#each options as opt (opt.id)}
        {@const active = $perfMode === opt.id}
        <button
          type="button"
          role="menuitemradio"
          aria-checked={active}
          onclick={() => select(opt.id)}
          class="sonora-perf-option w-full flex items-start gap-2.5 px-2.5 py-2 rounded-[9px] text-left cursor-pointer border
                 {active
                   ? 'is-active bg-[#C9A779]/14 dark:bg-[#C9A779]/14 border-[#C9A779]/40 text-[#14161A] dark:text-[#F1F0EC]'
                   : 'border-transparent text-[#3F4652] dark:text-[#C8C8C4] hover:bg-black/5 dark:hover:bg-white/6 hover:text-[#14161A] dark:hover:text-[#F1F0EC]'}"
        >
          <span
            class="mt-0.5 flex items-center justify-center w-6 h-6 rounded-md shrink-0
                   {active
                     ? 'text-[#9A7442] dark:text-[#C9A779] bg-[#C9A779]/16'
                     : 'text-[#5C6370] dark:text-[#858A94] bg-black/5 dark:bg-white/5'}"
          >
            <Icon icon={opt.icon} width={14} height={14} />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-[12.5px] font-medium leading-tight">{opt.label}</span>
            <span class="block text-[11px] leading-snug mt-0.5 text-[#5C6370] dark:text-[#858A94]">{opt.desc}</span>
          </span>
          {#if active}
            <Icon icon="lucide:check" width={14} height={14} class="mt-0.5 shrink-0 text-[#9A7442] dark:text-[#C9A779]" />
          {/if}
        </button>
      {/each}
    </div>
  {/if}
</div>
