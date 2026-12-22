import { useThree } from "@react-three/fiber";
import { useEffect } from "react";

/**
 * Put this in a drawing you can only look at: a finger moving up or down
 * scrolls the page past it, and moving sideways turns it. The orbit controls
 * would keep every touch for themselves.
 */
export function LetScroll() {
  const controls = useThree((s) => s.controls) as { domElement?: HTMLElement } | null;
  useEffect(() => {
    if (controls?.domElement) controls.domElement.style.touchAction = "pan-y";
  }, [controls]);
  return null;
}
