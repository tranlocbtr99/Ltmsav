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

const SHUIMO_PALETTES: Record<
  SavingsPetSpecies,
  {
    porcelainLight: string;
    porcelainMid: string;
    porcelainShade: string;
    inkTip: string;
    inkDeep: string;
    accent: string;
    accentLight: string;
    jade: string;
    jadeDeep: string;
    gold: string;
    goldDark: string;
    cheek: string;
    halo: string;
    irisTop: string;
    irisBottom: string;
  }
> = {
  'mochi-fox': {
    porcelainLight: '#fffdf9',
    porcelainMid: '#f6efe4',
    porcelainShade: '#dfd3c3',
    inkTip: '#2a3342',
    inkDeep: '#1b2230',
    accent: '#c8342b', // Vermilion cinnabar (Chu sa)
    accentLight: '#f08b78',
    jade: '#6ba89e',
    jadeDeep: '#2e615a',
    gold: '#f5d27a',
    goldDark: '#b47d1e',
    cheek: '#e6766d',
    halo: 'rgba(200,52,43,0.16)',
    irisTop: '#5b1e23',
    irisBottom: '#d97706',
  },
  'cloud-dragon': {
    porcelainLight: '#f4fcfa',
    porcelainMid: '#cde8e2',
    porcelainShade: '#8ebdb6',
    inkTip: '#1c3b4c',
    inkDeep: '#112633',
    accent: '#2b7a94', // Mineral cyan-ink (Thanh lam)
    accentLight: '#8cd3e3',
    jade: '#4aa38b',
    jadeDeep: '#1e5b4e',
    gold: '#f8da85',
    goldDark: '#a97316',
    cheek: '#e895a4',
    halo: 'rgba(43,122,148,0.18)',
    irisTop: '#0f2942',
    irisBottom: '#2dd4bf',
  },
};

