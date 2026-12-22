import type { ReactNode } from "react";

import { Critter, MK, Shape, T, blob, useInk } from "./ink";
import {
  Bench,
  BinShelves,
  BobStar,
  Boxes,
  BoxPrinter,
  BuildPlate,
  Bunting,
  Cabinet,
  Clock,
  Conveyor,
  Crate,
  Cushion,
  Floor,
  Lamp,
  Laptop,
  Mug,
  OpenPrinter,
  Part,
  Pegboard,
  PinnedSheet,
  Plane,
  Plant,
  Snore,
  Spool,
  SpoolRack,
  Steam,
  Stool,
  StringLights,
  Twinkle,
  Window,
  type PartKind,
} from "./objects";

/*
 * Page backgrounds: wide marker drawings of the makerspace, 1440 × 368, with
 * the floor near the bottom edge where the buddy walks. The middle third
 * (x 460 to 980) is all a phone sees, so each scene keeps its best bits there.
 *
 * A scene is three layers: `under` (soft light, never boiled), `art` (the
 * line drawing, boiled), and `critters` (pixel creatures, never boiled).
 */

export const SCENE_W = 1440;
export const SCENE_H = 368;
/** The floor line. */
export const FLOOR = 356;
/** A bench top. */
const TOP = FLOOR - 120;

export type Scene = { art: ReactNode; critters?: ReactNode; under?: ReactNode };

export const SCENE_NAMES = ["print", "queue", "prints", "plates", "printers", "signin"] as const;
export type SceneName = (typeof SCENE_NAMES)[number];

/** Soft light, under the drawing: a radial wash in the scene's warm or cool glow. */
function Glow({ x, y, rx, ry = rx, tone = "warm", pulse }: { x: number; y: number; rx: number; ry?: number; tone?: "warm" | "cool"; pulse?: number }) {
  const { id } = useInk();
  return <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={`url(#${id}-${tone})`} className={pulse ? "ppsc-pulse" : undefined} style={pulse ? T(pulse, 0, { lo: "0.6" }) : undefined} />;
}

/* ---------- print: the workbench ---------- */

function print(): Scene {
  return {
    art: (
      <>
        <Floor w={SCENE_W} y={FLOOR} />
        <Window x={124} y={62} />
        <Boxes x={18} y={FLOOR} />
        <Pegboard x={540} y={66} />
        <Twinkle x={470} y={70} r={9} delay={0.4} />
        <BobStar x={1010} y={86} r={10} c={MK.pink} />
        <Twinkle x={1240} y={120} r={7} c={MK.sky} delay={1.6} />
        <Bench x={330} y={FLOOR} w={770} drawer={520} />
        <Crate x={372} y={FLOOR - 38} w={96} h={46} c={MK.pink} />
        <Spool x={498} y={FLOOR - 58} r={20} c={MK.sky} />
        <Spool x={540} y={FLOOR - 58} r={20} c={MK.orange} />
        <Laptop x={370} y={TOP} />
        <Mug x={512} y={TOP} />
        <Spool x={598} y={TOP - 30} r={30} c={MK.yellow} />
        <Spool x={667} y={TOP - 30} r={30} c={MK.pink} spin={12} tail />
        <Spool x={732} y={TOP - 24} r={24} c={MK.mint} />
        <Part kind="boat" x={800} y={TOP} c={MK.orange} />
        <Lamp x={1000} y={TOP} />
        <Stool x={1176} y={FLOOR} />
        <Plant x={1272} y={FLOOR} />
        <Spool x={1372} y={FLOOR - 40} r={40} c={MK.violet} spin={22} rev />
        <Plane dur={36} delay={-8} />
      </>
    ),
    critters: <Critter seed="scene-38" x={900} y={TOP} px={2} />,
  };
}

/* ---------- queue: parts riding a conveyor ---------- */

