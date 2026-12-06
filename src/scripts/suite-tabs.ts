/**
 * SEREIN — accommodation suite switcher.
 *
 * Two ARIA tabs drive two panels. The markup ships with the Garden panel
 * active and both panels readable; this script only contributes the
 * enhancement: roving tabindex, automatic activation, wrap-around arrow
 * keys, Home/End, and the optional `#suite-*` deep link.
 *
 * Hash updates never scroll and focus never moves into a panel. A jump
 * control belongs to the panel it is about to hide, so that one case
 * explicitly moves focus to the destination tab.
 */

const root = document.querySelector<HTMLElement>('[data-suite-tabs]');

if (root) {
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"][data-suite-tab]'));
  const panels = Array.from(
    root.querySelectorAll<HTMLElement>('[role="tabpanel"][data-suite-panel]'),
  );

  const panelFor = (key: string): HTMLElement | undefined =>
    panels.find((panel) => panel.dataset.suitePanel === key);
  const tabFor = (key: string): HTMLButtonElement | undefined =>
    tabs.find((tab) => tab.dataset.suiteTab === key);

  const keys = panels
    .map((panel) => panel.dataset.suitePanel)
    .filter((key): key is string => typeof key === 'string' && key.length > 0);

  let enterTimer: number | null = null;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const clearEntering = (): void => {
    if (enterTimer !== null) {
      window.clearTimeout(enterTimer);
      enterTimer = null;
    }
    for (const panel of panels) {
      panel.classList.remove('is-entering');
    }
  };

  const select = (
    key: string,
    options: { focusTab?: boolean; updateHash?: boolean; animate?: boolean } = {},
  ): void => {
    const nextPanel = panelFor(key);
    if (!nextPanel) return;

    for (const tab of tabs) {
      const active = tab.dataset.suiteTab === key;
      tab.setAttribute('aria-selected', String(active));
      // Roving tabindex: only the selected tab is in the Tab sequence.
      tab.tabIndex = active ? 0 : -1;
    }

    // Move focus before the panel that owns a jump control is hidden.
    if (options.focusTab) tabFor(key)?.focus();

    clearEntering();

    for (const panel of panels) {
      panel.dataset.active = String(panel.dataset.suitePanel === key);
    }

    if (options.animate && !reducedMotion.matches) {
      // Single reflow so rapid switching restarts cleanly without race conditions.
      void nextPanel.offsetWidth;
      nextPanel.classList.add('is-entering');
      const onDone = (): void => {
        nextPanel.classList.remove('is-entering');
      };
      nextPanel.addEventListener('animationend', onDone, { once: true });
      enterTimer = window.setTimeout(() => {
        nextPanel.removeEventListener('animationend', onDone);
        nextPanel.classList.remove('is-entering');
        enterTimer = null;
      }, 450);
    }

    if (options.updateHash) {
      const hash = `#suite-${key}`;
      // replaceState updates the fragment without creating history entries or
      // scrolling. `#suites` remains the canonical section anchor.
      if (window.location.hash !== hash) {
        window.history.replaceState(window.history.state, '', hash);
      }
    }
  };

  if (keys.length > 0) {
    const hashKey = window.location.hash.startsWith('#suite-')
      ? window.location.hash.slice('#suite-'.length)
      : null;
    const serverSelection =
      tabs.find((tab) => tab.getAttribute('aria-selected') === 'true')?.dataset.suiteTab ?? keys[0]!;
    const initialKey = hashKey && panelFor(hashKey) ? hashKey : serverSelection;

    select(initialKey, { updateHash: false, animate: false });

    // Only after the enhanced state is armed may CSS hide the inactive panel.
    // If this script fails or JavaScript is off, both panels remain visible.
    root.dataset.enhanced = 'true';

    for (const tab of tabs) {
      tab.addEventListener('click', () => {
        const key = tab.dataset.suiteTab;
        if (key && tab.getAttribute('aria-selected') !== 'true') {
          select(key, { updateHash: true, animate: true });
        }
      });
    }

    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-suite-jump]')) {
      button.addEventListener('click', () => {
        const key = button.dataset.suiteJump;
        if (!key) return;
        // The jump control is inside the panel that is about to be hidden, so
        // focus must follow the selection to the destination tab.
        select(key, { focusTab: true, updateHash: true, animate: true });
      });
    }

    const tablist = root.querySelector<HTMLElement>('[role="tablist"]');

    tablist?.addEventListener('keydown', (event) => {
      const tab = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>(
        '[role="tab"][data-suite-tab]',
      );
      if (!tab) return;

      const key = tab.dataset.suiteTab;
      if (!key) return;

      const index = keys.indexOf(key);
      if (index < 0) return;

      let nextIndex: number | null = null;

      switch (event.key) {
        case 'ArrowLeft':
          nextIndex = (index - 1 + keys.length) % keys.length;
          break;
        case 'ArrowRight':
          nextIndex = (index + 1) % keys.length;
          break;
        case 'Home':
          nextIndex = 0;
          break;
        case 'End':
          nextIndex = keys.length - 1;
          break;
        default:
          return;
      }

      event.preventDefault();
      const nextKey = keys[nextIndex]!;
      // Automatic activation: selection follows focus, which stays on the tab.
      select(nextKey, { focusTab: true, updateHash: true, animate: true });
    });
  }
}
