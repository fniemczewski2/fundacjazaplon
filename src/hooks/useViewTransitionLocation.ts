import { flushSync } from 'react-dom';
import { useBrowserLocation } from 'wouter/use-browser-location';

type Navigate = ReturnType<typeof useBrowserLocation>[1];

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Hook lokalizacji dla `<Router hook={...}>`: nawigację owija w View Transitions API, więc przejście
 * między trasami jest płynne, a okładki wpisów i nagłówek (`view-transition-name`) przechodzą
 * między widokami zamiast znikać i pojawiać się na nowo.
 *
 * Bez wsparcia przeglądarki albo przy `prefers-reduced-motion` nawigacja działa jak dotychczas.
 */
export function useViewTransitionLocation(): ReturnType<typeof useBrowserLocation> {
  const [path, navigate] = useBrowserLocation();

  const navigateWithTransition: Navigate = (to, options) => {
    if (typeof document.startViewTransition !== 'function' || reducedMotion()) {
      navigate(to, options);
      return;
    }
    document.startViewTransition(() => {
      flushSync(() => navigate(to, options));
    });
  };

  return [path, navigateWithTransition];
}