const BELT = { x0: 334, x1: 1196, top: FLOOR - 88 } as const;
const SLOT = 130;
const SLOTS: ReadonlyArray<{ kind: PartKind; c: string } | "critter"> = [
  { kind: "cube", c: MK.blue },
  { kind: "octopus", c: MK.pink },
  { kind: "gear", c: MK.mint },
  "critter",
  { kind: "rocket", c: MK.violet },
  { kind: "vase", c: MK.yellow },
  { kind: "boat", c: MK.orange },
  { kind: "cube", c: MK.pink },
];
const PERIOD = SLOT * SLOTS.length;
/** Parts ride right at this many units a second. */
const SPEED = 26;

/** The parts, laid out one period before the belt so sliding by one period loops without a seam. */
function beltSlots() {
  const out: Array<{ x: number; slot: (typeof SLOTS)[number] }> = [];
  for (let i = 0, x = BELT.x0 - PERIOD + SLOT / 2; x < BELT.x1 + SLOT; i += 1, x += SLOT) out.push({ x, slot: SLOTS[i % SLOTS.length]! });
  return out;
}

function BeltClip({ name, children }: { name: string; children: ReactNode }) {
  const { id } = useInk();
  return (
    <>
      <clipPath id={`${id}-${name}`}>
        <rect x={BELT.x0 + 4} y={0} width={BELT.x1 - BELT.x0 - 8} height={BELT.top + 2} />
      </clipPath>
      <g clipPath={`url(#${id}-${name})`}>
        <g className="ppsc-slide" style={T(PERIOD / SPEED, 0, { run: PERIOD })}>
          {children}
        </g>
      </g>
    </>
  );
}

function queue(): Scene {
  const slots = beltSlots();
  return {
    art: (
      <>
        <Floor w={SCENE_W} y={FLOOR} />
        <Bunting ax={300} ay={58} bx={1180} by={64} sag={26} flags={14} />
        <Clock cx={720} cy={160} r={34} />
        <Twinkle x={560} y={168} r={8} delay={0.8} />
        <BobStar x={880} y={150} r={9} c={MK.mint} delay={-1} />
        <Plant x={84} y={FLOOR} pot={MK.pink} />
        <Conveyor x0={BELT.x0} x1={BELT.x1} top={BELT.top} y={FLOOR} speed={SPEED} />
        <BeltClip name="belt">
          {slots.map(({ x, slot }, i) => (slot === "critter" ? null : <Part key={i} kind={slot.kind} x={x} y={BELT.top} c={slot.c} />))}
        </BeltClip>
        <BoxPrinter x={176} y={FLOOR} w={150} h={176} trim={MK.yellow} print={MK.pink} head={2.6} />
        <Crate x={1188} y={FLOOR} w={128} h={110} c={MK.orange} label="done!">
          <Part kind="gear" x={1230 - 1188} y={-104} c={MK.mint} s={13} />
          <Part kind="cube" x={1272 - 1188} y={-108} c={MK.blue} s={11} />
        </Crate>
        <Boxes x={1328} y={FLOOR} words="more" />
        <Plane dur={34} delay={-20} />
      </>
    ),
    critters: (
      <BeltClip name="belt-critter">
        {slots.map(({ x, slot }, i) => (slot === "critter" ? <Critter key={i} seed="scene-9" x={x} y={BELT.top + 1} px={2} beat={0.9} /> : null))}
      </BeltClip>
    ),
  };
}

/* ---------- prints: shelves of labelled bins ---------- */

