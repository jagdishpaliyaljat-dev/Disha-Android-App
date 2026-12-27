import * as React from "react";

interface ConcentricAuraProps {
  /** Number of concentric hairline rings to render. */
  rings?: number;
  /** Diameter of the innermost ring in px. */
  innerSize?: number;
  /** Distance between adjacent rings in px. */
  step?: number;
  /** Horizontal alignment origin inside the parent container. */
  align?: "center" | "right" | "left";
  className?: string;
}

/**
 * Signature Alabaster Studio decorative background:
 * subtle 0.75px concentric circular hairline rings (#E8E5DF) for hero banners
 * and studio header panels. Strictly non-interactive and aria-hidden.
 */
export const ConcentricAura: React.FC<ConcentricAuraProps> = ({
  rings = 5,
  innerSize = 110,
  step = 62,
  align = "right",
  className = "",
}) => {
  const positionClass =
    align === "left"
      ? "left-0 -translate-x-1/4"
      : align === "center"
        ? "left-1/2 -translate-x-1/2"
        : "right-0 translate-x-1/4";

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute inset-y-0 flex items-center justify-center overflow-hidden ${positionClass} ${className}`}
    >
      <div className="relative flex items-center justify-center">
        {Array.from({ length: rings }).map((_, idx) => {
          const size = innerSize + idx * step * 2;
          return (
            <span
              key={idx}
              className="as-concentric-ring absolute rounded-full"
              style={{
                width: `${size}px`,
                height: `${size}px`,
                borderWidth: "0.75px",
                borderStyle: "solid",
                borderColor: "#E8E5DF",
                opacity: Math.max(0.28, 0.9 - idx * 0.14),
              }}
            />
          );
        })}
      </div>
    </div>
  );
};

export default ConcentricAura;
