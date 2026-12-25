import React from 'react';
import { SavingsPetSpecies } from '../types';
import { PetMood, PetStageId, getPetStagesForSpecies } from '../services/petEngine';

interface SavingsPetAvatarProps {
  species: SavingsPetSpecies;
  stage: PetStageId;
  mood: PetMood;
  size?: number;
  bouncing?: boolean;
  className?: string;
}

/**
 * Painterly Chinese 3D Ink-Wash Portrait Frame rendering the exact distinct artwork
 * for Cửu Vĩ (fox) and Bạch Long (dragon) across all 8 evolution stages (Lv.1 → Lv.8),
 * layered with live mood animations, aura rings, and expressive status overlays.
 */
export const SavingsPetAvatar: React.FC<SavingsPetAvatarProps> = ({
  species,
  stage,
  mood,
  size = 168,
  bouncing = false,
  className = '',
}) => {
  const stages = getPetStagesForSpecies(species);
  const stageDef = stages.find(s => s.id === stage) || stages[0];
  const isFox = species === 'mochi-fox';
  const isHungry = mood === 'hungry' || mood === 'starving';
  const isStarving = mood === 'starving';
  const isEcstatic = mood === 'ecstatic';
  const isSleeping = mood === 'sleeping';
  const isHighTier = stageDef.level >= 7;

  const moodAnimClass = bouncing
    ? 'fg-pet-jump'
    : isStarving
      ? 'fg-pet-shiver'
      : isEcstatic
        ? 'fg-pet-joy'
        : isSleeping
          ? 'fg-pet-sleep'
          : 'fg-pet-breathe';

  const ringGradient = isHighTier
    ? 'conic-gradient(from 0deg, #fff3b0, #f59e0b, #fb7185, #fde68a, #f59e0b, #fff3b0)'
    : isFox
      ? 'conic-gradient(from 0deg, #fbcfe8, #f43f5e, #fde68a, #f9a8d4, #fbcfe8)'
      : 'conic-gradient(from 0deg, #bae6fd, #0ea5e9, #a5b4fc, #67e8f9, #bae6fd)';

  const glowColor = isHighTier
    ? 'rgba(245, 158, 11, 0.55)'
    : isFox
      ? 'rgba(244, 63, 94, 0.44)'
      : 'rgba(14, 165, 233, 0.48)';

  const compact = size < 90;

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${moodAnimClass} ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${isFox ? 'Cửu Vĩ' : 'Bạch Long'} ${stageDef.title} (${mood})`}
    >
      {/* Animated outer luminous aura */}
      <span
        aria-hidden="true"
        className="absolute -inset-1.5 rounded-full pointer-events-none"
        style={{
          background: `radial-gradient(circle, ${glowColor} 0%, transparent 72%)`,
          opacity: isStarving ? 0.4 : isEcstatic ? 1 : 0.82,
        }}
      />

      {/* Double-rimmed Jade/Gold/Sakura Portrait Frame */}
      <div
        className="fg-pet-portrait-ring w-full h-full"
        style={{
          background: ringGradient,
          padding: compact ? 2.5 : 3.5,
          boxShadow: `0 14px 30px -10px ${glowColor}, inset 0 1px 0 rgba(255,255,255,0.65)`,
        }}
      >
        <div className="relative w-full h-full rounded-full overflow-hidden bg-[#101828]">
          <img
            src={stageDef.imageSrc}
            alt={stageDef.title}
            className="w-full h-full object-cover transition-transform duration-500"
            style={{
              filter: isStarving
                ? 'saturate(0.55) brightness(0.84)'
                : isSleeping
                  ? 'brightness(0.76) saturate(0.85)'
                  : isEcstatic
                    ? 'saturate(1.18) brightness(1.06)'
                    : 'saturate(1.06)',
              transform: isEcstatic ? 'scale(1.05)' : 'scale(1.01)',
            }}
          />

          {/* Soft top-left specular dome sheen */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 28% 18%, rgba(255,255,255,0.28) 0%, transparent 45%), linear-gradient(180deg, transparent 62%, rgba(9,13,22,0.34) 100%)',
            }}
          />

          {/* Subtle golden sparkle sweep at ecstatic or Lv.7–8 */}
          {(isEcstatic || isHighTier) && !compact && (
            <div className="fg-grand-hero-sheen opacity-65" aria-hidden="true" />
          )}
        </div>
      </div>

      {/* Mood Overlay: Hungry / Starving Thought Cloud with custom SVG Golden Baozi Bun */}
      {isHungry && !bouncing && !compact && (
        <div
          className="absolute -top-1 -right-2 z-20 pointer-events-none flex items-center justify-center"
          aria-hidden="true"
        >
          <svg width="42" height="42" viewBox="0 0 42 42" className="drop-shadow-md">
            <circle cx="22" cy="18" r="15" fill="rgba(255,252,245,0.96)" stroke={isStarving ? '#e11d48' : '#d97706'} strokeWidth="2.2" />
            <circle cx="8" cy="31" r="4" fill="rgba(255,252,245,0.92)" stroke={isStarving ? '#e11d48' : '#d97706'} strokeWidth="1.2" />
            <path d="M13 21 C13 12 31 12 31 21 C31 24 13 24 13 21 Z" fill="#fef3c7" stroke="#b47d1e" strokeWidth="1.4" />
            <path d="M19 14 Q22 11 25 14 M17 16 Q20 14 22 17 M27 16 Q24 14 22 17" fill="none" stroke="#b47d1e" strokeWidth="1.1" strokeLinecap="round" />
            {isStarving && (
              <path d="M10 11 Q13 16 10 19 Q7 16 10 11 Z" fill="#38bdf8" />
            )}
          </svg>
        </div>
      )}

      {/* Compact hungry indicator dot on mini avatar */}
      {isHungry && compact && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full border-2 border-white flex items-center justify-center shadow"
          style={{ background: isStarving ? '#e11d48' : '#f59e0b' }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-white" />
        </span>
      )}

      {/* Mood Overlay: Sleeping Calligraphy Zzz */}
      {isSleeping && !compact && (
        <span
          aria-hidden="true"
          className="absolute -top-2 right-1 text-[16px] font-extrabold text-amber-200 drop-shadow fg-pet-zzz"
          style={{ fontFamily: 'Georgia, serif' }}
        >
          Zzz
        </span>
      )}

      {/* Mood Overlay: Ecstatic Radiant Sparkles */}
      {isEcstatic && !compact && (
        <svg
          aria-hidden="true"
          viewBox="0 0 180 180"
          className="absolute inset-0 w-full h-full pointer-events-none fg-pet-sparkle"
        >
          <path d="M18 38 L22 26 L26 38 L38 42 L26 46 L22 58 L18 46 L6 42 Z" fill="#fef08a" />
          <path d="M154 28 L157 18 L160 28 L170 31 L160 34 L157 44 L154 34 L144 31 Z" fill={isFox ? '#fda4af' : '#7dd3fc'} />
          <path d="M152 142 L155 134 L158 142 L166 145 L158 148 L155 156 L152 148 L144 145 Z" fill="#fde68a" />
        </svg>
      )}
    </div>
  );
};
