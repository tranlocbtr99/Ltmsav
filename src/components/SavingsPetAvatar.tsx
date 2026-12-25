import React from 'react';
import { SavingsPetSpecies } from '../types';
import { PetMood, PetStageId } from '../services/petEngine';

interface SavingsPetAvatarProps {
  species: SavingsPetSpecies;
  stage: PetStageId;
  mood: PetMood;
  size?: number;
  bouncing?: boolean;
  className?: string;
}

const PALETTES: Record<
  SavingsPetSpecies,
  {
    bodyTop: string;
    bodyBottom: string;
    belly: string;
    earOuter: string;
    earInner: string;
    cheek: string;
    accent: string;
    wing: string;
    aura: string;
    stroke: string;
  }
> = {
  'mochi-fox': {
    bodyTop: '#fff4ec',
    bodyBottom: '#ffd6be',
    belly: '#ffffff',
    earOuter: '#fb923c',
    earInner: '#fecdd3',
    cheek: '#fb7185',
    accent: '#f43f5e',
    wing: '#fde68a',
    aura: 'rgba(251,146,60,0.34)',
    stroke: '#7c2d12',
  },
  'cloud-dragon': {
    bodyTop: '#eef9ff',
    bodyBottom: '#bfe8ff',
    belly: '#ffffff',
    earOuter: '#38bdf8',
    earInner: '#e0e7ff',
    cheek: '#f472b6',
    accent: '#8b5cf6',
    wing: '#a5b4fc',
    aura: 'rgba(56,189,248,0.34)',
    stroke: '#1e3a8a',
  },
};

