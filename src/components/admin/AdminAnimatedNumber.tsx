import * as React from "react";
import { AnimatedNumber, type AnimatedNumberProps } from "../ui/AnimatedNumber";

interface AdminAnimatedNumberProps {
  value: number;
  /** Format the current (animating) value for display. Default: Indian locale grouping. */
  format?: AnimatedNumberProps["format"];
  className?: string;
}

/**
 * Backward-compatible admin wrapper around shared `AnimatedNumber`.
 */
export const AdminAnimatedNumber: React.FC<AdminAnimatedNumberProps> = ({
  value,
  format,
  className = "",
}) => {
  return <AnimatedNumber value={value} format={format} className={className} />;
};

export default AdminAnimatedNumber;