export const SavingsPetAvatar: React.FC<SavingsPetAvatarProps> = ({
  species,
  stage,
  mood,
  size = 180,
  bouncing = false,
  className = '',
}) => {
  const p = SHUIMO_PALETTES[species] || SHUIMO_PALETTES['mochi-fox'];
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const isFox = species === 'mochi-fox';
  const isHungry = mood === 'hungry' || mood === 'starving';
  const isStarving = mood === 'starving';
  const isEcstatic = mood === 'ecstatic';
  const isSleeping = mood === 'sleeping';

  const hasScarf = stage === 'teen' || stage === 'adult' || stage === 'legend';
  const hasCrown = stage === 'adult' || stage === 'legend';
  const isLegend = stage === 'legend';

  const bodyScale =
    stage === 'egg' ? 0.94 : stage === 'baby' ? 0.88 : stage === 'teen' ? 0.94 : stage === 'adult' ? 0.98 : 1.02;

  const moodAnimClass = bouncing
    ? 'fg-pet-jump'
    : isStarving
      ? 'fg-pet-shiver'
      : isEcstatic
        ? 'fg-pet-joy'
        : isSleeping
          ? 'fg-pet-sleep'
          : 'fg-pet-breathe';

  // Tail fan count for Bạch Hồ Thủy Mặc
  const foxTailCount = stage === 'baby' ? 1 : stage === 'teen' ? 3 : stage === 'adult' ? 5 : 9;
  const tailAngles =
    foxTailCount === 1
      ? [28]
      : foxTailCount === 3
        ? [-36, 0, 36]
        : foxTailCount === 5
          ? [-56, -28, 0, 28, 56]
          : [-78, -58, -38, -19, 0, 19, 38, 58, 78];

  return (
    <svg
      width={size}
      height={Math.round(size * 0.93)}
      viewBox="0 0 280 260"
      role="img"
      aria-label={`Linh thú ${isFox ? 'Bạch Hồ Thủy Mặc' : 'Thanh Long Vân Ngọc'} trạng thái ${mood}`}
      className={`overflow-visible select-none ${className}`}
    >
      <defs>
        {/* 3D Porcelain / Jade Volumetric Body Gradient */}
        <radialGradient id={`body3d_${uid}`} cx="38%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="32%" stopColor={p.porcelainLight} />
          <stop offset="72%" stopColor={p.porcelainMid} />
          <stop offset="100%" stopColor={p.porcelainShade} />
        </radialGradient>

        {/* Ink-Wash Head / Tail Gradient */}
        <linearGradient id={`tailInk_${uid}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor={p.porcelainMid} />
          <stop offset="56%" stopColor={p.porcelainLight} />
          <stop offset="78%" stopColor={isFox ? p.accent : p.accentLight} stopOpacity={isFox ? 0.78 : 0.85} />
          <stop offset="100%" stopColor={p.inkTip} />
        </linearGradient>

        <linearGradient id={`tailGold_${uid}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor={p.porcelainMid} />
          <stop offset="52%" stopColor="#fffaf0" />
          <stop offset="82%" stopColor={p.gold} />
          <stop offset="100%" stopColor={p.accent} />
        </linearGradient>

        {/* 3D Imperial Gold */}
        <linearGradient id={`gold3d_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff6c9" />
          <stop offset="38%" stopColor={p.gold} />
          <stop offset="80%" stopColor="#d99b29" />
          <stop offset="100%" stopColor={p.goldDark} />
        </linearGradient>

        {/* 3D Carved Jade */}
        <radialGradient id={`jade3d_${uid}`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#d9f5ee" />
          <stop offset="52%" stopColor={p.jade} />
          <stop offset="100%" stopColor={p.jadeDeep} />
        </radialGradient>

        {/* Vermilion Cinnabar Silk */}
        <linearGradient id={`silk_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f26a59" />
          <stop offset="52%" stopColor={p.accent} />
          <stop offset="100%" stopColor={isFox ? '#7f1d1d' : '#164e63'} />
        </linearGradient>

        {/* Wing Mist Gradient */}
        <linearGradient id={`wing_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="55%" stopColor={isFox ? '#fde6d2' : '#c6f1ec'} stopOpacity="0.88" />
          <stop offset="100%" stopColor={p.inkTip} stopOpacity="0.58" />
        </linearGradient>

        {/* Lotus Petal 3D */}
        <linearGradient id={`lotus_${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff7f0" />
          <stop offset="55%" stopColor={isFox ? '#f5b8b0' : '#a7dfd4'} />
          <stop offset="100%" stopColor={isFox ? '#c96f68' : '#4a8f84'} />
        </linearGradient>

        {/* Detailed Iris */}
        <linearGradient id={`iris_${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.irisTop} />
          <stop offset="100%" stopColor={p.irisBottom} />
        </linearGradient>

        {/* Soft Ink Halo Glow */}
        <radialGradient id={`inkHalo_${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={p.gold} stopOpacity={isLegend ? 0.32 : 0.16} />
          <stop offset="55%" stopColor={p.halo} />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </radialGradient>

        {/* Luminous Pearl */}
        <radialGradient id={`pearl_${uid}`} cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="40%" stopColor="#fff1a8" />
          <stop offset="78%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </radialGradient>

        <filter id={`softBlur_${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
      </defs>

      {/* 1. Calligraphy Ink-Wash Brush Circle (Vòng mực loang thủy mặc) */}
      <g opacity={isStarving ? 0.55 : 0.92}>
        <circle cx="140" cy="128" r="98" fill={`url(#inkHalo_${uid})`} />
        <path
          d="M52 128 C48 70 92 28 144 30 C198 32 232 76 228 128 C224 182 184 218 134 216"
          fill="none"
          stroke={p.inkTip}
          strokeWidth={isLegend ? 9 : 6}
          strokeLinecap="round"
          strokeOpacity="0.14"
          filter={`url(#softBlur_${uid})`}
        />
        <path
          d="M64 114 C68 62 110 34 156 38 C198 42 222 80 218 124"
          fill="none"
          stroke={`url(#gold3d_${uid})`}
          strokeWidth="1.6"
          strokeDasharray="6 8"
          strokeOpacity={hasCrown ? 0.78 : 0.42}
        />
      </g>

      {/* 2. Swirling Ink-Wash Lotus & Cloud Pedestal */}
      <g>
        {/* Ambient shadow */}
        <ellipse cx="140" cy="222" rx="74" ry="15" fill={p.inkDeep} opacity="0.2" />
        {/* Back lotus petals */}
        <path d="M90 214 Q84 196 106 202 Q112 214 110 218 Z" fill={`url(#lotus_${uid})`} stroke={p.inkDeep} strokeWidth="0.9" strokeOpacity="0.25" />
        <path d="M190 214 Q196 196 174 202 Q168 214 170 218 Z" fill={`url(#lotus_${uid})`} stroke={p.inkDeep} strokeWidth="0.9" strokeOpacity="0.25" />
        {/* Carved 3D Jade Cloud Base */}
        <ellipse cx="140" cy="216" rx="64" ry="13" fill={`url(#jade3d_${uid})`} stroke={p.inkDeep} strokeWidth="1.2" strokeOpacity="0.28" />
        <ellipse cx="140" cy="213" rx="50" ry="8" fill="#ffffff" opacity="0.32" />
        {/* Front auspicious cloud curls */}
        <path
          d="M72 218 C64 208 78 202 88 210 C96 200 112 206 112 216 C100 222 82 224 72 218 Z"
          fill="#fffdf8"
          stroke={p.inkTip}
          strokeWidth="1.1"
          strokeOpacity="0.25"
        />
        <path
          d="M208 218 C216 208 202 202 192 210 C184 200 168 206 168 216 C180 222 198 224 208 218 Z"
          fill="#fffdf8"
          stroke={p.inkTip}
          strokeWidth="1.1"
          strokeOpacity="0.25"
        />
        {/* Front center lotus petals */}
        <path d="M140 206 Q128 212 132 226 Q140 230 148 226 Q152 212 140 206 Z" fill={`url(#lotus_${uid})`} stroke={p.inkDeep} strokeWidth="1" strokeOpacity="0.25" />
      </g>

      {/* 3. Main Animated 3D Spirit Creature */}
      <g className={moodAnimClass} style={{ transformOrigin: '140px 206px' }}>
        {stage === 'egg' ? (
          /* STAGE 1: Linh Noãn Thủy Mặc (Sculpted 3D Porcelain Egg on Lotus) */
          <g>
            {/* Egg shell body */}
            <path
              d="M140 66 C182 66 204 128 198 168 C192 199 170 212 140 212 C110 212 88 199 82 168 C76 128 98 66 140 66 Z"
              fill={`url(#body3d_${uid})`}
              stroke={p.inkDeep}
              strokeWidth="2"
              strokeOpacity="0.34"
            />
            {/* Ink-wash landscape swirl across eggshell */}
            <path
              d="M86 160 Q114 134 140 154 Q166 172 196 144"
              fill="none"
              stroke={p.inkTip}
              strokeWidth="6"
              strokeOpacity="0.12"
              strokeLinecap="round"
            />
            <path
              d="M92 178 Q126 156 152 174 Q174 188 192 168"
              fill="none"
              stroke={p.jade}
              strokeWidth="5"
              strokeOpacity="0.22"
              strokeLinecap="round"
            />
            {/* Luminous Golden Crack Fissures */}
            <path
              d="M106 130 L124 118 L140 134 L156 120 L174 132"
              fill="none"
              stroke={`url(#gold3d_${uid})`}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Top 3D Specular */}
            <ellipse cx="116" cy="100" rx="12" ry="22" transform="rotate(24 116 100)" fill="#ffffff" opacity="0.65" />
            {/* Vermilion Chinese Knot Ribbon */}
            <path d="M140 70 L118 54 L126 74 Z" fill={`url(#silk_${uid})`} />
            <path d="M140 70 L162 54 L154 74 Z" fill={`url(#silk_${uid})`} />
            <circle cx="140" cy="70" r="6" fill={`url(#gold3d_${uid})`} stroke={p.accent} strokeWidth="1.2" />
            {/* Cute Peeking Face */}
            <ellipse cx="116" cy="166" rx="9" ry="5" fill={p.cheek} opacity="0.48" />
            <ellipse cx="164" cy="166" rx="9" ry="5" fill={p.cheek} opacity="0.48" />
            {isHungry ? (
              <>
                <circle cx="122" cy="154" r="5.5" fill={p.inkDeep} />
                <circle cx="158" cy="154" r="5.5" fill={p.inkDeep} />
                <circle cx="120" cy="152" r="2" fill="#fff" />
                <circle cx="156" cy="152" r="2" fill="#fff" />
                <path d="M133 168 Q140 162 147 168" fill="none" stroke={p.inkDeep} strokeWidth="2.2" strokeLinecap="round" />
              </>
            ) : (
              <>
                <path d="M115 154 Q122 146 129 154" fill="none" stroke={p.inkDeep} strokeWidth="2.8" strokeLinecap="round" />
                <path d="M151 154 Q158 146 165 154" fill="none" stroke={p.inkDeep} strokeWidth="2.8" strokeLinecap="round" />
                <path d="M133 165 Q140 171 147 165" fill="none" stroke={p.inkDeep} strokeWidth="2.4" strokeLinecap="round" />
              </>
            )}
          </g>
        ) : (
          /* STAGES 2–5: Full 3D Chinese Ink-Wash Spirit Creature */
          <g transform={`translate(140 212) scale(${bodyScale}) translate(-140 -212)`}>
            {/* Floating Celestial Silk Ribbon (Tiên Dải) behind creature */}
            {hasScarf && (
              <g className="fg-pet-ribbon" style={{ transformOrigin: '140px 144px' }}>
                <path
                  d="M78 152 C42 138 30 98 62 78 C84 64 112 52 140 52 C168 52 196 64 218 78 C250 98 238 138 202 152"
                  fill="none"
                  stroke={`url(#silk_${uid})`}
                  strokeWidth={isLegend ? 8 : 6}
                  strokeLinecap="round"
                  opacity="0.86"
                />
                <path
                  d="M78 152 C42 138 30 98 62 78 C84 64 112 52 140 52 C168 52 196 64 218 78 C250 98 238 138 202 152"
                  fill="none"
                  stroke={p.gold}
                  strokeWidth="1.5"
                  strokeDasharray="10 6"
                  strokeLinecap="round"
                  opacity="0.72"
                />
              </g>
            )}

            {/* Multi-Tail Ink-Wash Fan for Bạch Hồ Thủy Mặc (1 → 3 → 5 → 9 Tails) */}
            {isFox ? (
              <g className="fg-pet-tail" style={{ transformOrigin: '140px 176px' }}>
                {tailAngles.map((deg, idx) => (
                  <g key={deg} transform={`translate(140 176) rotate(${deg})`}>
                    <path
                      d={
                        foxTailCount === 1
                          ? 'M0 0 C22 -24 38 -64 16 -96 C2 -76 -16 -36 0 0 Z'
                          : 'M0 0 C18 -26 26 -68 0 -104 C-26 -68 -18 -26 0 0 Z'
                      }
                      fill={isLegend || (hasCrown && idx % 2 === 1) ? `url(#tailGold_${uid})` : `url(#tailInk_${uid})`}
                      stroke={p.inkDeep}
                      strokeWidth="1.2"
                      strokeOpacity="0.3"
                    />
                    <path
                      d="M0 -18 L0 -78"
                      stroke="#ffffff"
                      strokeWidth="1.4"
                      strokeOpacity="0.45"
                      strokeLinecap="round"
                    />
                  </g>
                ))}
              </g>
            ) : (
              /* Serpentine Ink-Jade Dragon Tail & Celestial Wings */
              <g>
                {isLegend && (
                  <g>
                    <path
                      d="M92 146 C36 108 26 62 72 72 C90 78 96 102 98 124 Z"
                      fill={`url(#wing_${uid})`}
                      stroke={p.goldDark}
                      strokeWidth="1.6"
                      strokeOpacity="0.55"
                      className="fg-pet-wing-l"
                      style={{ transformOrigin: '96px 136px' }}
                    />
                    <path
                      d="M188 146 C244 108 254 62 208 72 C190 78 184 102 182 124 Z"
                      fill={`url(#wing_${uid})`}
                      stroke={p.goldDark}
                      strokeWidth="1.6"
                      strokeOpacity="0.55"
                      className="fg-pet-wing-r"
                      style={{ transformOrigin: '184px 136px' }}
                    />
                  </g>
                )}
                <g className="fg-pet-tail" style={{ transformOrigin: '176px 180px' }}>
                  <path
                    d="M170 182 C214 186 244 150 228 118 C218 98 200 108 206 128 C210 144 196 164 172 162 Z"
                    fill={`url(#tailInk_${uid})`}
                    stroke={p.inkDeep}
                    strokeWidth="1.5"
                    strokeOpacity="0.32"
                  />
                  {/* Golden dragon tail flame tuft */}
                  <path
                    d="M226 118 C238 106 232 90 218 96 C214 84 202 92 208 106 Z"
                    fill={`url(#gold3d_${uid})`}
                    stroke={p.goldDark}
                    strokeWidth="1"
                  />
                </g>
              </g>
            )}

            {/* Ears / Branched Jade Antlers */}
            {isFox ? (
              <g className={isStarving ? 'fg-pet-ear-droop' : ''}>
                {/* Left Tall Ink-Tipped Fox Ear */}
                <path d="M98 112 L84 48 L128 84 Z" fill={`url(#body3d_${uid})`} stroke={p.inkDeep} strokeWidth="1.8" strokeOpacity="0.34" strokeLinejoin="round" />
                <path d="M84 48 L96 74 L106 66 Z" fill={p.inkTip} opacity="0.88" />
                <path d="M101 102 L93 64 L120 86 Z" fill={p.accent} opacity="0.72" />
                {/* Right Tall Ink-Tipped Fox Ear */}
                <path d="M182 112 L196 48 L152 84 Z" fill={`url(#body3d_${uid})`} stroke={p.inkDeep} strokeWidth="1.8" strokeOpacity="0.34" strokeLinejoin="round" />
                <path d="M196 48 L184 74 L174 66 Z" fill={p.inkTip} opacity="0.88" />
                <path d="M179 102 L187 64 L160 86 Z" fill={p.accent} opacity="0.72" />
                {/* Little gold ear tassel rings for Adult+ */}
                {hasCrown && (
                  <>
                    <circle cx="88" cy="78" r="3" fill={`url(#gold3d_${uid})`} />
                    <circle cx="192" cy="78" r="3" fill={`url(#gold3d_${uid})`} />
                  </>
                )}
              </g>
            ) : (
              <g>
                {/* Branched Golden-Jade Dragon Antlers */}
                <path
                  d="M110 88 C100 66 94 48 106 38 M100 64 L88 56"
                  fill="none"
                  stroke={`url(#gold3d_${uid})`}
                  strokeWidth="6.5"
                  strokeLinecap="round"
                />
                <path
                  d="M170 88 C180 66 186 48 174 38 M180 64 L192 56"
                  fill="none"
                  stroke={`url(#gold3d_${uid})`}
                  strokeWidth="6.5"
                  strokeLinecap="round"
                />
                {/* Jade cloud ear fins */}
                <path d="M92 116 C64 106 58 84 82 88 C94 90 98 104 102 114 Z" fill={`url(#jade3d_${uid})`} stroke={p.inkDeep} strokeWidth="1.4" strokeOpacity="0.3" />
                <path d="M188 116 C216 106 222 84 198 88 C186 90 182 104 178 114 Z" fill={`url(#jade3d_${uid})`} stroke={p.inkDeep} strokeWidth="1.4" strokeOpacity="0.3" />
              </g>
            )}

            {/* 3D Ornate Imperial Crown / Phoenix Hairpin (Adult & Legend) */}
            {hasCrown && (
              <g transform="translate(140 70)">
                <path
                  d="M-24 10 L-28 -10 L-10 0 L0 -22 L10 0 L28 -10 L24 10 Z"
                  fill={`url(#gold3d_${uid})`}
                  stroke={p.goldDark}
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
                <circle cx="0" cy="-22" r="4.5" fill={`url(#jade3d_${uid})`} stroke={p.gold} strokeWidth="1.2" />
                <circle cx="-13" cy="2" r="2.8" fill={p.accent} />
                <circle cx="0" cy="1" r="3.4" fill={`url(#jade3d_${uid})`} />
                <circle cx="13" cy="2" r="2.8" fill={p.accent} />
              </g>
            )}

            {/* Sculpted 3D Body (Plump Porcelain/Jade Silhouette) */}
            <path
              d="M140 78 C182 78 202 116 198 160 C194 196 172 212 140 212 C108 212 86 196 82 160 C78 116 98 78 140 78 Z"
              fill={`url(#body3d_${uid})`}
              stroke={p.inkDeep}
              strokeWidth="2.1"
              strokeOpacity="0.3"
            />
            {/* Soft specular highlight dome */}
            <ellipse cx="116" cy="98" rx="22" ry="12" transform="rotate(-18 116 98)" fill="#ffffff" opacity="0.58" />

            {/* Soft Belly / Golden Dragon Scales */}
            <ellipse cx="140" cy="178" rx="34" ry="26" fill={isFox ? '#ffffff' : '#fef3c7'} opacity="0.88" />
            {!isFox && (
              <g stroke={p.goldDark} strokeWidth="1" strokeOpacity="0.32" fill="none">
                <path d="M118 166 Q140 174 162 166" />
                <path d="M112 178 Q140 186 168 178" />
                <path d="M118 190 Q140 198 162 190" />
              </g>
            )}

            {/* Sculpted Fluffy Paws */}
            <ellipse cx="110" cy="206" rx="14" ry="8.5" fill={`url(#body3d_${uid})`} stroke={p.inkDeep} strokeWidth="1.5" strokeOpacity="0.28" />
            <ellipse cx="170" cy="206" rx="14" ry="8.5" fill={`url(#body3d_${uid})`} stroke={p.inkDeep} strokeWidth="1.5" strokeOpacity="0.28" />

            {/* Arms (Raised joyfully when ecstatic!) */}
            {isEcstatic ? (
              <>
                <ellipse cx="86" cy="148" rx="10" ry="17" transform="rotate(-42 86 148)" fill={`url(#body3d_${uid})`} stroke={p.inkDeep} strokeWidth="1.5" strokeOpacity="0.26" />
                <ellipse cx="194" cy="148" rx="10" ry="17" transform="rotate(42 194 148)" fill={`url(#body3d_${uid})`} stroke={p.inkDeep} strokeWidth="1.5" strokeOpacity="0.26" />
              </>
            ) : (
              <>
                <ellipse cx="98" cy="172" rx="10" ry="15" transform="rotate(18 98 172)" fill={`url(#body3d_${uid})`} stroke={p.inkDeep} strokeWidth="1.5" strokeOpacity="0.26" />
                <ellipse cx="182" cy="172" rx="10" ry="15" transform="rotate(-18 182 172)" fill={`url(#body3d_${uid})`} stroke={p.inkDeep} strokeWidth="1.5" strokeOpacity="0.26" />
              </>
            )}

            {/* Flowing Dragon Cheek Whiskers */}
            {!isFox && (
              <g fill="none" stroke={p.goldDark} strokeWidth="1.8" strokeLinecap="round" opacity="0.72">
                <path d="M98 134 C78 132 68 144 62 156" />
                <path d="M182 134 C202 132 212 144 218 156" />
              </g>
            )}

            {/* Vermilion Cloud Collar + Carved Jade Pendant (Ngọc Bội) */}
            {hasScarf && (
              <g>
                <path
                  d="M90 148 Q140 168 190 148 L186 162 Q140 182 94 162 Z"
                  fill={`url(#silk_${uid})`}
                  stroke={p.gold}
                  strokeWidth="1.2"
                />
                {/* Jade Bi Disc Pendant + Gold Tassel */}
                <circle cx="140" cy="168" r="10.5" fill={`url(#jade3d_${uid})`} stroke={`url(#gold3d_${uid})`} strokeWidth="2.2" />
                <circle cx="140" cy="168" r="3" fill="#fffaf0" opacity="0.85" />
                <path d="M140 179 L140 193" stroke={p.accent} strokeWidth="2.2" strokeLinecap="round" />
                <path d="M137 192 L140 202 L143 192 Z" fill={`url(#gold3d_${uid})`} />
              </g>
            )}

            {/* Forehead Cinnabar Lotus Mark (Hoa Điền) */}
            {isFox ? (
              <g transform="translate(140 94)">
                <path d="M0 -8 C3 -3 4 2 0 6 C-4 2 -3 -3 0 -8 Z" fill={p.accent} />
                <path d="M-7 -1 C-3 -2 -1 2 -3 5 C-6 4 -8 1 -7 -1 Z" fill={p.accentLight} />
                <path d="M7 -1 C3 -2 1 2 3 5 C6 4 8 1 7 -1 Z" fill={p.accentLight} />
                <circle cx="0" cy="0" r="1.4" fill={p.gold} />
              </g>
            ) : (
              <g transform="translate(140 96)">
                <circle cx="0" cy="0" r="5" fill={`url(#gold3d_${uid})`} opacity="0.92" />
                <circle cx="0" cy="0" r="2.2" fill="#ffffff" />
              </g>
            )}

            {/* Rosy Guofeng Cheeks */}
            <ellipse cx="105" cy="136" rx="11" ry="6" fill={p.cheek} opacity={isEcstatic ? 0.62 : isStarving ? 0.22 : 0.42} />
            <ellipse cx="175" cy="136" rx="11" ry="6" fill={p.cheek} opacity={isEcstatic ? 0.62 : isStarving ? 0.22 : 0.42} />

            {/* Expressive Guofeng Eyes */}
            {isSleeping ? (
              <g>
                <path d="M108 122 Q118 130 128 122" fill="none" stroke={p.inkDeep} strokeWidth="3.2" strokeLinecap="round" />
                <path d="M152 122 Q162 130 172 122" fill="none" stroke={p.inkDeep} strokeWidth="3.2" strokeLinecap="round" />
              </g>
            ) : isEcstatic ? (
              <g>
                <path d="M107 124 Q118 109 129 124" fill="none" stroke={p.inkDeep} strokeWidth="3.6" strokeLinecap="round" />
                <path d="M151 124 Q162 109 173 124" fill="none" stroke={p.inkDeep} strokeWidth="3.6" strokeLinecap="round" />
              </g>
            ) : (
              <g className="fg-pet-blink" style={{ transformOrigin: '140px 122px' }}>
                {/* Left eye */}
                <ellipse cx="118" cy="122" rx="9.5" ry="11" fill={`url(#iris_${uid})`} />
                <ellipse cx="118" cy="124" rx="5.5" ry="6.5" fill={p.inkDeep} />
                <circle cx="114.5" cy="117.5" r="3.6" fill="#ffffff" />
                <circle cx="121" cy="127" r="1.7" fill={isStarving ? '#7dd3fc' : '#fef08a'} />
                <path d="M107 116 Q118 107 129 116" fill="none" stroke={p.inkDeep} strokeWidth="2.8" strokeLinecap="round" />
                {/* Right eye */}
                <ellipse cx="162" cy="122" rx="9.5" ry="11" fill={`url(#iris_${uid})`} />
                <ellipse cx="162" cy="124" rx="5.5" ry="6.5" fill={p.inkDeep} />
                <circle cx="158.5" cy="117.5" r="3.6" fill="#ffffff" />
                <circle cx="165" cy="127" r="1.7" fill={isStarving ? '#7dd3fc' : '#fef08a'} />
                <path d="M151 116 Q162 107 173 116" fill="none" stroke={p.inkDeep} strokeWidth="2.8" strokeLinecap="round" />
                {/* Sad eyebrows & teardrop when starving */}
                {isStarving && (
                  <>
                    <path d="M108 107 L122 102" stroke={p.inkDeep} strokeWidth="2.2" strokeLinecap="round" />
                    <path d="M172 107 L158 102" stroke={p.inkDeep} strokeWidth="2.2" strokeLinecap="round" />
                    <path d="M173 130 Q179 140 173 144 Q167 140 173 130 Z" fill="#38bdf8" opacity="0.92" />
                  </>
                )}
              </g>
            )}

            {/* Delicate Nose & Expressive Mouth */}
            <path d="M137 130 L143 130 L140 133.5 Z" fill={p.accent} opacity="0.82" />
            {isEcstatic ? (
              <path d="M129 137 Q140 151 151 137 Z" fill={p.cheek} stroke={p.inkDeep} strokeWidth="1.6" strokeLinejoin="round" />
            ) : isHungry ? (
              <path d="M131 142 Q135.5 137 140 141 Q144.5 137 149 142" fill="none" stroke={p.inkDeep} strokeWidth="2.2" strokeLinecap="round" />
            ) : isSleeping ? (
              <circle cx="140" cy="141" r="3" fill={p.cheek} opacity="0.8" />
            ) : (
              <path d="M130 137 Q135 144 140 138 Q145 144 150 137" fill="none" stroke={p.inkDeep} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            )}

            {/* Floating Luminous Prosperity Pearl (Long Châu) for Dragon Teen+ */}
            {!isFox && hasScarf && (
              <g className="fg-pet-pearl" style={{ transformOrigin: '216px 150px' }}>
                <circle cx="216" cy="150" r="14" fill="#fef08a" opacity="0.28" filter={`url(#softBlur_${uid})`} />
                <circle cx="216" cy="150" r="9.5" fill={`url(#pearl_${uid})`} stroke="#fff6c9" strokeWidth="1" />
                <circle cx="212.5" cy="146.5" r="2.6" fill="#ffffff" opacity="0.9" />
              </g>
            )}
          </g>
        )}
      </g>

      {/* 4. Custom SVG Golden Steamed Bun / Mooncake Thought Cloud when Hungry */}
      {isHungry && !bouncing && (
        <g transform="translate(214 68)">
          <circle cx="0" cy="0" r="18" fill="rgba(255,252,245,0.95)" stroke={isStarving ? p.accent : p.goldDark} strokeWidth="2" />
          <circle cx="-18" cy="16" r="4.5" fill="rgba(255,252,245,0.9)" stroke={p.goldDark} strokeWidth="1" />
          {/* Custom SVG Baozi / Steamed Bun */}
          <path d="M-9 5 C-9 -4 9 -4 9 5 C9 8 -9 8 -9 5 Z" fill="#fef3c7" stroke="#b47d1e" strokeWidth="1.2" />
          <path d="M-3 -2 Q0 -5 3 -2 M-5 0 Q-2 -2 0 1 M5 0 Q2 -2 0 1" fill="none" stroke="#b47d1e" strokeWidth="1" strokeLinecap="round" />
          <circle cx="-3" cy="3" r="1" fill="#f59e0b" />
          <circle cx="3" cy="3" r="1" fill="#f59e0b" />
        </g>
      )}

      {/* 5. Sleeping Calligraphy Zzz */}
      {isSleeping && (
        <g className="fg-pet-zzz" fill={p.goldDark} fontFamily="Georgia, serif" fontWeight="700" fontSize="18">
          <text x="200" y="76">z</text>
          <text x="216" y="54" fontSize="24">Z</text>
        </g>
      )}

      {/* 6. Ecstatic Golden Lotus Petals & Sparkles */}
      {isEcstatic && (
        <g className="fg-pet-sparkle">
          <path d="M46 84 L50 72 L54 84 L66 88 L54 92 L50 104 L46 92 L34 88 Z" fill={p.gold} />
          <path d="M226 68 L229 59 L232 68 L241 71 L232 74 L229 83 L226 74 L217 71 Z" fill={p.accentLight} />
        </g>
      )}
    </svg>
  );
};
