// Tastatur-Navigation: Pfeiltasten = räumlicher Fokus-Wechsel, Enter = aktivieren/Primär-Aktion.
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [data-nav]';

function visible(el) {
  if (!el.getClientRects().length) return false;
  const cs = getComputedStyle(el);
  if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false;
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
}

export function focusables(container) {
  return [...container.querySelectorAll(FOCUSABLE)].filter((el) => !el.closest('[data-nonav]') && visible(el));
}

export function primaryOf(container) {
  const list = [...container.querySelectorAll('[data-primary]')].filter((el) => !el.disabled && visible(el));
  return list[list.length - 1] || null;
}

/** Fokus räumlich in Richtung dir ('left'|'right'|'up'|'down') verschieben. */
export function moveFocus(container, dir) {
  const els = focusables(container);
  if (!els.length) return null;
  const cur = container.contains(document.activeElement) && els.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) {
    const start = primaryOf(container) || els[0];
    start.focus({ preventScroll: false });
    return start;
  }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bestScore = Infinity;
  for (const el of els) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect();
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const dx = bx - ax, dy = by - ay;
    let main, cross;
    if (dir === 'left') { if (b.right > a.left + 4 && dx > -4) continue; main = -dx; cross = Math.abs(dy); }
    else if (dir === 'right') { if (b.left < a.right - 4 && dx < 4) continue; main = dx; cross = Math.abs(dy); }
    else if (dir === 'up') { if (b.bottom > a.top + 4 && dy > -4) continue; main = -dy; cross = Math.abs(dx); }
    else { if (b.top < a.bottom - 4 && dy < 4) continue; main = dy; cross = Math.abs(dx); }
    if (main <= 0) continue;
    // Überlappung in Querrichtung bevorzugen
    const overlap = dir === 'left' || dir === 'right'
      ? Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      : Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const score = main + cross * (overlap > 0 ? 0.3 : 2.2);
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) {
    best.focus({ preventScroll: true });
    best.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  return best;
}
