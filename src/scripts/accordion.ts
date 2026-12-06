/**
 * Good to Know — single-open accordion.
 *
 * The six panels are native `<details>` elements sharing `name="good-to-know"`,
 * which is the exclusive-accordion primitive where the engine supports it.
 * Engines without `name` support get a minimal progressive-enhancement
 * fallback: when a panel opens, its siblings close. No ARIA shim is added, so
 * the native disclosure semantics (summary, Enter/Space, focus) stay intact.
 */

const accordion = document.querySelector<HTMLElement>('.accordion');
const supportsExclusiveAccordion = (): boolean =>
  'name' in document.createElement('details');

if (accordion && !supportsExclusiveAccordion()) {
  const panels = Array.from(accordion.querySelectorAll<HTMLDetailsElement>('details'));

  for (const panel of panels) {
    panel.addEventListener('toggle', () => {
      if (!panel.open) return;

      for (const other of panels) {
        if (other !== panel && other.open) other.open = false;
      }
    });
  }
}
