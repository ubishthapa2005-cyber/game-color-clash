import { POWERUP_CONFIGS } from '../shared/constants.ts';
import type { PowerUpType } from '../shared/types.ts';

interface PowerUpIconProps {
  type: PowerUpType;
  size?: number;
}

export function PowerUpIcon({ type, size = 28 }: PowerUpIconProps) {
  const cfg = POWERUP_CONFIGS[type];

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="shrink-0" aria-label={cfg.label}>
      <circle cx="20" cy="20" r="18" fill="#0F172A" />
      <circle cx="20" cy="20" r="15" fill={cfg.color} />
      {type === 'bomb' && (
        <>
          <circle cx="19" cy="23" r="7.5" fill="#0F172A" />
          <path
            d="M21 16 Q25 11 28 13"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="28.5" cy="13" r="2.8" fill="#FDE047" />
        </>
      )}
      {type === 'speed' && (
        <path
          d="M22 10 L14 21 H20 L18 30 L27 18 H21 Z"
          fill="#FFFFFF"
          stroke="#0F172A"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      )}
      {type === 'shield' && (
        <path
          d="M20 10 L28 13.5 V21 C28 25.5 24 28.5 20 30 C16 28.5 12 25.5 12 21 V13.5 Z"
          fill="#FFFFFF"
          stroke="#0F172A"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}
      {type === 'magnet' && (
        <>
          <path
            d="M14 13 V21 A6 6 0 0 0 26 21 V13"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="4.2"
            strokeLinecap="butt"
          />
          <rect x="11.9" y="11" width="4.2" height="3.5" fill="#0F172A" />
          <rect x="23.9" y="11" width="4.2" height="3.5" fill="#0F172A" />
        </>
      )}
    </svg>
  );
}
