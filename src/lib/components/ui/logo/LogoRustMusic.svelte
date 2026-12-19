<script lang="ts">
  let {
    onWordmarkClick,
    onBetaClick,
  }: {
    width?: number;
    onWordmarkClick?: (e: MouseEvent) => void;
    onBetaClick?: (e: MouseEvent) => void;
  } = $props();
</script>

<div class="inline-flex items-center gap-2 shrink-0 select-none">
  <button
    type="button"
    class="sonora-brand-btn inline-flex items-center gap-2 cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A779]/60"
    onclick={(e) => {
      if (!onWordmarkClick) return;
      e.stopPropagation();
      onWordmarkClick(e);
    }}
    title="SONORA — Home"
    aria-label="SONORA Home"
  >
    <img
      src="/sonora-logo.png"
      alt=""
      width="26"
      height="26"
      class="sonora-logo-emblem w-[26px] h-[26px] rounded-full shrink-0 object-cover"
      draggable="false"
    />
    <span class="font-display text-[16.5px] font-semibold tracking-[0.14em] leading-none">
      <span class="text-[#14161A] dark:text-[#F1F0EC]">SON</span><span class="text-[#9C7847] dark:text-[#C9A779]">ORA</span>
    </span>
  </button>

  <button
    type="button"
    aria-label="About SONORA"
    title="About SONORA"
    class="sonora-beta-btn inline-flex items-center justify-center px-1.5 py-[3px] rounded-[5px] text-[9px] font-semibold tracking-[0.06em] uppercase leading-none cursor-pointer
           bg-[#14161A] text-[#F1F0EC] dark:bg-[#C9A779] dark:text-[#121418]"
    onclick={(e) => {
      if (!onBetaClick) return;
      e.stopPropagation();
      onBetaClick(e);
    }}
  >
    BETA
  </button>
</div>
