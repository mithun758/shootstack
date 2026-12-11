"use client";
import { MotionConfig, useReducedMotion } from "motion/react";
import { duration, ease } from "./presets";

/** reducedMotion="user" drops transform animations when the OS asks for less motion; opacity fades stay. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  const calm = useReducedMotion();
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: calm ? duration.reduced : duration.base, ease: ease.standard }}>
      {children}
    </MotionConfig>
  );
}
