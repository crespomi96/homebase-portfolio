const SPRING_CURVE = 'cubic-bezier(0.22, 1.24, 0.36, 1)';

export interface SettledCard {
  id: string;
  x: number;
  y: number;
}

/**
 * First step of FLIP (First -> Last -> Invert -> Play): snapshot every card's
 * viewport position before Angular mutates the DOM so we can animate smoothly
 * from the old layout to the new one.
 */
export function captureCardRects(root: HTMLElement | undefined): Map<string, DOMRect> {
  const rects = new Map<string, DOMRect>();
  if (!root) {
    return rects;
  }
  root.querySelectorAll<HTMLElement>('[data-card-id]').forEach((card) => {
    const id = card.dataset['cardId'];
    if (id) {
      rects.set(id, card.getBoundingClientRect());
    }
  });
  return rects;
}

/**
 * Last -> Invert -> Play: runs on the next animation frame after the DOM has
 * settled into its new order. Each moved card is temporarily translated back to
 * its previous position (or, for a just-dropped card, the pointer release point)
 * and then transitioned to (0, 0) with a spring curve.
 */
export function animateFlip(
  root: HTMLElement | undefined,
  beforeRects: Map<string, DOMRect>,
  settled?: SettledCard,
  scale = 1,
): void {
  if (!root || prefersReducedMotion()) {
    return;
  }

  const safeScale = scale > 0 ? scale : 1;

  requestAnimationFrame(() => {
    const durationMs = settled ? 380 : 320;
    root.querySelectorAll<HTMLElement>('[data-card-id]').forEach((card) => {
      const id = card.dataset['cardId'];
      if (!id) {
        return;
      }

      const nextRect = card.getBoundingClientRect();
      let deltaX = 0;
      let deltaY = 0;

      if (settled && id === settled.id) {
        deltaX = settled.x - nextRect.left;
        deltaY = settled.y - nextRect.top;
      } else {
        const prevRect = beforeRects.get(id);
        if (!prevRect) {
          return;
        }
        deltaX = prevRect.left - nextRect.left;
        deltaY = prevRect.top - nextRect.top;
      }

      // Divide viewport pixel deltas by the board's active CSS scale so translate3d lands accurately inside scaled containers.
      deltaX /= safeScale;
      deltaY /= safeScale;

      if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) {
        return;
      }

      const isSettled = settled?.id === id;
      const scaleStart = isSettled ? ' scale(1.02)' : '';
      const scaleEnd = isSettled ? ' scale(1)' : '';

      card.style.transition = 'none';
      card.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0)${scaleStart}`;
      // Reading layout forces the browser to commit the inverted position before transitioning.
      card.getBoundingClientRect();
      card.style.transition = `transform ${durationMs}ms ${SPRING_CURVE}`;
      card.style.transform = `translate3d(0, 0, 0)${scaleEnd}`;

      card.addEventListener(
        'transitionend',
        () => {
          card.style.transition = '';
          card.style.transform = '';
        },
        { once: true },
      );
    });
  });
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}
