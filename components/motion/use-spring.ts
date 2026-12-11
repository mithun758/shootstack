"use client";
import { useReducedMotion } from "motion/react";
import { duration, spring } from "./presets";

/** The house spring, or a plain 120 ms fade when the person has asked for less motion. */
export function useSpring() {
  const calm = useReducedMotion();
  return calm ? ({ duration: duration.reduced } as const) : spring;
}
