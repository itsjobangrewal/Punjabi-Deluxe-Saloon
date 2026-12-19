import { useCallback, useEffect } from 'react';

/**
 * Optional privacy-friendly analytics (GoatCounter). Completely inert
 * unless VITE_GOATCOUNTER_CODE is set at build time to your GoatCounter
 * site code (the subdomain of your *.goatcounter.com account).
 * No cookies, no account hard-coded, nothing loads by default.
 */

interface GoatCounter {
  count?: (options: { path: string; title?: string; event?: boolean }) => void;
}

function goatCounterCode(): string | null {
  const code = import.meta.env.VITE_GOATCOUNTER_CODE as string | undefined;
  return code && /^[a-z0-9-]+$/i.test(code) ? code : null;
}

/**
 * Fire a named analytics event ('play', 'favourite', 'share', ...).
 * No-op unless a GoatCounter code is configured and its script has loaded.
 * Only the event name is sent — never track titles or ids.
 */
export function trackEvent(name: string): void {
  if (!goatCounterCode()) return;
  const clean = name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 64);
  if (!clean) return;
  try {
    const goatcounter = (window as { goatcounter?: GoatCounter }).goatcounter;
    goatcounter?.count?.({ path: `event-${clean}`, title: clean, event: true });
  } catch {
    // analytics must never break playback
  }
}

export function useAnalytics(): { trackEvent: typeof trackEvent } {
  useEffect(() => {
    const code = goatCounterCode();
    if (!code) return;
    if (document.querySelector('script[data-goatcounter]')) return;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://gc.zgo.at/count.js';
    script.dataset.goatcounter = `https://${code}.goatcounter.com/count`;
    document.head.appendChild(script);
  }, []);

  const fire = useCallback((name: string) => trackEvent(name), []);
  return { trackEvent: fire };
}
