<script>
  let { data, form } = $props();
</script>

<svelte:head><title>Sign in · Brackenwall</title></svelte:head>

<main>
  <h1>Brackenwall</h1>
  {#if data.account}
    <p>Signed in as <b>{data.account.name}</b>.</p>
    <p><a href={data.account.role === 'dm' ? '/' : '/play'}>Go on</a></p>
    <form method="POST" action="/logout"><button>Sign out</button></form>
  {:else}
    {#if !data.hasDm}
      <p class="warn">There is no DM account yet. Set <code>BW_DM_PASSWORD</code> in <code>app/.env</code> and run the install again.</p>
    {/if}
    <form method="POST">
      <label>Name <input name="name" autocomplete="username" value={form?.name ?? 'DM'} required /></label>
      <label>Password <input name="password" type="password" autocomplete="current-password" required /></label>
      {#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
      <button class="primary">Sign in</button>
    </form>
    {#if data.openPlay}
      <p class="quiet">Players don’t need to sign in: the <a href="/play">player view</a> is open.</p>
    {:else}
      <p class="quiet">Players: use the name and password Ian gave you.</p>
    {/if}
  {/if}
</main>

<style>
  :global(body) { margin: 0; background: #14110f; color: #e8dfcf; font: 16px/1.5 Inter, system-ui, sans-serif; }
  main { max-width: 22rem; margin: 12vh auto; padding: 0 1.25rem; display: flex; flex-direction: column; gap: 1rem; }
  h1 { margin: 0; font: 700 1.8rem Georgia, 'Source Serif 4', serif; color: #d4a650; }
  form { display: flex; flex-direction: column; gap: 0.9rem; }
  label { display: flex; flex-direction: column; gap: 0.3rem; color: #c9bfae; font-size: 0.95rem; }
  input { font: inherit; color: inherit; background: #1d1915; border: 1px solid #3a3128; border-radius: 8px; padding: 0.7rem 0.8rem; min-height: 44px; box-sizing: border-box; }
  input:focus { outline: 2px solid #d4a650; outline-offset: 1px; }
  button { font: inherit; min-height: 48px; border-radius: 8px; border: 1px solid #3a3128; background: #2a241d; color: inherit; cursor: pointer; }
  .primary { background: #d4a650; color: #14110f; border: 0; font-weight: 700; }
  .error { margin: 0; color: #f4c7bf; background: #3a1d19; border: 1px solid #6b2f27; border-radius: 8px; padding: 0.5rem 0.7rem; }
  .warn { color: #f1dcb0; background: #2a2214; border: 1px solid #d4a650; border-radius: 8px; padding: 0.5rem 0.7rem; }
  .quiet { color: #a89c88; font-size: 0.9rem; }
  a { color: #d4a650; }
  code { font-size: 0.9em; }
</style>