function prints(): Scene {
  const B = (c: string, label?: string, peek?: "gear" | "rocket" | "tentacle" | "spool" | "star") => ({ c, label, peek });
  return {
    art: (
      <>
        <Floor w={SCENE_W} y={FLOOR} />
        <Boxes x={10} y={FLOOR} words="old" />
        <BinShelves
          x={160}
          y={FLOOR}
          w={250}
          h={236}
          rows={[
            [B(MK.sky, "PLA"), B(MK.pink, "PETG", "tentacle")],
            [B(MK.yellow, "M3"), null],
            [B(MK.mint, "nuts"), B(MK.violet, "TPU")],
          ]}
        />
        <Spool x={350} y={FLOOR - 270} r={20} c={MK.orange} />
        <Plant x={482} y={FLOOR} pot={MK.sky} s={0.9} />
        <BinShelves
          x={560}
          y={FLOOR}
          w={300}
          h={250}
          rows={[
            [B(MK.orange, "gears", "gear"), B(MK.sky, "misc"), B(MK.pink, "clips")],
            [B(MK.mint, "bolts"), B(MK.yellow, "keep!", "rocket"), B(MK.violet, "magnets")],
            [B(MK.blue, "pins"), B(MK.pink, "oops", "star"), B(MK.mint, "spare")],
          ]}
        />
        <Crate x={898} y={FLOOR} w={86} h={44} c={MK.violet} />
        <BinShelves
          x={1030}
          y={FLOOR}
          w={250}
          h={236}
          rows={[
            [B(MK.violet, "parts"), B(MK.yellow, "PLA", "spool")],
            [null, B(MK.sky, "bits")],
            [B(MK.orange, "glue"), B(MK.pink, "tape")],
          ]}
        />
        <Part kind="vase" x={1080} y={FLOOR - 92} c={MK.mint} s={14} />
        <Stool x={1354} y={FLOOR} c={MK.mint} />
        <Twinkle x={470} y={96} r={9} delay={0.3} />
        <Twinkle x={710} y={70} r={8} c={MK.pink} delay={1.9} />
        <BobStar x={960} y={112} r={10} c={MK.yellow} delay={-2} />
        <Twinkle x={1336} y={150} r={7} c={MK.pink} delay={1.4} />
        <Plane dur={38} delay={-4} />
      </>
    ),
    critters: <PeekingCritter />,
  };
}

/** A critter sitting in the floor crate, only its head above the rim. */
function PeekingCritter() {
  const { id } = useInk();
  return (
    <>
      <clipPath id={`${id}-peek`}>
        <rect x={880} y={200} width={120} height={FLOOR - 44 - 200 + 2} />
      </clipPath>
      <g clipPath={`url(#${id}-peek)`}>
        <Critter seed="scene-37" x={941} y={FLOOR - 14} px={2} beat={1.6} />
      </g>
    </>
  );
}

/* ---------- plates: a plate laid out beside its printer ---------- */

function plates(): Scene {
  return {
    art: (
      <>
        <Floor w={SCENE_W} y={FLOOR} />
        <SpoolRack x={100} y={FLOOR} />
        <PinnedSheet x={640} y={64} />
        <PinnedSheet x={790} y={84} w={90} h={70} tilt={5} />
        <Twinkle x={560} y={70} r={9} delay={0.6} />
        <BobStar x={1000} y={98} r={10} c={MK.sky} delay={-1.5} />
        <Bench x={330} y={FLOOR} w={790} />
        <BoxPrinter x={372} y={TOP} w={140} h={150} trim={MK.pink} print={MK.blue} />
        <BuildPlate x={556} y={TOP - 6} />
        <Shape d={blob(944, TOP - 4, 46, 5)} fill={MK.pencil} />
        <Shape d={blob(946, TOP - 12, 46, 5)} fill={MK.drop} />
        <Shape d={blob(942, TOP - 20, 46, 5)} fill={MK.sky} />
        <Mug x={1024} y={TOP} c={MK.yellow} />
        <Spool x={1080} y={TOP - 20} r={20} c={MK.orange} />
        <Plant x={1190} y={FLOOR} pot={MK.violet} />
        <Boxes x={1276} y={FLOOR} flip words="plates" />
        <Plane dur={36} delay={-26} />
      </>
    ),
    critters: <Critter seed="scene-13" x={870} y={TOP} px={2} flip beat={1.1} />,
  };
}

/* ---------- printers: a row of machines at work ---------- */

