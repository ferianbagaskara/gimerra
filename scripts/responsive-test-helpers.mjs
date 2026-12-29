import assert from 'node:assert/strict';

/** setViewportSize resolves the browser viewport update, not the application's
 * async MediaQueryList change/React remount. An old editor can still be visible.
 * Wait for the intended presentation AND real focus on its active draft; never
 * focus the input on behalf of the test or accept only the text being present. */
export async function waitForPriceHandoff(page, desktop, label, value) {
  const surface = desktop ? 'main table' : 'main article';
  const editor = page.locator(surface).getByRole('textbox', { name: label, exact: true });
  await editor.waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForFunction(({ desktop, label }) => {
    const active = document.activeElement;
    return matchMedia('(min-width: 64rem)').matches === desktop &&
      active instanceof HTMLInputElement && active.getAttribute('aria-label') === label &&
      Boolean(active.closest(desktop ? 'main table' : 'main article')) &&
      Boolean(active.closest('.gimerra-price-shell[data-price-editing="true"]')) &&
      active.getClientRects().length > 0;
  }, { desktop, label }, { timeout: 10000 });
  assert.equal(await editor.inputValue(), value, 'Responsive handoff preserves draft text');
  assert(await editor.evaluate(el => el === document.activeElement), 'Responsive transfer restores active price input in the new presentation');
  assert.equal(await page.locator('.gimerra-price-shell[data-price-editing="true"] input').count(), 1, 'Only the active price draft is mounted');
  return editor;
}
