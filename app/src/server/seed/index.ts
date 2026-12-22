import fs from "node:fs";
import path from "node:path";

import { and, asc, count, eq, inArray, isNull, or, sql } from "drizzle-orm";

import { db } from "@server/db";
import { jobParts, jobs, plateObjects, plateParts, plates, printers, users, type Printer } from "@server/db/schema";
import { announce } from "@server/events";
import { withCode } from "@server/ids";
import { removeStored, storeModel, writeModel } from "@server/storage";
import { colourOf, type Colour } from "@shared/filaments";
import type { PrinterBed } from "@shared/geometry/printers";
import { tidyPlateName, uniqueName } from "@shared/plate-name";
import { DEFAULT_SETTINGS } from "@shared/print-settings";
import type { JobState, PlateStatus } from "@shared/status";

import { DEMO_ADMINS, DEMO_MEMBERS, FILE_NAMES, NOTES, PROJECTS, REJECT_REMARKS, emailOf } from "./data";
import { DEMO_MODELS } from "./models";
import { boundsOf, toStl, volumeOf } from "./stl";

/*
 * The demo data: 16 people, about 70 jobs and 30 plates covering every case
 * the screens have to show. Everything is tagged `demo`, so clearDemo() can
 * take it away again without touching real work.
 *
 * Demo plates are not really sliced: their weights and times are made up and
 * they have no file to send. Edit or retry one and it is sliced for real.
 */

/** The two Bambu printers the demo plates are on, added when the database has no printer of that name. */
const DEMO_PRINTERS = [
  {
    name: "H2C",
    model: "Bambu Lab H2C",
    machinePreset: "Bambu Lab H2C 0.4 nozzle",
    defaultProcess: "0.20mm Standard @BBL H2C",
    brand: "Bambu Lab",
    vendor: "BBL",
    engine: "bambu",
    link: "bambu",
    accent: "orange",
    bed: { name: "Bambu Lab H2C", width: 330, depth: 320, height: 325, origin: [0, 0], excludeAreas: [], keepClearAreas: [[145, 310, 251, 326]] } satisfies PrinterBed,
  },
  {
    name: "P2S",
    model: "Bambu Lab P2S",
    machinePreset: "Bambu Lab P2S 0.4 nozzle",
    defaultProcess: "0.20mm Standard @BBL P2S",
    brand: "Bambu Lab",
    vendor: "BBL",
    engine: "bambu",
    link: "bambu",
    accent: "yellow",
    bed: { name: "Bambu Lab P2S", width: 256, depth: 256, height: 256, origin: [0, 0], excludeAreas: [], keepClearAreas: [[153, 235, 216, 256]] } satisfies PrinterBed,
  },
];

const DAY = 86_400_000;
const HOUR = 3_600_000;

/* ---------- a repeatable dice ---------- */

function dice(seed: number) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
  const weighted = <T>(pairs: ReadonlyArray<readonly [T, number]>): T => {
    const total = pairs.reduce((s, [, w]) => s + w, 0);
    let r = next() * total;
    for (const [value, w] of pairs) if ((r -= w) < 0) return value;
    return pairs[pairs.length - 1]![0];
  };
  return { next, int, pick, weighted };
}

/* ---------- the models ---------- */

type Model = { key: string; path: string; bytes: number; format: "stl" | "3mf"; size: { x: number; y: number; z: number }; centre: [number, number, number]; minZ: number; cm3: number };

/** Where the test models live: next to the app in development, copied into the image in Docker. */
function testModelsDir(): string | null {
  for (const dir of [process.env.SEED_MODELS_DIR, path.join(process.cwd(), "seed-models"), path.join(process.cwd(), "test", "models")]) {
    if (dir && fs.existsSync(dir)) return dir;
  }
  return null;
}