function printers(): Scene {
  const shelf = FLOOR - 78;
  return {
    art: (
      <>
        <Floor w={SCENE_W} y={FLOOR} />
        <Plant x={70} y={FLOOR} pot={MK.yellow} />
        <Twinkle x={330} y={70} r={8} delay={1.2} />
        <BobStar x={735} y={56} r={10} c={MK.orange} delay={-0.6} />
        <Twinkle x={1130} y={80} r={9} c={MK.sky} delay={0.2} />
        <Cabinet x={130} y={FLOOR} w={1180} h={70} />
        <BoxPrinter x={186} y={shelf} w={140} h={150} trim={MK.pink} print={MK.blue} head={3.1} delay={-0.4} />
        <OpenPrinter x={380} y={shelf} trim={MK.orange} spool={MK.mint} print={MK.pink} head={2.4} delay={-1.1} />
        <BoxPrinter x={592} y={shelf} w={150} h={160} body={MK.violet} trim={MK.yellow} print={MK.mint} head={3.6} delay={-2} />
        <OpenPrinter x={806} y={shelf} trim={MK.blue} spool={MK.yellow} print={MK.orange} head={2.9} delay={-0.2} />
        <BoxPrinter x={1016} y={shelf} w={140} h={150} trim={MK.mint} print={MK.orange} head={3.3} delay={-1.6} />
        <Snore x={700} y={shelf - 222} />
        <Boxes x={1330} y={FLOOR} flip />
        <Plane dur={34} delay={-14} />
      </>
    ),
    critters: <Critter seed="scene-6" x={667} y={shelf - 186} px={2} pose="sleep" beat={2.2} />,
  };
}

/* ---------- signin: the workshop at night ---------- */

function signin(): Scene {
  return {
    under: (
      <>
        <Glow x={922} y={TOP - 30} rx={190} ry={120} pulse={2.6} />
        <Glow x={530} y={TOP - 70} rx={130} ry={110} />
        <Glow x={700} y={TOP - 50} rx={90} ry={70} tone="cool" />
        <Glow x={280} y={130} rx={120} ry={100} tone="cool" />
      </>
    ),
    art: (
      <>
        <Floor w={SCENE_W} y={FLOOR} />
        <StringLights ax={-20} ay={20} bx={730} by={30} sag={44} bulbs={11} glow />
        <StringLights ax={730} ay={30} bx={1460} by={18} sag={50} bulbs={11} glow />
        <Window x={200} y={74} night />
        <SpoolRack x={20} y={FLOOR} />
        <Bench x={420} y={FLOOR} w={700} />
        <BoxPrinter x={460} y={TOP} w={140} h={150} trim={MK.pink} print={MK.mint} lit head={3.8} />
        <Laptop x={636} y={TOP} />
        <Mug x={790} y={TOP} c={MK.sky} pencils={false} />
        <Steam x={804} y={TOP - 42} />
        <Lamp x={1010} y={TOP} glow={0.6} />
        <Cushion x={1222} y={FLOOR} />
        <Snore x={1244} y={FLOOR - 74} />
        <Plant x={1352} y={FLOOR} pot={MK.violet} />
      </>
    ),
    critters: <Critter seed="scene-19" x={1220} y={FLOOR - 24} px={2} pose="sleep" beat={2.4} />,
  };
}

const BUILD: Record<SceneName, () => Scene> = { print, queue, prints, plates, printers, signin };

export function sceneOf(name: SceneName): Scene {
  return BUILD[name]();
}

/*
 * Tones. The drawing is faded as a whole so it reads as an illustration
 * behind the work and never competes with it.
 */
export type Tone = "soft" | "night";

export const TONES: Record<Tone, { vars: Record<string, string>; art: number; critters: number; under: number }> = {
  // On the dotted paper.
  soft: { vars: { "--sc-ink": MK.ink, "--sc-paper": "#ffffff", "--sc-glint": "#ffffff" }, art: 0.36, critters: 0.55, under: 0.6 },
  // On the night ink of the sign-in page and the sidebar.
  night: { vars: { "--sc-ink": "#e4dfff", "--sc-paper": "var(--color-night, #1a1744)", "--sc-glint": "#ffffff" }, art: 0.42, critters: 0.6, under: 0.5 },
};
