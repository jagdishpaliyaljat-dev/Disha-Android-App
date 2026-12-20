import React, { useState, useEffect } from "react";
import { User } from "lucide-react";

export interface UserAvatarProps {
  name?: string | null;
  photoURL?: string | null;
  className?: string;
  sizeClassName?: string;
  showBorder?: boolean;
  alt?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name = "Scholar",
  photoURL,
  className = "",
  sizeClassName = "w-full h-full",
  showBorder = false,
  alt,
}) => {
  const [imgError, setImgError] = useState(false);
  const displayName = (name && name.trim()) || "Scholar";

  // Reset error state if photoURL or name changes
  useEffect(() => {
    setImgError(false);
  }, [photoURL, name]);

  // Extract clean first character/initial
  // Grapheme-safe initial: spread iterates code points, so emoji/surrogate
     // pairs and Devanagari base characters are never split in half.
     const initial = ([...displayName.trim()][0] ?? "").toUpperCase();

  // Privacy/offline: never seed a remote avatar service with the user's name.
  // Without a photoURL the local gradient initial renders (works offline).
  const imageSource = photoURL || null;

  // Deterministic vibrant gradient based on name
  const getGradient = (str: string) => {
    const gradients = [
      "from-disha-purple to-disha-purple-light",
      "from-disha-purple-deep to-disha-purple",
      "from-[#047857] to-[#10B981]",
      "from-[#B45309] to-[#F59E0B]",
      "from-ink-600 to-ink-900",
      "from-[#BE123C] to-[#E11D48]",
    ];
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const idx = Math.abs(hash) % gradients.length;
    return gradients[idx];
  };

  const bgGradient = getGradient(displayName);

  return (
    <div
      className={`relative inline-flex items-center justify-center overflow-hidden rounded-full select-none shrink-0 ${sizeClassName} ${className} ${
        showBorder ? "ring-2 ring-disha-purple/40" : ""
      }`}
    >
      {imageSource && !imgError ? (
        <img
          src={imageSource}
          alt={alt || displayName}
          width={48}
          height={48}
          className={
            imageSource.includes("dicebear.com")
              ? "w-full h-full object-contain object-center"
              : "w-full h-full object-cover"
          }
          loading="lazy"
          decoding="async"
          crossOrigin="anonymous"
          onError={() => setImgError(true)}
        />
      ) : (
        /* Bulletproof Local Fallback: Always renders offline with zero dependencies */
        <div
          className={`w-full h-full flex items-center justify-center bg-gradient-to-br ${bgGradient} text-white font-semibold text-sm sm:text-base uppercase tracking-tight shadow-inner`}
        >
          {initial ? (
            <span>{initial}</span>
          ) : (
            <User className="w-1/2 h-1/2 text-white/90" />
          )}
        </div>
      )}
    </div>
  );
};

export default UserAvatar;
