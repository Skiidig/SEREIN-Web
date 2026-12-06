/**
 * SEREIN — restrained interaction & editorial reveal layer.
 *
 * Responsibilities:
 *  1. Move the header from transparent-over-photograph to solid linen after
 *     the first few pixels of scroll, or earlier when arrival copy rises into
 *     the header band.
 *  2. Arm one-shot IntersectionObserver editorial reveals for `[data-reveal]`
 *     elements that begin below the fold. Elements already in or above the
 *     viewport, reduced-motion sessions, and no-JS renders stay immediately
 *     visible.
 */

const header = document.querySelector<HTMLElement>('.site-header');
const arrivalCopy = document.querySelector<HTMLElement>('[data-arrival-copy]');

const setHeader = (): void => {
  if (!header) return;

  const scrolled = window.scrollY > 24;
  // Only the overlay needs geometry, and only at the top of the page.
  const overPanel = !scrolled && arrivalCopy !== null &&
    arrivalCopy.getBoundingClientRect().top < header.offsetHeight;
  header.classList.toggle('is-scrolled', scrolled);
  header.classList.toggle('is-over-panel', overPanel);
};

setHeader();
window.addEventListener('scroll', setHeader, { passive: true });
window.addEventListener('resize', setHeader, { passive: true });

// Text-only resizing changes the copy block's height without firing `resize`.
if (arrivalCopy && 'ResizeObserver' in window) {
  new ResizeObserver(setHeader).observe(arrivalCopy);
}

const initReveals = (): void => {
  const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  if (targets.length === 0) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    for (const el of targets) {
      el.dataset.revealState = 'visible';
    }
    return;
  }

  const pending: HTMLElement[] = [];
  const thresholdY = window.innerHeight * 0.96;

  for (const el of targets) {
    if (
      el.getBoundingClientRect().top < thresholdY ||
      el.querySelector('a[href], button, input, select, textarea, summary, [tabindex]')
    ) {
      el.dataset.revealState = 'visible';
    } else {
      el.dataset.revealState = 'pending';
      pending.push(el);
    }
  }

  if (pending.length === 0) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
          const target = entry.target as HTMLElement;
          target.dataset.revealState = 'visible';
          observer.unobserve(target);
        }
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -36px 0px' },
  );

  for (const el of pending) {
    observer.observe(el);
  }
};

initReveals();
