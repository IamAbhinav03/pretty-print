import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";

import { Sprite } from "../pixel/sprite";

import { Creature, creatureName, useReducedMotion } from "./creature";
import type { Pose } from "./genome";
import "./creature.css";

/*
 * Your own creature, out for a walk along the bottom of the page.
 *
 * Put <Buddy seed={me.code} /> in a box with `position: relative` (or fixed)
 * whose bottom edge is the floor. It wanders the full width of that box,
 * naps after 30 s with nothing happening, hops and shows a heart when
 * clicked, and can be picked up and dropped. cheerBuddy() and sadBuddy()
 * from anywhere make it react. With reduced motion it sits still in the
 * bottom-right corner.
 */

type Mood = "cheer" | "sad";
const EVENT = "pp:buddy";

/** Make the buddy cheer, with confetti: a print was sent, a plate finished. */
export const cheerBuddy = () => window.dispatchEvent(new CustomEvent<Mood>(EVENT, { detail: "cheer" }));
/** Make the buddy sad for a moment: something failed. */
export const sadBuddy = () => window.dispatchEvent(new CustomEvent<Mood>(EVENT, { detail: "sad" }));

type Mode = "idle" | "walk" | "sleep" | "hop" | "drag" | "fall" | "cheer" | "sad";
const POSE: Record<Mode, Pose> = { idle: "idle", walk: "walk", sleep: "sleep", hop: "hop", drag: "hop", fall: "hop", cheer: "cheer", sad: "sad" };

/** px per second */
const SPEED = 40;
/** px per second², pulling it back to the floor */
const GRAVITY = 1900;
const SLEEP_AFTER = 30_000;
const MOOD_FOR = 2000;
/** How often it checks whether it is standing on a button. */
const LOOK_EVERY = 350;
/** Things it must never stand on: it lets clicks through and walks off. */
const CONTROLS = "button, a[href], input, select, textarea, label, summary, [role=button], [role=tab], [role=checkbox], [role=switch], [role=combobox], [tabindex]:not([tabindex='-1'])";

type Fx = { id: number; kind: "z" | "heart" | "confetti"; x: number; y: number; style?: CSSProperties };

const HEART = [".rr.rr.", "rErrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."];
const HEART_COLOURS = { r: "#ff5c8a", E: "#ffd1e0" };
const ZED = ["zzzz", "..z.", ".z..", "zzzz"];
const ZED_COLOURS = { z: "#7b7a99" };
const CONFETTI = ["#f2552c", "#ffd23f", "#23a26d", "#3b5bdb", "#ff8fab", "#7c5cff"];

