import { useEffect, useRef, useState } from "react";

/** Next visible length: catches up a growing target in small steps (faster the further behind), never past it. */
export function nextLength(shown: number, target: number): number {
  const behind = target - shown;
  if (behind <= 0) return Math.min(shown, target);
  return shown + Math.max(1, Math.ceil(behind / 6));
}

/** Reveals `target` progressively so streamed text flows instead of jumping in chunks. */
export function useSmoothText(target: string, tickMs = 30): string {
  const [shown, setShown] = useState(0);
  const targetRef = useRef(target);
  targetRef.current = target;

  useEffect(() => {
    const id = setInterval(() => setShown((s) => nextLength(s, targetRef.current.length)), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);

  return target.slice(0, Math.min(shown, target.length));
}
