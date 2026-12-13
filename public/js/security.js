// Browser-side hygiene only. The server re-validates everything; nothing here is a security boundary.
export const MAX_CHARS = 500;

export function checkInput(value) {
  const text = String(value).replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim();
  if (!text) return { error: "errEmpty" };
  if (text.length > MAX_CHARS) return { error: "errTooLong" };
  return { text };
}

// GitHub Pages cannot send frame-ancestors, so refuse to run inside another site's frame.
export function blockFraming() {
  if (window.top === window.self) return false;
  try {
    if (window.top.location.origin === window.location.origin) return false;
  } catch { /* cross-origin parent */ }
  document.body.replaceChildren();
  return true;
}
