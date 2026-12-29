/** Native selects can match :focus-visible after a mouse click in Chromium.
 * Remember only the last pointer-selected control; clear on keyboard input.
 * This changes the extra ring, never focus, selection, or file-edit behavior. */
export function installSelectFocusModality(doc: Document): () => void {
  let lastPointerSelect: HTMLSelectElement | null = null;
  const clear = () => {
    lastPointerSelect?.removeAttribute('data-gimerra-pointer-focus');
    lastPointerSelect = null;
  };
  const pointerDown = (event: PointerEvent) => {
    if (!(event.target instanceof HTMLSelectElement)) return;
    clear();
    lastPointerSelect = event.target;
    lastPointerSelect.setAttribute('data-gimerra-pointer-focus', 'true');
  };
  doc.addEventListener('pointerdown', pointerDown, true);
  doc.addEventListener('keydown', clear, true);
  return () => {
    clear();
    doc.removeEventListener('pointerdown', pointerDown, true);
    doc.removeEventListener('keydown', clear, true);
  };
}
