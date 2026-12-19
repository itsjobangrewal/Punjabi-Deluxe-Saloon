import { Clock } from './components/Clock';
import { MusicPlayer } from './components/MusicPlayer';
import { OnlineCounter } from './components/OnlineCounter';
import { PunjabiLogo } from './components/PunjabiLogo';
import { TopLinks } from './components/TopLinks';
import { useAnalytics } from './hooks/useAnalytics';
import { useLanguage } from './hooks/useLanguage';

import PUNJAB_BG_SRC from './assets/images/punjab_2000s_background.webp';

export default function App() {
  useAnalytics();
  const { lang, setLang } = useLanguage();
  return (
    <main className="relative isolate flex min-h-dvh flex-1 flex-col items-center justify-between overflow-hidden">
      <div className="fixed inset-0 z-0 bg-gradient-to-b from-[#1e4b8f] via-[#9e3f2e] to-[#2c1a14]">
        <img
          src={PUNJAB_BG_SRC}
          alt="2000s Punjab street scene with a brick roadside saloon, chai stall, Bajaj Chetak scooter, motorcycle, tractor, and rooftop eagle water tank"
          referrerPolicy="no-referrer"
          fetchPriority="high"
          decoding="async"
          className="h-full w-full object-cover object-center"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/40" />
      </div>

      <Clock />
      <OnlineCounter />
      <TopLinks lang={lang} onLangChange={setLang} />

      <div className="relative z-10 mt-[14vh] flex flex-col items-center px-6">
        <PunjabiLogo />
      </div>

      <div className="relative z-10 mb-[8vh] flex w-full justify-center px-6">
        <MusicPlayer lang={lang} />
      </div>
    </main>
  );
}
