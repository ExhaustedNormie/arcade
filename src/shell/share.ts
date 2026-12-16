/**
 * The Share button: the system share sheet where there is one, the clipboard
 * where there is not, and plain selectable text as the last resort.
 */
export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'manual';

export async function shareResult(text: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // Some in-app browsers expose navigator.share and then refuse it: fall through.
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'manual';
  }
}
