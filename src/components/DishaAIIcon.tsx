import React from 'react';

export interface DishaAIIconProps {
  size?: number | string;
  className?: string;
  glow?: boolean;
}

/**
 * DishaAIIcon - Premium Female AI Companion Bot Emblem for Disha AI Tutor.
 * Features a sleek cybernetic bob silhouette, glowing expressive visor eyes,
 * luminous headset accents, and a radiant gold AI crown spark.
 */
export const DishaAIIcon: React.FC<DishaAIIconProps> = ({
  size = 24,
  className = "",
  glow = false,
}) => {
  const uid = React.useId().replace(/:/g, "");
  const hairGradId = `dishaFemaleHairGrad-${uid}`;
  const visorGradId = `dishaFemaleVisorGrad-${uid}`;
  const sparkGradId = `dishaFemaleSparkGrad-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${glow ? "filter drop-shadow-[0_0_8px_rgba(245,158,11,0.45)]" : ""} ${className}`}
      aria-hidden="true"
    >
      <defs>
        {/* Sleek Pearl-Lavender to Soft Rose-Gold Hair Silhouette */}
        <linearGradient id={hairGradId} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#E9D5FF" />
          <stop offset="100%" stopColor="#FBCFE8" />
        </linearGradient>

        {/* Deep Obsidian-Indigo AI Visor */}
        <linearGradient id={visorGradId} x1="7" y1="8" x2="17" y2="17" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E1B4B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>

        {/* Radiant Gold Crown Spark */}
        <linearGradient id={sparkGradId} x1="10" y1="1.5" x2="14" y2="5.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>

      {/* Top AI Crown Spark / Hairpin */}
      <path
        d="M12 1.5C12 3.1 10.9 4.2 9.5 4.2C10.9 4.2 12 5.3 12 6.8C12 5.3 13.1 4.2 14.5 4.2C13.1 4.2 12 3.1 12 1.5Z"
        fill={`url(#${sparkGradId})`}
      />

      {/* Feminine Bob-Cut Cybernetic Hair Shell */}
      <path
        d="M5.2 12.2C5.2 7.8 8.2 5.2 12 5.2C15.8 5.2 18.8 7.8 18.8 12.2V16.4C18.8 17.8 17.7 18.8 16.5 18.8C15.9 18.8 15.5 18.5 15.3 18.1C14.4 19.3 13.3 19.9 12 19.9C10.7 19.9 9.6 19.3 8.7 18.1C8.5 18.5 8.1 18.8 7.5 18.8C6.3 18.8 5.2 17.8 5.2 16.4V12.2Z"
        fill={`url(#${hairGradId})`}
      />

      {/* Headset Ear Accents */}
      <rect x="3.5" y="10.8" width="2" height="4.4" rx="1" fill="#FDE047" />
      <rect x="18.5" y="10.8" width="2" height="4.4" rx="1" fill="#FDE047" />

      {/* Face / Glass AI Visor */}
      <path
        d="M7.4 11.6C7.4 9.6 9.3 8.3 12 8.3C14.7 8.3 16.6 9.6 16.6 11.6V13.8C16.6 16.1 14.6 17.8 12 17.8C9.4 17.8 7.4 16.1 7.4 13.8V11.6Z"
        fill={`url(#${visorGradId})`}
      />

      {/* Swept Bangs Detail */}
      <path
        d="M7.6 10.6C8.8 8.8 10.9 8.1 12.6 8.3C11.4 9.5 9.8 10.3 7.6 10.6Z"
        fill="#E9D5FF"
        opacity="0.9"
      />

      {/* Expressive Glowing Eyes with Eyelash Curve */}
      <path
        d="M9.1 12.8C9.4 12.1 10.4 12.1 10.7 12.8"
        stroke="#38BDF8"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M13.3 12.8C13.6 12.1 14.6 12.1 14.9 12.8"
        stroke="#38BDF8"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Subtle Warm Smile */}
      <path
        d="M10.7 15.1C11.3 15.6 12.7 15.6 13.3 15.1"
        stroke="#F9A8D4"
        strokeWidth="1.3"
        strokeLinecap="round"
      />

      {/* Subtle Neck / Collar */}
      <path
        d="M9.6 20.6C10.3 21.4 13.7 21.4 14.4 20.6"
        stroke="#E9D5FF"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
};