async function writeModels(): Promise<Map<string, Model>> {
  const library = new Map<string, Model>();
  for (const m of DEMO_MODELS) {
    const tris = m.build();
    const stored = writeModel(toStl(tris, m.fileName), "stl");
    const { min, max } = boundsOf(tris);
    library.set(m.key, {
      key: m.key,
      path: stored.relPath,
      bytes: stored.bytes,
      format: "stl",
      size: { x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2] },
      centre: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
      minZ: min[2],
      cm3: volumeOf(tris) / 1000,
    });
  }
  const dir = testModelsDir();
  if (dir) {
    const { parseModel } = await import("@shared/geometry/load");
    const files: Array<[string, string]> = [
      ["test-hook", "hook.stl"],
      ["test-bracket", "l-bracket.stl"],
      ["test-prism", "prism.stl"],
      ["test-pedestal", "pedestal.3mf"],
    ];
    for (const [key, file] of files) {
      const full = path.join(dir, file);
      if (!fs.existsSync(full)) continue;
      const format = file.endsWith(".3mf") ? "3mf" : "stl";
      try {
        const raw = fs.readFileSync(full);
        const model = parseModel(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer, format);
        const [sx, sy, sz] = model.bounds.size;
        const position = model.geometry.getAttribute("position").array;
        let v = 0;
        for (let i = 0; i < position.length; i += 9) {
          const [ax, ay, az, bx, by, bz, cx, cy, cz] = Array.from(position.slice(i, i + 9));
          v += ax! * (by! * cz! - bz! * cy!) - ay! * (bx! * cz! - bz! * cx!) + az! * (bx! * cy! - by! * cx!);
        }
        const stored = storeModel(full, format);
        library.set(key, {
          key,
          path: stored.relPath,
          bytes: stored.bytes,
          format,
          size: { x: sx, y: sy, z: sz },
          centre: model.bounds.center,
          minZ: model.bounds.min[2],
          cm3: Math.abs(v) / 6000,
        });
      } catch (error) {
        console.warn(`[seed] skipped ${file}:`, (error as Error).message);
      }
    }
  }
  return library;
}

const DENSITY: Record<string, number> = { PLA: 1.24, PETG: 1.27, ABS: 1.04, TPU: 1.21 };
const gramsOf = (model: Model, material: string) => Math.round((model.cm3 * (DENSITY[material] ?? 1.24) * 0.42 + 0.8) * 10) / 10;

/* ---------- what to make ---------- */

type PartSpec = { model: string; fileName: string; quantity: number; material: string; colour: Colour };
type Role = "done" | "partlyPrinted" | "printing" | "planned" | "partlyPlanned" | "waiting" | "special";
type JobSpec = {
  title: string;
  note: string;
  ownerIndex: number;
  createdAt: Date;
  parts: PartSpec[];
  state: JobState;
  remarks?: string;
  stateChangedAt?: Date;
  role: Role;
};

const MATERIALS = [
  ["PLA", 62],
  ["PETG", 20],
  ["ABS", 9],
  ["TPU", 9],
] as const;
const COLOURS = [
  ["Black", 25],
  ["White", 20],
  ["Grey", 9],
  ["Red", 8],
  ["Blue", 10],
  ["Orange", 7],
  ["Yellow", 6],
  ["Green", 7],
  ["Purple", 8],
] as const;
const PART_COUNTS = [
  [1, 56],
  [2, 19],
  [3, 12],
  [4, 8],
  [5, 5],
] as const;
const QUANTITIES = [
  [1, 38],
  [2, 20],
  [3, 10],
  [4, 10],
  [5, 6],
  [6, 5],
  [8, 5],
  [10, 6],
] as const;

const colour = (material: string, name: string) => colourOf(material, name)!;

