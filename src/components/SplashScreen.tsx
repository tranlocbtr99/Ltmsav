import React, { useEffect, useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const { t } = useLanguage();
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => setFadeOut(true), 1600);
    const t2 = setTimeout(() => onFinish(), 2000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [onFinish]);

  return <div className={`silver-splash fixed inset-0 z-[99999] flex flex-col items-center justify-center overflow-hidden transition-opacity duration-500 ${fadeOut ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
    <div className="sm-paper-grain pointer-events-none" aria-hidden="true" />
    <div className="sm-moon-wash pointer-events-none" aria-hidden="true" />
    <div className="relative z-10 flex flex-col items-center">
      <div className="silver-splash-mark relative">
        <img src="/logo.png" alt="LTMsav"/>
        <span className="sm-seal absolute -bottom-2 -right-2" aria-hidden="true">財</span>
      </div>
      <h1 className="silver-splash-title">LTMsav</h1>
      <p className="silver-splash-subtitle">{t('appSubtitle')}</p>
      <div className="sm-divider mt-4 max-w-[140px]" aria-hidden="true" />
      <div className="silver-splash-progress" role="status" aria-label={t('initializing')}><span/></div>
    </div>
    <p className="silver-splash-credit">{t('designedBy')}</p>
  </div>;
};
