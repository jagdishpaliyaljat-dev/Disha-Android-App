import React from 'react';

export interface DishaAIIconProps {
  size?: number | string;
  className?: string;
  glow?: boolean;
}

/**
 * DishaAIIcon - Premium bot emblem for Disha AI.
 * Sleek pearl-white robot head with a deep indigo visor, glowing cyan eyes,
 * a gold antenna orb and ear pods. Bold silhouette that reads instantly
 * at FAB sizes on purple surfaces.
 */
export const DishaAIIcon: React.FC<DishaAIIconProps> = ({
  size = 24,
  className = "",
  glow = false,
}) => {
  const uid = React.useId().replace(/:/g, "");
  const shellGradId = `dishaBotShell-${uid}`;
  const visorGradId = `dishaBotVisor-${uid}`;
  const goldGradId = `dishaBotGold-${uid}`;
  const eyeGlowId = `dishaBotEyeGlow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        {/* Pearl-white to lavender robot shell */}
        <linearGradient id={shellGradId} x1="10" y1="12" x2="38" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#EDE9FE" />
          <stop offset="100%" stopColor="#C4B5FD" />
        </linearGradient>

        {/* Deep indigo glass visor */}
        <linearGradient id={visorGradId} x1="15" y1="19" x2="34" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3730A3" />
          <stop offset="55%" stopColor="#1E1B4B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>

        {/* Radiant gold antenna orb + ear pods */}
        <linearGradient id={goldGradId} x1="21" y1="3" x2="27" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF3C7" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>

        {/* Soft cyan halo behind the eyes */}
        <radialGradient id={eyeGlowId} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(24 26) scale(9)">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity={glow ? "0.78" : "0.52"} />
          <stop offset="65%" stopColor="#6366F1" stopOpacity={glow ? "0.24" : "0.10"} />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Subtle ambient ring when glow is enabled (pure SVG, zero filter cost) */}
      {glow && (
        <circle cx="24" cy="24" r="22" fill="none" stroke="#B497FF" strokeOpacity="0.32" strokeWidth="1.2" />
      )}

      {/* Antenna stem + glowing gold orb */}
      <rect x="22.8" y="8.6" width="2.4" height="5.2" rx="1.2" fill="#C4B5FD" />
      {glow && (
        <circle cx="24" cy="6" r="5.2" fill="#FDE68A" opacity="0.28" />
      )}
      <circle cx="24" cy="6" r="3.1" fill={`url(#${goldGradId})`} />
      <circle cx="22.9" cy="4.9" r="1" fill="#FFFFFF" opacity="0.92" />

      {/* Ear pods */}
      <rect x="5.2" y="24" width="5.4" height="10.5" rx="2.7" fill={`url(#${goldGradId})`} />
      <rect x="37.4" y="24" width="5.4" height="10.5" rx="2.7" fill={`url(#${goldGradId})`} />

      {/* Robot head shell */}
      <rect x="9" y="13" width="30" height="26.5" rx="11.5" fill={`url(#${shellGradId})`} />
      {/* Dome highlight */}
      <path
        d="M16.5 17.5C19 15.4 23 14.6 27 15.2"
        stroke="#FFFFFF"
        strokeOpacity="0.88"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Face visor */}
      <rect x="14.5" y="19.5" width="19" height="13.5" rx="6.7" fill={`url(#${visorGradId})`} />
      <ellipse cx="19.5" cy="22.3" rx="4" ry="1.7" fill="#FFFFFF" opacity={glow ? "0.24" : "0.16"} transform="rotate(-18 19.5 22.3)" />

      {/* Eye glow + expressive glowing eyes */}
      <circle cx="24" cy="26" r="9" fill={`url(#${eyeGlowId})`} />
      <rect x="18.6" y="23.8" width="3.2" height="4.8" rx="1.6" fill={glow ? "#7DD3FC" : "#38BDF8"} />
      <rect x="26.2" y="23.8" width="3.2" height="4.8" rx="1.6" fill={glow ? "#7DD3FC" : "#38BDF8"} />

      {/* Tiny eye catchlights */}
      <circle cx="19.6" cy="25.0" r="0.7" fill="#FFFFFF" opacity="0.85" />
      <circle cx="27.2" cy="25.0" r="0.7" fill="#FFFFFF" opacity="0.85" />

      {/* Friendly smile */}
      <path
        d="M21.2 29.6C22.6 30.9 25.4 30.9 26.8 29.6"
        stroke="#7DD3FC"
        strokeWidth="1.7"
        strokeLinecap="round"
      />

      {/* Neck collar accent */}
      <path
        d="M18.5 42.8C21.5 44.6 26.5 44.6 29.5 42.8"
        stroke="#E9D5FF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
};
