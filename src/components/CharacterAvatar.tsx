import { CHARACTER_MAP } from '../shared/constants.ts';
import type { CharacterId } from '../shared/types.ts';

interface CharacterAvatarProps {
  characterId: CharacterId;
  size?: number;
  className?: string;
}

/**
 * Crisp inline SVG cartoon character avatar matching the Phaser 3 in-game sprite.
 * Provides non-hue-only shape distinction (cap, visor, crown, horns, headphones, halo, goggles, bandana).
 */
export function CharacterAvatar({
  characterId,
  size = 40,
  className = '',
}: CharacterAvatarProps) {
  const ch = CHARACTER_MAP[characterId];
  const gradId = `cc-grad-${characterId}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`shrink-0 ${className}`}
      aria-label={ch.name}
    >
      <defs>
        <radialGradient id={gradId} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={ch.lightColor} />
          <stop offset="60%" stopColor={ch.color} />
          <stop offset="100%" stopColor={ch.darkColor} />
        </radialGradient>
      </defs>

      {/* Body outline & sphere */}
      <circle cx="32" cy="35" r="22" fill="#0F172A" />
      <circle cx="32" cy="35" r="19" fill={`url(#${gradId})`} />

      {/* Gloss highlight */}
      <ellipse
        cx="25"
        cy="26"
        rx="7"
        ry="3.8"
        transform="rotate(-25 25 26)"
        fill="rgba(255,255,255,0.42)"
      />

      {/* Eyes */}
      <circle cx="25.5" cy="34" r="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
      <circle cx="38.5" cy="34" r="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
      <circle cx="26.2" cy="34.2" r="2" fill="#0F172A" />
      <circle cx="39.2" cy="34.2" r="2" fill="#0F172A" />

      {/* Accessory */}
      {ch.accessory === 'crown' && (
        <path
          d="M20 19 L18 8 L26 14 L32 5 L38 14 L46 8 L44 19 Z"
          fill="#FDE047"
          stroke="#0F172A"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      )}
      {ch.accessory === 'cap' && (
        <>
          <path
            d="M19 21 A13 13 0 0 1 45 21 Z"
            fill="#FFFFFF"
            stroke="#0F172A"
            strokeWidth="2.2"
          />
          <ellipse
            cx="40"
            cy="21"
            rx="10"
            ry="3.5"
            fill={ch.darkColor}
            stroke="#0F172A"
            strokeWidth="2"
          />
        </>
      )}
      {ch.accessory === 'visor' && (
        <>
          <rect x="16" y="29" width="32" height="10" rx="5" fill="#0F172A" />
          <rect x="19" y="31.5" width="26" height="4" rx="2" fill="#38BDF8" />
        </>
      )}
      {ch.accessory === 'horns' && (
        <>
          <path
            d="M19 22 L12 9 L27 17 Z"
            fill="#FDE68A"
            stroke="#0F172A"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M45 22 L52 9 L37 17 Z"
            fill="#FDE68A"
            stroke="#0F172A"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </>
      )}
      {ch.accessory === 'headphones' && (
        <>
          <path
            d="M13 33 A19 19 0 0 1 51 33"
            fill="none"
            stroke="#0F172A"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <rect
            x="8"
            y="28"
            width="8"
            height="14"
            rx="4"
            fill="#F8FAFC"
            stroke="#0F172A"
            strokeWidth="2.2"
          />
          <rect
            x="48"
            y="28"
            width="8"
            height="14"
            rx="4"
            fill="#F8FAFC"
            stroke="#0F172A"
            strokeWidth="2.2"
          />
        </>
      )}
      {ch.accessory === 'halo' && (
        <ellipse
          cx="32"
          cy="11"
          rx="12"
          ry="4"
          fill="none"
          stroke="#FDE047"
          strokeWidth="3.5"
        />
      )}
      {ch.accessory === 'goggles' && (
        <>
          <circle cx="25" cy="19" r="6" fill="#F8FAFC" stroke="#0F172A" strokeWidth="2.2" />
          <circle cx="39" cy="19" r="6" fill="#F8FAFC" stroke="#0F172A" strokeWidth="2.2" />
          <circle cx="25" cy="19" r="3" fill="#0EA5E9" />
          <circle cx="39" cy="19" r="3" fill="#0EA5E9" />
        </>
      )}
      {ch.accessory === 'bandana' && (
        <>
          <rect
            x="13"
            y="19"
            width="38"
            height="6.5"
            rx="3.2"
            fill="#FFFFFF"
            stroke="#0F172A"
            strokeWidth="2"
          />
          <path
            d="M49 22 L59 17 L56 26 Z"
            fill="#FFFFFF"
            stroke="#0F172A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}
