// Draws a menu again around a box that somebody is typing in. A phone closes its keyboard when that box is taken away, even if the same one is back a moment later.
const line = (e, top) => { const up = []; for (; e && e !== top; e = e.parentNode) up.unshift(e); return up; };
/** Everything in root becomes html, except the box and what it sits in, which only change where they are different. Gives false, with nothing changed, if there is no such box in there. */
export function redraw(root, html, box) {
  const t = document.createElement('template'); t.innerHTML = html; const twin = t.content.getElementById(box.id); if (!twin) return false;
  const old = line(box, root), now = line(twin, t.content); if (old.length !== now.length || old.some((e, i) => e.tagName !== now[i].tagName)) return false;
  old.forEach((e, i) => {
    const n = now[i], before = [], after = []; while (e.previousSibling) e.previousSibling.remove(); while (e.nextSibling) e.nextSibling.remove();
    while (n.previousSibling) { before.unshift(n.previousSibling); n.previousSibling.remove(); } while (n.nextSibling) { after.push(n.nextSibling); n.nextSibling.remove(); } e.before(...before); e.after(...after);
    for (const { name } of [...e.attributes]) if (!n.hasAttribute(name)) e.removeAttribute(name); for (const { name, value } of n.attributes) if (name !== 'value' && e.getAttribute(name) !== value) e.setAttribute(name, value);
  });
  if (twin.hasAttribute('value') && box.value !== twin.value) box.value = twin.value; return true;
}
