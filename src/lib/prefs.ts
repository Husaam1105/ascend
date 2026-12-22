/** Small device preferences that do not belong in a backup. */
export function getPref(key: string): string | null { try { return localStorage.getItem(`ascend:${key}`); } catch { return null; } }
export function setPref(key: string, value: string) { try { localStorage.setItem(`ascend:${key}`, value); } catch { /* preference only */ } }