function planJobs(roll: ReturnType<typeof dice>, models: Map<string, Model>, people: number): JobSpec[] {
  const now = Date.now();
  const generated = DEMO_MODELS.map((m) => m.key);
  const extra = ["test-hook", "test-bracket", "test-prism", "test-pedestal"].filter((k) => models.has(k));
  const titleOf = (key: string) => DEMO_MODELS.find((m) => m.key === key)?.titles ?? { "test-hook": ["Coat hook"], "test-bracket": ["L bracket"], "test-prism": ["Light prism"], "test-pedestal": ["Display pedestal"] }[key] ?? ["Print"];
  const fileFor = (key: string) => roll.pick(FILE_NAMES[key] ?? [`${key}.stl`]);
  const filament = () => {
    const material = roll.weighted(MATERIALS);
    return { material, colour: colour(material, roll.weighted(COLOURS)) };
  };

  const jobsList: JobSpec[] = [];
  const RANDOM = 58;
  for (let i = 0; i < RANDOM; i += 1) {
    const createdAt = new Date(now - 21 * DAY + (i / RANDOM) * 20.6 * DAY + roll.int(-3, 3) * HOUR);
    const count = roll.weighted(PART_COUNTS);
    const owner = roll.next() < 0.1 ? roll.int(0, 1) : roll.int(2, people - 1);
    const shared = filament();
    if (count === 1) {
      const key = roll.next() < 0.12 && extra.length ? roll.pick(extra) : roll.pick(generated);
      jobsList.push({
        title: roll.pick(titleOf(key)),
        note: roll.pick(NOTES),
        ownerIndex: owner,
        createdAt,
        role: "waiting",
        state: "active",
        parts: [{ model: key, fileName: fileFor(key), quantity: roll.weighted(QUANTITIES), ...shared }],
      });
    } else {
      const project = roll.pick(PROJECTS);
      const sameFilament = roll.next() < 0.7;
      jobsList.push({
        title: project.title,
        note: project.note,
        ownerIndex: owner,
        createdAt,
        role: "waiting",
        state: "active",
        parts: Array.from({ length: count }, (_, k) => {
          const key = project.models[k % project.models.length]!;
          return { model: key, fileName: fileFor(key), quantity: Math.min(6, roll.weighted(QUANTITIES)), ...(sameFilament ? shared : filament()) };
        }),
      });
    }
  }

  // Some never make it: rejected with a reason, or cancelled by their owner.
  const rejected = [9, 21, 33, 44, 52];
  rejected.forEach((i, k) => Object.assign(jobsList[i]!, { state: "rejected", remarks: REJECT_REMARKS[k % REJECT_REMARKS.length], stateChangedAt: new Date(jobsList[i]!.createdAt.getTime() + 20 * HOUR), role: "special" }));
  for (const i of [15, 38, 55]) Object.assign(jobsList[i]!, { state: "withdrawn", stateChangedAt: new Date(jobsList[i]!.createdAt.getTime() + 6 * HOUR), role: "special" });

  // The rest, oldest first: printed, then printing, then on plates, then waiting.
  const active = jobsList.filter((j) => j.state === "active");
  const doneCount = Math.round(active.length * 0.45);
  active.forEach((job, i) => {
    if (i < doneCount) job.role = "done";
    else if (i < doneCount + 2) job.role = "printing";
    else if (i < doneCount + 7) job.role = "planned";
  });
  const copiesOf = (j: JobSpec) => j.parts.reduce((n, p) => n + p.quantity, 0);
  for (const job of active.filter((j) => j.role === "done" && copiesOf(j) >= 2).slice(-2)) job.role = "partlyPrinted";
  const planned = active.filter((j) => j.role === "planned" && copiesOf(j) >= 2);
  if (planned[0]) planned[0].role = "partlyPlanned";
  // The newest three that would wait in the queue are still in review. Waiting jobs get no plates.
  for (const job of active.filter((j) => j.role === "waiting").slice(-3)) job.state = "review";

  /* The cases worth seeing on purpose. */
  const at = (daysAgo: number) => new Date(now - daysAgo * DAY);
  const special = (title: string, note: string, daysAgo: number, owner: number, parts: PartSpec[], extra: Partial<JobSpec> = {}): JobSpec => ({
    title,
    note,
    ownerIndex: owner,
    createdAt: at(daysAgo),
    parts,
    state: "active",
    role: "special",
    ...extra,
  });
  const part = (model: string, quantity: number, material: string, colourName: string): PartSpec => ({ model, fileName: fileFor(model), quantity, material, colour: colour(material, colourName) });

  jobsList.push(
    special("Robotics club wheel hubs", "Nine hubs for the line-follower robots. Spread them over a few plates if you like.", 6.2, 4, [part("gear", 9, "PLA", "Black")]),
    special("Exhibition signage kit", "Stands in black, boxes in white, and one red keychain for the raffle.", 5.1, 6, [part("stand", 2, "PLA", "Black"), part("box", 2, "PETG", "White"), part("keychain", 1, "PLA", "Red")]),
    special("Desk organiser set", "Mixed colours on purpose: blue box, white lid, black clips.", 0.9, 8, [part("box", 2, "PLA", "Blue"), part("lid", 2, "PLA", "White"), part("clip", 4, "PETG", "Black")]),
    special("Flexi octopus army", "TPU so they bend. They went stringy last time.", 4.2, 10, [part("octopus", 6, "TPU", "Purple")]),
    special("Lab stand clamps", "For the titration stands in the chem lab.", 3.1, 12, [part("bracket", 4, "PETG", "Grey")]),
    special("Club fair keychains", "Ten for the stall, thank you!", 2.2, 5, [part("keychain", 10, "PLA", "Yellow")]),
    special("Old prototype", "Printed outside the portal; marked done by hand.", 18, 7, [part("cube", 2, "PLA", "White")], { state: "done", stateChangedAt: at(2) }),
    special("Rocket club launch", "Three rockets for Saturday's launch.", 0.8, 9, [part("rocket", 3, "PLA", "Red")]),
    special("Coat hooks", "For the new lockers.", 2.4, 3, [part(models.has("test-hook") ? "test-hook" : "hook", 4, "PLA", "Grey")]),
    special("Bracket batch", "", 3.3, 11, [part(models.has("test-bracket") ? "test-bracket" : "bracket", 2, "PLA", "Black")]),
    special("Makerspace sign stands", "For the open day.", 1.6, 0, [part("stand", 2, "PLA", "Orange")]),
  );
  return jobsList.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

/* ---------- laying copies on a bed ---------- */

type Copy = { jobIndex: number; partIndex: number; model: Model; grams: number };

/** Rows from the front-left corner, 8 mm apart. Returns the spots that fit and what did not. */
function pack(copies: Copy[], bed: { width: number; depth: number }) {
  const margin = 12;
  const gap = 8;
  const placed: Array<{ copy: Copy; x: number; y: number }> = [];
  const left: Copy[] = [];
  let x = margin;
  let y = margin;
  let rowDepth = 0;
  for (const copy of copies) {
    const w = copy.model.size.x;
    const d = copy.model.size.y;
    if (w > bed.width - 2 * margin || d > bed.depth - 2 * margin) {
      left.push(copy);
      continue;
    }
    if (x + w > bed.width - margin) {
      x = margin;
      y += rowDepth + gap;
      rowDepth = 0;
    }
    if (y + d > bed.depth - margin) {
      left.push(copy);
      continue;
    }
    placed.push({ copy, x: x + w / 2, y: y + d / 2 });
    x += w + gap;
    rowDepth = Math.max(rowDepth, d);
  }
  return { placed, left };
}

/** Canonical mesh → bed: the model's footprint centred on (x, y), its lowest point on the bed. */
const matrixAt = (model: Model, x: number, y: number) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x - model.centre[0], y - model.centre[1], -model.minZ, 1];