export function Buddy({ seed, size = 72 }: { seed: string; size?: number }) {
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLSpanElement>(null);
  const [pose, setPose] = useState<Pose>("idle");
  const [facing, setFacing] = useState<1 | -1>(1);
  const [dragging, setDragging] = useState(false);
  const [fx, setFx] = useState<Fx[]>([]);
  const fxId = useRef(0);

  const sim = useRef({
    x: 0,
    /** Height above the floor. */
    y: 0,
    vy: 0,
    mode: "idle" as Mode,
    target: 0,
    /** When to set off walking again. */
    next: 0,
    /** When a cheer or a sulk ends. */
    until: 0,
    nextZ: 0,
    lastActive: performance.now(),
    width: 0,
    press: null as null | { x: number; y: number; moved: boolean },
    placed: false,
    nextLook: 0,
    shy: false,
  });

  /** Move it on screen. The shadow stays on the floor and shrinks as it rises. */
  const place = useCallback(() => {
    const { x, y } = sim.current;
    if (box.current) box.current.style.transform = `translate3d(${x}px, ${-y}px, 0)`;
    if (shadow.current) shadow.current.style.transform = `translateY(${y}px) scaleX(${Math.max(0.45, 1 - y / 160)})`;
  }, []);

  const setMode = useCallback((mode: Mode) => {
    sim.current.mode = mode;
    setPose(POSE[mode]);
  }, []);

  const spawn = useCallback((kind: Fx["kind"], count = 1) => {
    const s = sim.current;
    const items: Fx[] = Array.from({ length: count }, (_, i) => {
      fxId.current += 1;
      const id = fxId.current;
      if (kind === "confetti") {
        const angle = -Math.PI / 2 + (i / (count - 1) - 0.5) * 2.4;
        const reach = 34 + (i % 3) * 12;
        return {
          id,
          kind,
          x: s.x + size / 2,
          y: s.y + size * 0.6,
          style: {
            background: CONFETTI[i % CONFETTI.length],
            "--dx": `${Math.cos(angle) * reach}px`,
            "--dy": `${Math.sin(angle) * reach}px`,
            "--rot": `${(i % 2 ? 1 : -1) * 200}deg`,
          } as CSSProperties,
        };
      }
      return { id, kind, x: s.x + size * (kind === "z" ? 0.68 : 0.42), y: s.y + size * (kind === "z" ? 0.62 : 0.86), style: { "--dx": `${kind === "z" ? 12 : 0}px` } as CSSProperties };
    });
    setFx((list) => [...list, ...items]);
    const life = kind === "z" ? 1700 : 1000;
    setTimeout(() => setFx((list) => list.filter((f) => !items.some((i) => i.id === f.id))), life);
  }, [size]);

  /* ----- how wide the floor is ----- */
  useEffect(() => {
    const parent = box.current?.parentElement;
    if (!parent) return;
    const measure = () => {
      const s = sim.current;
      s.width = parent.clientWidth;
      const maxX = Math.max(0, s.width - size);
      if (!s.placed || reduced) {
        // Start somewhere along the right, out of the way of most content.
        s.x = reduced ? Math.max(0, maxX - 8) : maxX * (0.55 + Math.random() * 0.35);
        s.placed = true;
      }
      s.x = Math.min(s.x, maxX);
      place();
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(parent);
    return () => watch.disconnect();
  }, [size, reduced, place]);

  /* ----- noticing people ----- */
  useEffect(() => {
    if (reduced) return;
    const active = () => {
      const s = sim.current;
      s.lastActive = performance.now();
      if (s.mode === "sleep") {
        // Waking up with a start.
        s.vy = 300;
        s.next = performance.now() + 1500;
        setMode("hop");
      }
    };
    const mood = (event: Event) => {
      const s = sim.current;
      const kind = (event as CustomEvent<Mood>).detail;
      if (s.mode === "drag") return;
      s.lastActive = performance.now();
      s.until = performance.now() + MOOD_FOR;
      if (kind === "cheer") {
        s.vy = 340;
        spawn("confetti", 8);
      }
      setMode(kind);
    };
    const events = ["pointermove", "pointerdown", "keydown", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, active, { passive: true }));
    window.addEventListener(EVENT, mood);
    return () => {
      events.forEach((e) => window.removeEventListener(e, active));
      window.removeEventListener(EVENT, mood);
    };
  }, [reduced, setMode, spawn]);

  /**
   * Never block the page. If a button, link or field is under it, clicks go
   * straight through, it fades back, and it wanders off somewhere else.
   */
  const lookAround = useCallback(
    (maxX: number) => {
      const s = sim.current;
      const el = box.current;
      if (!el || s.mode === "drag" || s.mode === "fall" || s.mode === "hop") return;
      const r = el.getBoundingClientRect();
      // A 3 × 3 grid over its body: head, middle and feet.
      const points: [number, number][] = [];
      for (const fy of [0.25, 0.55, 0.85]) for (const fx of [0.25, 0.5, 0.75]) points.push([r.left + r.width * fx, r.top + r.height * fy]);
      let blocking: Element | null = null;
      for (const [x, y] of points) {
        const under = document.elementsFromPoint(x, y).find((n) => !el.contains(n));
        const control = under?.closest(CONTROLS);
        if (control && !el.contains(control)) {
          blocking = control;
          break;
        }
      }
      const shy = Boolean(blocking);
      if (shy !== s.shy) {
        s.shy = shy;
        el.style.pointerEvents = shy ? "none" : "auto";
        el.dataset.shy = String(shy);
      }
      if (!blocking || reduced || s.mode === "cheer" || s.mode === "sad") return;
      // Walk to whichever side of the control has more room.
      const c = blocking.getBoundingClientRect();
      const floor = el.parentElement?.getBoundingClientRect().left ?? 0;
      const left = c.left - floor - size - 16;
      const right = c.right - floor + 16;
      const target = left > maxX - right ? left : right;
      if (s.mode === "walk" && Math.abs(s.target - target) < 4) return;
      s.target = Math.max(0, Math.min(maxX, target));
      s.lastActive = performance.now();
      setFacing(s.target >= s.x ? 1 : -1);
      setMode("walk");
    },
    [reduced, setMode, size],
  );

  /* ----- the walk: one loop, paused while the page is hidden ----- */
  useEffect(() => {
    if (reduced) {
      setMode("idle");
      return;
    }
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = sim.current;
      const maxX = Math.max(0, s.width - size);
      const sleepy = now - s.lastActive > SLEEP_AFTER;

      switch (s.mode) {
        case "idle":
          if (sleepy) {
            setMode("sleep");
            s.nextZ = now + 600;
          } else if (now > s.next && maxX > 80) {
            // Off somewhere new, at least a little way away.
            let target = Math.random() * maxX;
            if (Math.abs(target - s.x) < 60) target = s.x > maxX / 2 ? s.x - 80 - Math.random() * 120 : s.x + 80 + Math.random() * 120;
            s.target = Math.max(0, Math.min(maxX, target));
            setFacing(s.target >= s.x ? 1 : -1);
            setMode("walk");
          }
          break;
        case "walk": {
          const gap = s.target - s.x;
          const move = Math.sign(gap) * SPEED * dt;
          if (Math.abs(gap) <= Math.abs(move)) {
            s.x = s.target;
            // Sometimes a long sit, sometimes a short one.
            s.next = now + (Math.random() < 0.3 ? 7000 + Math.random() * 6000 : 2000 + Math.random() * 3500);
            setMode("idle");
          } else {
            s.x += move;
          }
          if (sleepy) setMode("sleep");
          break;
        }
        case "sleep":
          if (now > s.nextZ) {
            spawn("z");
            s.nextZ = now + 1300;
          }
          break;
        case "cheer":
        case "sad":
        case "hop":
        case "fall": {
          if (s.y > 0 || s.vy > 0) {
            s.vy -= GRAVITY * dt;
            s.y += s.vy * dt;
          }
          if (s.y <= 0) {
            s.y = 0;
            if (s.mode === "fall" && s.vy < -280) {
              // One small bounce on landing.
              s.vy = -s.vy * 0.32;
            } else if (s.mode === "cheer" && now < s.until - 350) {
              s.vy = 300;
            } else {
              s.vy = 0;
              if (s.mode === "hop" || s.mode === "fall" || now >= s.until) {
                if (s.mode !== "hop" && s.mode !== "fall") s.next = now + 1200;
                setMode("idle");
              }
            }
          }
          break;
        }
        case "drag":
          break;
      }

      if (now > s.nextLook) {
        s.nextLook = now + LOOK_EVERY;
        lookAround(maxX);
      }

      s.x = Math.max(0, Math.min(maxX, s.x));
      place();
      raf = requestAnimationFrame(step);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(step);
    };
    const visible = () => (document.hidden ? cancelAnimationFrame(raf) : start());
    sim.current.next = performance.now() + 1500;
    start();
    document.addEventListener("visibilitychange", visible);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [reduced, size, setMode, spawn, place, lookAround]);

  /* Sitting still (reduced motion) it still must not block a button. */
  useEffect(() => {
    if (!reduced) return;
    const timer = window.setInterval(() => lookAround(0), LOOK_EVERY * 2);
    return () => window.clearInterval(timer);
  }, [reduced, lookAround]);

  /* ----- clicking and carrying ----- */

  const hop = () => {
    const s = sim.current;
    if (s.mode === "drag") return;
    s.lastActive = performance.now();
    s.vy = 430;
    spawn("heart");
    setMode("hop");
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (reduced || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    sim.current.press = { x: e.clientX, y: e.clientY, moved: false };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = sim.current;
    if (!s.press) return;
    if (!s.press.moved && Math.hypot(e.clientX - s.press.x, e.clientY - s.press.y) < 5) return;
    if (!s.press.moved) {
      s.press.moved = true;
      setDragging(true);
      setMode("drag");
    }
    const rect = box.current?.parentElement?.getBoundingClientRect();
    if (!rect) return;
    // Held by the scruff of the neck.
    s.x = Math.max(0, Math.min(s.width - size, e.clientX - rect.left - size / 2));
    s.y = Math.max(0, Math.min(window.innerHeight - size, rect.bottom - e.clientY - size * 0.8));
    s.vy = 0;
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const s = sim.current;
    const press = s.press;
    s.press = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!press) return;
    if (press.moved) {
      setDragging(false);
      s.vy = 0;
      setMode("fall");
    } else {
      hop();
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (reduced || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    hop();
  };

  const name = creatureName(seed);
  return (
    <>
      <div
        ref={box}
        className="buddy"
        style={{ width: size, height: size, pointerEvents: "auto" }}
        data-dragging={dragging}
        role="button"
        tabIndex={0}
        aria-label={`${name}, your buddy. Press to make ${name} hop.`}
        title={name}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <span ref={shadow} className="buddy-shadow" aria-hidden />
        <Creature seed={seed} size={size} pose={pose} flip={facing < 0} still={reduced} />
      </div>
      {fx.map((f) => (
        <span
          key={f.id}
          aria-hidden
          className={`buddy-fx buddy-${f.kind}`}
          style={{ left: f.x, bottom: f.y, ...f.style }}
        >
          {f.kind === "heart" && <Sprite grid={HEART} palette={HEART_COLOURS} scale={3} />}
          {f.kind === "z" && <Sprite grid={ZED} palette={ZED_COLOURS} scale={3} />}
        </span>
      ))}
    </>
  );
}
