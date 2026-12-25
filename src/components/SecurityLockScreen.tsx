import React, { useState, useEffect } from 'react';
import { Fingerprint, Lock, ShieldCheck, Delete, KeyRound, AlertCircle, Sparkles } from 'lucide-react';
import { biometricService } from '../services/biometric';
import { useLanguage } from '../contexts/LanguageContext';

interface SecurityLockScreenProps {
  correctPin: string;
  biometricEnabled: boolean;
  onUnlock: () => void;
}

export const SecurityLockScreen: React.FC<SecurityLockScreenProps> = ({
  correctPin,
  biometricEnabled,
  onUnlock,
}) => {
  const { t } = useLanguage();
  const [enteredPin, setEnteredPin] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isShaking, setIsShaking] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  // Check if phone platform authenticator (fingerprint/face id) is supported
  useEffect(() => {
    let isMounted = true;
    async function checkBiometrics() {
      const available = await biometricService.isAvailable();
      if (isMounted) {
        setBiometricAvailable(available);
        if (available && biometricEnabled) {
          triggerBiometricAuth();
        }
      }
    }
    checkBiometrics();
    return () => {
      isMounted = false;
    };
  }, [biometricEnabled]);

  // Biometric Trigger (Native Android Fingerprint / Face ID / WebAuthn)
  const triggerBiometricAuth = async () => {
    if (isAuthenticating) return;
    setIsAuthenticating(true);
    setErrorMessage('');

    try {
      const success = await biometricService.authenticate(
        t('securityTitle'),
        t('scanBiometric')
      );
      if (success) {
        onUnlock();
      } else {
        setErrorMessage(t('biometricFailed'));
      }
    } catch (err: any) {
      setErrorMessage(t('authFailed'));
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleKeyPress = (num: string) => {
    if (enteredPin.length < 6) {
      const nextPin = enteredPin + num;
      setEnteredPin(nextPin);
      setErrorMessage('');

      // Auto check when length reaches correctPin length
      if (nextPin.length === correctPin.length) {
        if (nextPin === correctPin) {
          onUnlock();
        } else {
          setIsShaking(true);
          setErrorMessage(t('wrongPin'));
          setTimeout(() => {
            setEnteredPin('');
            setIsShaking(false);
          }, 600);
        }
      }
    }
  };

  const handleDelete = () => {
    setEnteredPin(prev => prev.slice(0, -1));
    setErrorMessage('');
  };

  // Keyboard support
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        handleKeyPress(e.key);
      } else if (e.key === 'Backspace') {
        handleDelete();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enteredPin, correctPin]);

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col items-center px-6 pt-safe pb-safe overflow-y-auto select-none"
      style={{ background: 'var(--bg)', color: 'var(--fg)' }}
    >
      <div className="sm-paper-grain pointer-events-none" aria-hidden="true" />
      <div className="sm-moon-wash pointer-events-none" aria-hidden="true" />
      <div className="relative z-10 w-full max-w-xs my-auto flex flex-col items-center gap-5 py-6">
        {/* Top Branding */}
        <div className="flex flex-col items-center space-y-3">
          <div className="relative p-2.5 rounded-3xl bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] shadow-[var(--glass-shadow-float)]">
            <img
              src="/logo.png"
              alt="LTMsav"
              className="w-16 h-16 rounded-2xl object-contain"
            />
            <span
              className="sm-seal absolute -bottom-1.5 -right-1.5"
              aria-hidden="true"
              title={t('securityTitle')}
            >
              <Lock className="w-3 h-3" />
            </span>
          </div>

          <div className="text-center">
            <h1 className="text-2xl font-black tracking-tight text-[var(--fg)] flex items-center justify-center gap-1">
              <span>LTM</span>
              <span style={{ color: 'var(--accent)' }}>sav</span>
            </h1>
            <p className="text-xs text-[var(--fg-muted)] mt-0.5">{t('designedBy')}</p>
          </div>
        </div>

        <div className="sm-divider max-w-[180px]" aria-hidden="true" />

        {/* Middle: PIN Prompt & Indicators */}
        <div className="w-full max-w-xs flex flex-col items-center space-y-4">
          <div className="text-center">
            <p className="text-sm font-semibold text-[var(--fg)]">
              {t('unlockHint')}
            </p>
            {errorMessage ? (
              <p
                role="alert"
                className="text-xs mt-1 flex items-center justify-center gap-1 animate-fade-in"
                style={{ color: 'var(--expense)' }}
              >
                <AlertCircle className="w-3.5 h-3.5" />
                {errorMessage}
              </p>
            ) : (
              <p className="text-[11px] text-[var(--fg-muted)] mt-1">{t('enterPinToUnlock')}</p>
            )}
          </div>

          {/* PIN Dots */}
          <div className={`flex items-center gap-4 py-1.5 ${isShaking ? 'animate-bounce' : ''}`}>
            {Array.from({ length: correctPin.length || 4 }).map((_, i) => {
              const filled = i < enteredPin.length;
              return (
                <div
                  key={i}
                  className="w-3.5 h-3.5 rounded-full border-2 transition-all duration-200"
                  style={{
                    background: filled ? 'var(--accent)' : 'var(--glass-well)',
                    borderColor: filled
                      ? 'var(--accent)'
                      : isShaking
                        ? 'var(--expense)'
                        : 'var(--glass-border)',
                    transform: filled ? 'scale(1.16)' : 'scale(1)',
                  }}
                />
              );
            })}
          </div>

          {/* Biometrics Action Button */}
          <button
            type="button"
            onClick={triggerBiometricAuth}
            disabled={isAuthenticating}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--glass-surface-strong)] hover:bg-[var(--glass-fill-pressed)] text-xs font-semibold text-[var(--fg)] border border-[var(--glass-border)] shadow-sm transition active:scale-95"
          >
            <Fingerprint
              className="w-4 h-4 animate-pulse"
              style={{ color: 'var(--income)' }}
            />
            <span>{isAuthenticating ? t('scanningBiometric') : t('unlockWithBiometric')}</span>
          </button>
        </div>

        {/* Numerical Keypad */}
        <div className="w-full max-w-xs pb-2">
          <div className="grid grid-cols-3 gap-3">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
              <button
                key={num}
                type="button"
                onClick={() => handleKeyPress(num.toString())}
                className="fg-pin-key h-16 rounded-2xl text-xl font-bold flex items-center justify-center"
              >
                {num}
              </button>
            ))}

            {/* Biometrics Shortcut Button on Keypad */}
            <button
              type="button"
              onClick={triggerBiometricAuth}
              className="fg-pin-key h-16 rounded-2xl flex flex-col items-center justify-center"
              style={{ color: 'var(--accent)' }}
              title={t('scanBiometricTitle')}
            >
              <Fingerprint className="w-6 h-6" />
              <span className="text-[9.5px] font-semibold mt-0.5 text-[var(--fg-muted)]">{t('fingerprint')}</span>
            </button>

            {/* 0 */}
            <button
              type="button"
              onClick={() => handleKeyPress('0')}
              className="fg-pin-key h-16 rounded-2xl text-xl font-bold flex items-center justify-center"
            >
              0
            </button>

            {/* Backspace */}
            <button
              type="button"
              onClick={handleDelete}
              className="fg-pin-key h-16 rounded-2xl flex items-center justify-center"
              style={{ color: 'var(--fg-muted)' }}
              title={t('backspace')}
            >
              <Delete className="w-6 h-6" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
