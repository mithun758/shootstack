"use client";
import { MotionConfig } from "motion/react";
import { duration, ease } from "./presets";

/** reducedMotion="user" drops transform animations when the OS asks for less motion; opacity fades stay. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: duration.base, ease: ease.standard }}>
      {children}
    </MotionConfig>
  );
}
