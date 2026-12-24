/**
 * The Back button of the phone. An open panel closes first, exactly as it does for the Escape key;
 * only then may the application go back or leave. Returns true when a panel took the button.
 */
export function closePanel(page: Document = document): boolean {
  const open = [...page.querySelectorAll<HTMLDialogElement>('dialog[open]')];
  const top = open.filter(panel => panel.contains(page.activeElement)).pop() ?? open.pop();
  if (!top) return false;
  // The same event the browser sends for Escape: a panel may refuse to close or close by itself.
  if (top.dispatchEvent(new Event('cancel', { cancelable: true })) && top.open) top.close();
  return true;
}

/** MainActivity.kt asks this name. */
export function listenForBack() {
  (window as Window & { bagytBack?: () => boolean }).bagytBack = () => closePanel();
}