type PlateSpec = {
  printer: "H2C" | "P2S";
  status: PlateStatus;
  material: string;
  colour: Colour;
  copies: Array<{ copy: Copy; matrix: number[] }>;
  createdAt: Date;
  sentAt?: Date;
  finishedAt?: Date;
  progress?: { percent: number; layer: number; totalLayers: number; remainingMinutes: number };
  printError?: string;
  error?: string;
  errorDetail?: string;
  notes?: string;
};

/* ---------- writing it all ---------- */

export async function demoExists(): Promise<boolean> {
  const [row] = await db.select({ n: count() }).from(users).where(eq(users.demo, true));
  return (row?.n ?? 0) > 0;
}

/** Add the demo data, unless it is there already. */
export async function seedDemo(): Promise<boolean> {
  if (await demoExists()) {
    console.log("[seed] demo data is already there");
    return false;
  }
  const started = Date.now();
  const roll = dice(20261222);
  const models = await writeModels();
  const now = Date.now();
  const printerRows = await db.select().from(printers);
  for (const base of DEMO_PRINTERS) {
    if (printerRows.some((p) => p.name === base.name)) continue;
    const [made] = await withCode("printer", (code) => db.insert(printers).values({ ...base, code }).returning());
    printerRows.push(made!);
  }
  const printerOf = (name: "H2C" | "P2S"): Printer => printerRows.find((p) => p.name === name)!;
  const bedOf = (name: "H2C" | "P2S"): PrinterBed => printerOf(name).bed!;

  // People.
  const people = [...DEMO_ADMINS.map((name) => ({ name, role: "admin" as const })), ...DEMO_MEMBERS.map((name) => ({ name, role: "member" as const }))];
  const userIds: string[] = [];
  for (const [i, person] of people.entries()) {
    const [row] = await withCode("user", (code) =>
      db
        .insert(users)
        .values({ code, name: person.name, email: emailOf(person.name), role: person.role, demo: true, createdAt: new Date(now - (40 - i) * DAY) })
        .returning({ id: users.id }),
    );
    userIds.push(row!.id);
  }

  // Jobs and their parts.
  const specs = planJobs(roll, models, people.length);
  const partIds: string[][] = [];
  const jobCodes: string[] = [];
  for (const spec of specs) {
    const [job] = await withCode("job", (code) =>
      db
        .insert(jobs)
        .values({
          code,
          ownerId: userIds[spec.ownerIndex]!,
          title: spec.title,
          note: spec.note,
          state: spec.state,
          remarks: spec.remarks ?? null,
          stateChangedAt: spec.stateChangedAt ?? null,
          demo: true,
          createdAt: spec.createdAt,
          updatedAt: spec.stateChangedAt ?? spec.createdAt,
        })
        .returning({ id: jobs.id, code: jobs.code }),
    );
    jobCodes.push(job!.code);
    const rows = await db
      .insert(jobParts)
      .values(
        spec.parts.map((p, k) => {
          const model = models.get(p.model)!;
          return {
            jobId: job!.id,
            n: k + 1,
            modelPath: model.path,
            modelName: p.fileName,
            modelBytes: model.bytes,
            modelFormat: model.format,
            size: model.size,
            grams: gramsOf(model, p.material),
            weighState: "done" as const,
            quantity: p.quantity,
            material: p.material,
            colourName: p.colour.name,
            colourHex: p.colour.hex,
            createdAt: spec.createdAt,
          };
        }),
      )
      .returning({ id: jobParts.id, n: jobParts.n });
    partIds.push(rows.sort((a, b) => a.n - b.n).map((r) => r.id));
  }

  // Plates.
  const plateSpecs: PlateSpec[] = [];
  const copiesFor = (jobIndex: number, partIndex: number, howMany: number): Copy[] => {
    const p = specs[jobIndex]!.parts[partIndex]!;
    const model = models.get(p.model)!;
    return Array.from({ length: howMany }, () => ({ jobIndex, partIndex, model, grams: gramsOf(model, p.material) }));
  };
  const jobIndexOf = (title: string) => specs.findIndex((s) => s.title === title && s.role === "special");

  /** Fill plates with copies of one filament, as many beds as it takes. */
  const fill = (copies: Copy[], status: PlateStatus, printer: "H2C" | "P2S", when: Date, extra: Partial<PlateSpec> = {}) => {
    const first = specs[copies[0]!.jobIndex]!.parts[copies[0]!.partIndex]!;
    let rest = copies;
    let guard = 0;
    while (rest.length && guard++ < 20) {
      const { placed, left } = pack(rest, bedOf(printer));
      if (placed.length === 0) break;
      plateSpecs.push({
        printer,
        status,
        material: first.material,
        colour: first.colour,
        copies: placed.map(({ copy, x, y }) => ({ copy, matrix: matrixAt(copy.model, x, y) })),
        createdAt: when,
        ...extra,
      });
      rest = left;
    }
  };

  /** Copies of the chosen jobs, grouped so each group can share a plate. */
  const byFilament = (indexes: number[], share = (_j: number, q: number) => q) => {
    const groups = new Map<string, Copy[]>();
    for (const j of indexes) {
      specs[j]!.parts.forEach((p, k) => {
        const key = `${p.material}·${p.colour.name}`;
        const list = groups.get(key) ?? [];
        list.push(...copiesFor(j, k, share(j, p.quantity)));
        groups.set(key, list);
      });
    }
    return [...groups.values()].filter((g) => g.length);
  };
  const latest = (indexes: number[]) => Math.max(...indexes.map((j) => specs[j]!.createdAt.getTime()));

  // Done: printed in batches, spread from a day after the first jobs to
  // yesterday, so the last few batches count as done this week.
  const doneJobs = specs.map((s, i) => [s, i] as const).filter(([s]) => s.role === "done" || s.role === "partlyPrinted").map(([, i]) => i);
  const BATCH = 6;
  const batches = Math.ceil(doneJobs.length / BATCH);
  const firstSent = latest(doneJobs.slice(0, BATCH)) + DAY;
  for (let b = 0; b < batches; b++) {
    const batch = doneJobs.slice(b * BATCH, (b + 1) * BATCH);
    const spread = firstSent + (batches > 1 ? b / (batches - 1) : 1) * (now - DAY - firstSent);
    const sent = Math.min(Math.max(spread, latest(batch) + roll.int(10, 30) * HOUR), now - 6 * HOUR);
    const groups = byFilament(batch, (j, q) => (specs[j]!.role === "partlyPrinted" ? Math.max(1, Math.floor(q / 2)) : q));
    groups.forEach((group, g) => {
      const printer = g % 2 === 0 ? "H2C" : "P2S";
      const startAt = new Date(sent + g * 2 * HOUR);
      const finished = new Date(Math.min(startAt.getTime() + roll.int(2, 9) * HOUR, now - HOUR));
      fill(group, "printed", printer, new Date(startAt.getTime() - HOUR), { sentAt: startAt, finishedAt: finished });
    });
  }

  // Printing now on the P2S; the rest of those jobs' copies wait on a ready plate.
  const printingJobs = specs.map((s, i) => [s, i] as const).filter(([s]) => s.role === "printing").map(([, i]) => i);
  byFilament(printingJobs).forEach((group, g) => {
    if (g === 0) fill(group.slice(0, 12), "printing", "P2S", new Date(now - 5 * HOUR), { sentAt: new Date(now - 4 * HOUR), progress: { percent: 64, layer: 142, totalLayers: 221, remainingMinutes: 96 } });
    else fill(group, "ready", "P2S", new Date(now - 3 * HOUR));
  });

  // On plates, ready to go.
  const plannedJobs = specs.map((s, i) => [s, i] as const).filter(([s]) => s.role === "planned" || s.role === "partlyPlanned").map(([, i]) => i);
  byFilament(plannedJobs, (j, q) => (specs[j]!.role === "partlyPlanned" ? Math.max(1, Math.floor(q / 2)) : q)).forEach((group, g) =>
    fill(group, "ready", g % 2 === 0 ? "H2C" : "P2S", new Date(now - (10 - g) * HOUR)),
  );

  // The cases on purpose.
  const hubs = jobIndexOf("Robotics club wheel hubs");
  fill(copiesFor(hubs, 0, 3), "printed", "P2S", new Date(now - 4 * DAY), { sentAt: new Date(now - 4 * DAY + HOUR), finishedAt: new Date(now - 4 * DAY + 7 * HOUR) });
  fill(copiesFor(hubs, 0, 3), "printing", "H2C", new Date(now - 6 * HOUR), { sentAt: new Date(now - 5 * HOUR), progress: { percent: 37, layer: 24, totalLayers: 65, remainingMinutes: 142 } });
  fill(copiesFor(hubs, 0, 3), "ready", "H2C", new Date(now - 2 * HOUR), { notes: "Last three hubs." });

  const signage = jobIndexOf("Exhibition signage kit");
  fill(copiesFor(signage, 0, 2), "printed", "H2C", new Date(now - 3 * DAY), { sentAt: new Date(now - 3 * DAY + HOUR), finishedAt: new Date(now - 2.6 * DAY) });
  fill(copiesFor(signage, 1, 2), "ready", "P2S", new Date(now - 20 * HOUR));

  const octopus = jobIndexOf("Flexi octopus army");
  fill(copiesFor(octopus, 0, 6), "failed", "P2S", new Date(now - 2 * DAY), {
    sentAt: new Date(now - 2 * DAY + HOUR),
    finishedAt: new Date(now - 2 * DAY + 3 * HOUR),
    printError: "The printer stopped the print (error 0300400C).",
    notes: "TPU: print slowly.",
  });

  fill(copiesFor(jobIndexOf("Lab stand clamps"), 0, 2), "ready", "P2S", new Date(now - 30 * HOUR));
  fill(copiesFor(jobIndexOf("Club fair keychains"), 0, 10), "ready", "H2C", new Date(now - 26 * HOUR));
  fill(copiesFor(jobIndexOf("Rocket club launch"), 0, 3), "slicing", "H2C", new Date(now - 40 * 60_000));
  fill(copiesFor(jobIndexOf("Coat hooks"), 0, 4), "cancelled", "P2S", new Date(now - 1.5 * DAY), { notes: "Taken apart: the hooks need a different orientation." });
  fill(copiesFor(jobIndexOf("Bracket batch"), 0, 2), "failed", "P2S", new Date(now - 2.5 * DAY), {
    error: "Slicing failed: an object is floating above the bed.",
    errorDetail: "[error] Object 'l-bracket (1)' has no contact with the build plate.\nSlicing stopped.",
  });

  const adminId = userIds[0]!;
  // Each plate is named after the first print on it, kept unique as the plate builder does: "Coat hooks", "Coat hooks (1)"…
  const names = (await db.select({ name: plates.name }).from(plates)).map((r) => r.name);
  for (const spec of plateSpecs.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const printer = printerOf(spec.printer);
    const name = uniqueName(tidyPlateName(specs[spec.copies[0]!.copy.jobIndex]!.title), names);
    names.push(name);
    const grams = Math.round(spec.copies.reduce((g, c) => g + c.copy.grams, 0) * 1.06 * 10) / 10;
    const sliced = !["slicing", "failed"].includes(spec.status) || Boolean(spec.printError);
    const [plate] = await withCode("plate", (code) =>
      db
        .insert(plates)
        .values({
          code,
          name,
          printerId: printer.id,
          createdBy: adminId,
          status: spec.status,
          processPreset: printer.defaultProcess,
          filamentPreset: `Generic ${spec.material} @BBL ${spec.printer}`,
          material: spec.material,
          colourName: spec.colour.name,
          colourHex: spec.colour.hex,
          bedType: printer.bedType,
          settings: { ...DEFAULT_SETTINGS, ...(spec.material === "TPU" ? { infillDensity: 10 } : {}) },
          notes: spec.notes ?? "",
          grams: sliced ? grams : null,
          seconds: sliced ? Math.round(grams * 52 + spec.copies.length * 140) : null,
          plateCount: sliced ? 1 : null,
          supportUsed: sliced ? false : null,
          error: spec.error ?? null,
          errorDetail: spec.errorDetail ?? null,
          printError: spec.printError ?? null,
          taskName: spec.sentAt ? code : null,
          progress: spec.progress ?? null,
          demo: true,
          createdAt: spec.createdAt,
          updatedAt: spec.finishedAt ?? spec.sentAt ?? spec.createdAt,
          slicedAt: sliced ? new Date(spec.createdAt.getTime() + 20 * 60_000) : null,
          sentAt: spec.sentAt ?? null,
          finishedAt: spec.finishedAt ?? null,
        })
        .returning({ id: plates.id }),
    );
    const order: string[] = [];
    for (const { copy } of spec.copies) {
      const id = partIds[copy.jobIndex]![copy.partIndex]!;
      if (!order.includes(id)) order.push(id);
    }
    await db.insert(plateParts).values(order.map((partId, position) => ({ plateId: plate!.id, partId, paint: { enforce: [], block: [] }, position })));
    await db.insert(plateObjects).values(
      spec.copies.map(({ copy, matrix }, k) => ({ plateId: plate!.id, partId: partIds[copy.jobIndex]![copy.partIndex]!, n: k + 1, matrix })),
    );
  }

  announce("jobs", "plates", "queue");
  console.log(`[seed] demo data added: ${people.length} people, ${specs.length} jobs, ${plateSpecs.length} plates, in ${Date.now() - started} ms`);
  return true;
}

