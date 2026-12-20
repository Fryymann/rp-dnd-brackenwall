<script>
  // A small "?" that shows a line of help on hover or keyboard focus. side: where the tip opens.
  let { text, label = 'Help', side = 'right' } = $props();
</script>

<span class="help">
  <button type="button" aria-label="{label}: {text}">?</button>
  <span class="tip {side}" role="tooltip">{text}</span>
</span>

<style>
  .help { position: relative; display: inline-flex; flex: none; }
  button { width: 22px; height: 22px; min-height: 0; border-radius: 50%; border: 1px solid #8a7d6b; background: #1d1915; color: #d8ccb8; font: 700 12px/20px Inter, system-ui, sans-serif; padding: 0; cursor: help; }
  button:hover, button:focus-visible { border-color: #d4a650; color: #f0c878; outline: none; }
  .tip { display: none; position: absolute; z-index: 40; top: 28px; width: 16rem; padding: 0.6rem 0.75rem; border-radius: 8px; background: #f1e8d8; color: #1d1915; font: 400 0.85rem/1.45 Inter, system-ui, sans-serif; text-transform: none; letter-spacing: 0; text-align: left; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5); }
  .tip.right { right: -6px; }
  .tip.left { left: -6px; }
  .help:hover .tip, .help:focus-within .tip { display: block; }
</style>
