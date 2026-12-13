import * as React from "react";
import { motion } from "motion/react";
import { springs, stagger, motionGate } from "../../lib/motion-tokens";

/**
 * Stagger entrance for admin lists/cards.
 * - Only the first `stagger.maxAnimatedItems` children animate; the rest
 *   render instantly (no long cascade on big lists).
 * - Low-end / reduced-motion devices get plain static rendering.
 * - Keys on children are preserved by mapping with the child's own key.
 */

interface StaggerListProps {
  children: React.ReactNode;
  className?: string;
}

export const AdminStaggerList: React.FC<StaggerListProps> = ({ children, className = "" }) => {
  const items = React.Children.toArray(children);
  const rich = motionGate.shouldAnimateRich();

  if (!rich) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: stagger.interval } },
      }}
    >
      {items.map((child, idx) => {
        const animated = idx < stagger.maxAnimatedItems;
        if (!animated) return <React.Fragment key={idx}>{child}</React.Fragment>;
        return (
          <motion.div
            key={idx}
            variants={{
              hidden: { opacity: 0, y: 10 },
              visible: { opacity: 1, y: 0, transition: springs.gentle },
            }}
          >
            {child}
          </motion.div>
        );
      })}
    </motion.div>
  );
};

export default AdminStaggerList;
