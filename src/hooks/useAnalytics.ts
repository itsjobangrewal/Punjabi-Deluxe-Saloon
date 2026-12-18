import { useEffect } from 'react';

/**
 * Optional privacy-friendly analytics (GoatCounter). Completely inert
 * unless VITE_GOATCOUNTER_CODE is set at build time to your GoatCounter
 * site code (the subdomain of your *.goatcounter.com account).
 * No cookies, no account hard-coded, nothing loads by default.
 */
export function useAnalytics() {
  useEffect(() => {
    const code = import.meta.env.VITE_GOATCOUNTER_CODE as string | undefined;
    if (!code || !/^[a-z0-9-]+$/i.test(code)) return;
    if (document.querySelector('script[data-goatcounter]')) return;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://gc.zgo.at/count.js';
    script.dataset.goatcounter = `https://${code}.goatcounter.com/count`;
    document.head.appendChild(script);
  }, []);
}