export const SavingsPetAvatar: React.FC<SavingsPetAvatarProps> = ({
  species,
  stage,
  mood,
  size = 156,
  bouncing = false,
  className = '',
}) => {
  const p = PALETTES[species] || PALETTES['mochi-fox'];
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const isFox = species === 'mochi-fox';
  const isHungry = mood === 'hungry' || mood === 'starving';
  const isStarving = mood === 'starving';
  const isEcstatic = mood === 'ecstatic';
  const isSleeping = mood === 'sleeping';

  const bodyScale =
    stage === 'egg' ? 0.92 : stage === 'baby' ? 0.88 : stage === 'teen' ? 0.95 : stage === 'adult' ? 1.0 : 1.05;
  const moodAnimClass = bouncing
    ? 'fg-pet-jump'
    : isStarving
      ? 'fg-pet-shiver'
      : isEcstatic
        ? 'fg-pet-joy'
        : isSleeping
          ? 'fg-pet-sleep'
          : 'fg-pet-breathe';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 220 220"
      role="img"
      aria-label={`Linh thú ${isFox ? 'Mochi Hồ Ly' : 'Rồng Mây'} trạng thái ${mood}`}
      className={`overflow-visible select-none ${className}`}
    >
      <defs>
        <radialGradient id={`aura_${uid}`} cx="50%" cy="52%" r="50%">
          <stop offset="0%" stopColor={p.aura} />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </radialGradient>
        <linearGradient id={`body_${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.bodyTop} />
          <stop offset="100%" stopColor={p.bodyBottom} />
        </linearGradient>
        <linearGradient id={`gold_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
        <linearGradient id={`wing_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
          <stop offset="100%" stopColor={p.wing} stopOpacity="0.88" />
        </linearGradient>
      </defs>

      {/* Soft Aura & Floor Shadow */}
      <circle cx="110" cy="116" r={stage === 'legend' ? 96 : 82} fill={`url(#aura_${uid})`} />
      <ellipse
        cx="110"
        cy="188"
        rx={stage === 'egg' ? 42 : 54}
        ry="12"
        fill="rgba(15,23,42,0.18)"
        className="fg-pet-shadow"
      />

      {/* Orbiting prosperity ring for legend stage */}
      {stage === 'legend' && (
        <g className="fg-pet-orbit" style={{ transformOrigin: '110px 110px' }}>
          <ellipse cx="110" cy="110" rx="84" ry="26" fill="none" stroke={`url(#gold_${uid})`} strokeWidth="2.5" strokeDasharray="8 6" opacity="0.78" />
          <circle cx="194" cy="110" r="6" fill="#fef08a" stroke="#f59e0b" strokeWidth="1.5" />
          <circle cx="26" cy="110" r="4.5" fill="#7dd3fc" />
        </g>
      )}

      <g className={moodAnimClass} style={{ transformOrigin: '110px 180px' }}>
        {stage === 'egg' ? (
          /* STAGE 1: Cracking Glowing Crystal Spirit Egg */
          <g>
            <path
              d="M110 48 C148 48 164 108 158 144 C153 172 134 184 110 184 C86 184 67 172 62 144 C56 108 72 48 110 48 Z"
              fill={`url(#body_${uid})`}
              stroke={p.stroke}
              strokeWidth="2.5"
              strokeOpacity="0.22"
            />
            {/* Soft spots */}
            <circle cx="84" cy="112" r="9" fill={p.earOuter} opacity="0.32" />
            <circle cx="137" cy="96" r="11" fill={p.accent} opacity="0.22" />
            <circle cx="132" cy="148" r="8" fill={p.earOuter} opacity="0.28" />
            {/* Cute glossy shine */}
            <ellipse cx="88" cy="78" rx="10" ry="18" transform="rotate(24 88 78)" fill="#fff" opacity="0.6" />
            {/* Little crack zigzag */}
            <path
              d="M84 116 L98 106 L110 120 L124 108 L138 118"
              fill="none"
              stroke={p.stroke}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.45"
            />
            {/* Tiny sleepy/cute face peeking on egg */}
            <ellipse cx="90" cy="144" rx="8" ry="5" fill={p.cheek} opacity="0.45" />
            <ellipse cx="130" cy="144" rx="8" ry="5" fill={p.cheek} opacity="0.45" />
            {isHungry ? (
              <>
                <circle cx="96" cy="134" r="4.5" fill={p.stroke} opacity="0.8" />
                <circle cx="124" cy="134" r="4.5" fill={p.stroke} opacity="0.8" />
                <path d="M104 146 Q110 141 116 146" fill="none" stroke={p.stroke} strokeWidth="2.2" strokeLinecap="round" />
              </>
            ) : (
              <>
                <path d="M90 135 Q96 129 102 135" fill="none" stroke={p.stroke} strokeWidth="2.8" strokeLinecap="round" />
                <path d="M118 135 Q124 129 130 135" fill="none" stroke={p.stroke} strokeWidth="2.8" strokeLinecap="round" />
                <path d="M104 144 Q110 150 116 144" fill="none" stroke={p.stroke} strokeWidth="2.4" strokeLinecap="round" />
              </>
            )}
            {/* Warm golden bow ribbon */}
            <path d="M110 54 L96 42 L100 56 Z" fill={p.accent} />
            <path d="M110 54 L124 42 L120 56 Z" fill={p.accent} />
            <circle cx="110" cy="54" r="4.5" fill="#fef08a" />
          </g>
        ) : (
          /* STAGES 2–5: Full Cute Spirit Creature */
          <g transform={`translate(110 182) scale(${bodyScale}) translate(-110 -182)`}>
            {/* Wings for Legend stage */}
            {stage === 'legend' && (
              <g>
                <path
                  d="M66 126 C24 94 18 58 54 68 C72 73 74 96 76 112 Z"
                  fill={`url(#wing_${uid})`}
                  stroke={p.accent}
                  strokeWidth="1.8"
                  strokeOpacity="0.4"
                  className="fg-pet-wing-l"
                  style={{ transformOrigin: '72px 118px' }}
                />
                <path
                  d="M154 126 C196 94 202 58 166 68 C148 73 146 96 144 112 Z"
                  fill={`url(#wing_${uid})`}
                  stroke={p.accent}
                  strokeWidth="1.8"
                  strokeOpacity="0.4"
                  className="fg-pet-wing-r"
                  style={{ transformOrigin: '148px 118px' }}
                />
              </g>
            )}

            {/* Wagging fluffy tail */}
            <g className="fg-pet-tail" style={{ transformOrigin: '146px 158px' }}>
              {isFox ? (
                <>
                  <path
                    d="M142 154 C174 148 192 120 176 96 C164 82 146 102 146 128 Z"
                    fill={p.earOuter}
                  />
                  <path
                    d="M176 96 C172 90 162 96 158 110 C168 112 178 112 181 106 Z"
                    fill="#ffffff"
                  />
                </>
              ) : (
                <path
                  d="M140 156 C172 158 190 132 178 114 C168 100 154 116 152 134 C148 144 144 150 140 156 Z"
                  fill={p.earOuter}
                />
              )}
            </g>

            {/* Ears / Horns */}
            {isFox ? (
              <g>
                {/* Left Fox Ear */}
                <path d="M68 92 L58 40 L100 68 Z" fill={p.earOuter} />
                <path d="M72 86 L65 51 L92 70 Z" fill={p.earInner} />
                {/* Right Fox Ear */}
                <path d="M152 92 L162 40 L120 68 Z" fill={p.earOuter} />
                <path d="M148 86 L155 51 L128 70 Z" fill={p.earInner} />
              </g>
            ) : (
              <g>
                {/* Cute Cloud Dragon Horns & Ear Fins */}
                <path d="M76 74 C66 56 68 42 80 46 C86 48 86 60 88 68 Z" fill={`url(#gold_${uid})`} />
                <path d="M144 74 C154 56 152 42 140 46 C134 48 134 60 132 68 Z" fill={`url(#gold_${uid})`} />
                <path d="M64 96 C44 88 42 74 58 76 C68 78 72 88 74 96 Z" fill={p.earOuter} />
                <path d="M156 96 C176 88 178 74 162 76 C152 78 148 88 146 96 Z" fill={p.earOuter} />
              </g>
            )}

            {/* Golden Crown for Adult & Legend */}
            {(stage === 'adult' || stage === 'legend') && (
              <g transform="translate(110 54)">
                <path
                  d="M-20 8 L-24 -12 L-8 -2 L0 -18 L8 -2 L24 -12 L20 8 Z"
                  fill={`url(#gold_${uid})`}
                  stroke="#92400e"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                <circle cx="0" cy="-18" r="3.5" fill="#fef08a" />
                <circle cx="-11" cy="2" r="2.2" fill="#f43f5e" />
                <circle cx="0" cy="1" r="2.6" fill="#38bdf8" />
                <circle cx="11" cy="2" r="2.2" fill="#34d399" />
              </g>
            )}

            {/* Chubby Mochi Body */}
            <path
              d="M110 62 C152 62 172 96 170 138 C168 170 144 184 110 184 C76 184 52 170 50 138 C48 96 68 62 110 62 Z"
              fill={`url(#body_${uid})`}
              stroke={p.stroke}
              strokeWidth="2.4"
              strokeOpacity="0.18"
            />

            {/* Fluffy White Belly */}
            <ellipse cx="110" cy="150" rx="34" ry="26" fill={p.belly} opacity="0.9" />

            {/* Little Paws */}
            <ellipse cx="82" cy="180" rx="13" ry="8" fill={p.bodyBottom} stroke={p.stroke} strokeWidth="1.6" strokeOpacity="0.2" />
            <ellipse cx="138" cy="180" rx="13" ry="8" fill={p.bodyBottom} stroke={p.stroke} strokeWidth="1.6" strokeOpacity="0.2" />

            {/* Little Arms */}
            {isEcstatic ? (
              <>
                <ellipse cx="62" cy="128" rx="9" ry="15" transform="rotate(-38 62 128)" fill={p.bodyTop} stroke={p.stroke} strokeWidth="1.6" strokeOpacity="0.18" />
                <ellipse cx="158" cy="128" rx="9" ry="15" transform="rotate(38 158 128)" fill={p.bodyTop} stroke={p.stroke} strokeWidth="1.6" strokeOpacity="0.18" />
              </>
            ) : (
              <>
                <ellipse cx="70" cy="146" rx="9" ry="13" transform="rotate(18 70 146)" fill={p.bodyTop} stroke={p.stroke} strokeWidth="1.6" strokeOpacity="0.18" />
                <ellipse cx="150" cy="146" rx="9" ry="13" transform="rotate(-18 150 146)" fill={p.bodyTop} stroke={p.stroke} strokeWidth="1.6" strokeOpacity="0.18" />
              </>
            )}

            {/* Cozy Scarf for Teen+ stages */}
            {(stage === 'teen' || stage === 'adult' || stage === 'legend') && (
              <g>
                <path
                  d="M66 128 Q110 146 154 128 L152 140 Q110 158 68 140 Z"
                  fill={p.accent}
                />
                <path d="M128 138 L140 164 L126 160 L120 140 Z" fill={p.accent} />
                <circle cx="110" cy="144" r="5" fill="#fef08a" stroke={p.stroke} strokeWidth="1" strokeOpacity="0.3" />
              </g>
            )}

            {/* Rosy Cheeks */}
            <ellipse cx="78" cy="116" rx="10" ry="6" fill={p.cheek} opacity={isEcstatic ? 0.68 : isStarving ? 0.25 : 0.48} />
            <ellipse cx="142" cy="116" rx="10" ry="6" fill={p.cheek} opacity={isEcstatic ? 0.68 : isStarving ? 0.25 : 0.48} />

            {/* Expressive Eyes */}
            {isSleeping ? (
              <g>
                <path d="M82 104 Q91 112 100 104" fill="none" stroke={p.stroke} strokeWidth="3.2" strokeLinecap="round" />
                <path d="M120 104 Q129 112 138 104" fill="none" stroke={p.stroke} strokeWidth="3.2" strokeLinecap="round" />
              </g>
            ) : isEcstatic ? (
              <g>
                <path d="M81 106 Q91 93 101 106" fill="none" stroke={p.stroke} strokeWidth="3.6" strokeLinecap="round" />
                <path d="M119 106 Q129 93 139 106" fill="none" stroke={p.stroke} strokeWidth="3.6" strokeLinecap="round" />
              </g>
            ) : isStarving ? (
              <g>
                {/* Teary pleading eyes */}
                <circle cx="91" cy="103" r="8.5" fill={p.stroke} />
                <circle cx="129" cy="103" r="8.5" fill={p.stroke} />
                <circle cx="88" cy="100" r="3" fill="#fff" />
                <circle cx="126" cy="100" r="3" fill="#fff" />
                <circle cx="94" cy="106" r="1.8" fill="#7dd3fc" />
                <circle cx="132" cy="106" r="1.8" fill="#7dd3fc" />
                {/* Sad eyebrows */}
                <path d="M82 91 L94 88" stroke={p.stroke} strokeWidth="2.4" strokeLinecap="round" />
                <path d="M138 91 L126 88" stroke={p.stroke} strokeWidth="2.4" strokeLinecap="round" />
                {/* Tiny blue teardrop */}
                <path d="M140 109 Q145 117 140 120 Q135 117 140 109 Z" fill="#38bdf8" />
              </g>
            ) : (
              <g className="fg-pet-blink" style={{ transformOrigin: '110px 103px' }}>
                <circle cx="91" cy="103" r="8" fill={p.stroke} />
                <circle cx="129" cy="103" r="8" fill={p.stroke} />
                <circle cx="88.5" cy="99.5" r="3.2" fill="#fff" />
                <circle cx="126.5" cy="99.5" r="3.2" fill="#fff" />
                <circle cx="93.5" cy="106" r="1.4" fill="#fff" opacity="0.7" />
                <circle cx="131.5" cy="106" r="1.4" fill="#fff" opacity="0.7" />
              </g>
            )}

            {/* Tiny Cute Nose & Expressive Mouth */}
            <ellipse cx="110" cy="111" rx="3.5" ry="2.5" fill={p.stroke} opacity="0.85" />
            {isEcstatic ? (
              <path d="M99 116 Q110 130 121 116 Z" fill="#fb7185" stroke={p.stroke} strokeWidth="1.8" strokeLinejoin="round" />
            ) : isHungry ? (
              <path d="M101 120 Q105.5 115 110 119 Q114.5 115 119 120" fill="none" stroke={p.stroke} strokeWidth="2.4" strokeLinecap="round" />
            ) : isSleeping ? (
              <circle cx="110" cy="119" r="3.5" fill="#fb7185" opacity="0.75" />
            ) : (
              <path d="M100 116 Q105 123 110 117 Q115 123 120 116" fill="none" stroke={p.stroke} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            )}

            {/* Forehead sparkle / tuft */}
            {isFox ? (
              <path d="M102 68 Q110 56 118 68" fill={p.earOuter} opacity="0.85" />
            ) : (
              <circle cx="110" cy="76" r="4" fill="#fef08a" opacity="0.9" />
            )}
          </g>
        )}
      </g>

      {/* Sleeping Zzz */}
      {isSleeping && (
        <g className="fg-pet-zzz" fill="var(--accent)" fontWeight="800" fontSize="16">
          <text x="156" y="64">z</text>
          <text x="169" y="48" fontSize="20">Z</text>
        </g>
      )}

      {/* Ecstatic Floating Sparkles */}
      {isEcstatic && (
        <g>
          <path d="M40 72 L43 62 L46 72 L56 75 L46 78 L43 88 L40 78 L30 75 Z" fill="#fef08a" className="fg-pet-sparkle" />
          <path d="M178 60 L180 53 L182 60 L189 62 L182 64 L180 71 L178 64 L171 62 Z" fill="#fda4af" className="fg-pet-sparkle" />
        </g>
      )}

      {/* Hungry Thought Dot */}
      {isHungry && !bouncing && (
        <g transform="translate(158 58)">
          <circle cx="0" cy="0" r="14" fill="rgba(255,255,255,0.92)" stroke={isStarving ? '#e11d48' : '#d97706'} strokeWidth="2" />
          <circle cx="-13" cy="14" r="3.5" fill="rgba(255,255,255,0.88)" />
          <text x="0" y="5" textAnchor="middle" fontSize="14">🍪</text>
        </g>
      )}
    </svg>
  );
};