/** Seed on first start: only when there are no jobs at all. Then a few plates are sliced for real, in the background. */
export async function seedIfEmpty(): Promise<boolean> {
  const [row] = await db.select({ n: count() }).from(jobs);
  if ((row?.n ?? 0) > 0) return false;
  const added = await seedDemo();
  if (added) void sliceSomeDemoPlates().catch((error) => console.warn("[seed] could not slice the demo plates:", error));
  return added;
}

/**
 * Demo plates are made up and have no sliced file, so there would be nothing
 * to preview. Slice the three smallest ready ones for real, once the slicer
 * answers. They stay demo plates: the printer still turns them away.
 */
export async function sliceSomeDemoPlates(howMany = 3) {
  const { getPlateById, sliceDemo, slicerReady } = await import("@server/plates");
  if (!(await slicerReady())) {
    console.warn("[seed] the slicer never answered; demo plates stay unsliced");
    return;
  }
  const ready = await db
    .select({ id: plates.id, objects: count(plateObjects.id) })
    .from(plates)
    .innerJoin(plateObjects, eq(plateObjects.plateId, plates.id))
    .where(and(eq(plates.demo, true), eq(plates.status, "ready"), isNull(plates.outputPath)))
    .groupBy(plates.id)
    .orderBy(asc(count(plateObjects.id)), asc(plates.createdAt))
    .limit(howMany);
  for (const { id } of ready) {
    const plate = await getPlateById(id);
    if (plate) await sliceDemo(plate).catch((error) => console.warn(`[seed] could not slice ${plate.code}:`, (error as Error).message));
  }
  console.log(`[seed] slicing ${ready.length} demo plates for a preview`);
}

/**
 * Take the demo data away: demo people and everything of theirs, demo jobs,
 * and any plate holding a demo part, then the files only they used.
 */
export async function clearDemo() {
  const demoUsers = (await db.select({ id: users.id }).from(users).where(eq(users.demo, true))).map((u) => u.id);
  const demoJobsWhere = demoUsers.length ? or(eq(jobs.demo, true), inArray(jobs.ownerId, demoUsers)) : eq(jobs.demo, true);
  const demoJobs = await db.select({ id: jobs.id }).from(jobs).where(demoJobsWhere);
  const jobIds = demoJobs.map((j) => j.id);
  const parts = jobIds.length ? await db.select({ id: jobParts.id, modelPath: jobParts.modelPath, thumbPath: jobParts.thumbPath }).from(jobParts).where(inArray(jobParts.jobId, jobIds)) : [];
  const partIdList = parts.map((p) => p.id);

  const plateIds = new Set<string>();
  for (const p of await db.select({ id: plates.id }).from(plates).where(eq(plates.demo, true))) plateIds.add(p.id);
  if (demoUsers.length) for (const p of await db.select({ id: plates.id }).from(plates).where(inArray(plates.createdBy, demoUsers))) plateIds.add(p.id);
  if (partIdList.length) for (const p of await db.selectDistinct({ id: plateParts.plateId }).from(plateParts).where(inArray(plateParts.partId, partIdList))) plateIds.add(p.id);
  const plateFiles = plateIds.size ? await db.select({ thumb: plates.thumbPath, output: plates.outputPath }).from(plates).where(inArray(plates.id, [...plateIds])) : [];

  await db.transaction(async (tx) => {
    if (plateIds.size) await tx.delete(plates).where(inArray(plates.id, [...plateIds]));
    if (jobIds.length) await tx.delete(jobs).where(inArray(jobs.id, jobIds));
    if (demoUsers.length) await tx.delete(users).where(inArray(users.id, demoUsers));
  });

  // Files nobody else points at any more.
  const stillUsed = new Set(
    (
      await db
        .select({ path: jobParts.modelPath })
        .from(jobParts)
        .where(parts.length ? inArray(jobParts.modelPath, [...new Set(parts.map((p) => p.modelPath))]) : sql`false`)
    ).map((r) => r.path),
  );
  for (const p of parts) {
    if (!stillUsed.has(p.modelPath)) removeStored(p.modelPath);
    if (p.thumbPath) removeStored(p.thumbPath);
  }
  for (const f of plateFiles) {
    if (f.thumb) removeStored(f.thumb);
    if (f.output) removeStored(f.output);
  }
  announce("jobs", "plates", "queue");
  console.log(`[seed] demo data removed: ${demoUsers.length} people, ${jobIds.length} jobs, ${plateIds.size} plates`);
}
