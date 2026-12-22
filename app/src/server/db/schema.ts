import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// Relative, not "@shared/": drizzle-kit loads this file without the app's aliases.
import type { PlateObjectPlacement, PrintSettings } from "../../shared/print-settings";
import { JOB_STATUSES, PLATE_STATUSES } from "../../shared/status";

export const jobStatus = pgEnum("job_status", JOB_STATUSES);

export const ESTIMATE_STATES = ["pending", "done", "failed"] as const;
export const estimateState = pgEnum("estimate_state", ESTIMATE_STATES);

/** Test-mode people: one member and one admin, picked by the role tag. */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role", { enum: ["admin", "user"] }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Size3 = { x: number; y: number; z: number };

export const jobs = pgTable("jobs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id),

  // What the member asked for.
  title: text("title").notNull(),
  quantity: integer("quantity").notNull().default(1),
  purpose: text("purpose").notNull().default(""),
  materialPref: text("material_pref"),
  colourName: text("colour_name"),
  colourHex: text("colour_hex"),

  status: jobStatus("status").notNull().default("in_review"),

  // The model, stored under DATA_DIR. `modelPath` is relative to it.
  modelPath: text("model_path").notNull(),
  modelName: text("model_name").notNull(),
  modelBytes: integer("model_bytes").notNull(),
  modelFormat: text("model_format", { enum: ["stl", "3mf"] }).notNull(),
  size: jsonb("size").$type<Size3>(),
  /** A small PNG of the model, drawn by the browser. Relative to DATA_DIR. */
  thumbPath: text("thumb_path"),

  // The quick slice shown at upload: one copy, default P2S settings.
  estimateState: estimateState("estimate_state").notNull().default("pending"),
  estimateGrams: real("estimate_grams"),
  estimateSeconds: integer("estimate_seconds"),
  estimateError: text("estimate_error"),

  // Why the admin turned it down, kept for the member to read.
  remarks: text("remarks"),
  rejectedAt: timestamp("rejected_at", { withTimezone: true }),

  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/**
 * The makerspace's printers. Connection details (host, serial, access code)
 * are filled in when LAN sending is set up; until then plates are sliced and
 * downloadable but not sent.
 */
export const printers = pgTable("printers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  /** Bambu printer model, as the presets name it: "Bambu Lab H2C". */
  model: text("model").notNull(),
  machinePreset: text("machine_preset").notNull(),
  defaultProcess: text("default_process").notNull(),
  bedType: text("bed_type").notNull().default("Textured PEI Plate"),
  host: text("host"),
  serial: text("serial"),
  accessCode: text("access_code"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const plateStatus = pgEnum("plate_status", PLATE_STATUSES);

/** One bed's worth of jobs, the settings they were sliced with, and the result. */
export const plates = pgTable("plates", {
  id: serial("id").primaryKey(),
  printerId: integer("printer_id")
    .notNull()
    .references(() => printers.id),
  createdBy: integer("created_by")
    .notNull()
    .references(() => users.id),
  status: plateStatus("status").notNull().default("slicing"),

  processPreset: text("process_preset").notNull(),
  filamentPreset: text("filament_preset").notNull(),
  material: text("material").notNull(),
  colourName: text("colour_name").notNull(),
  colourHex: text("colour_hex").notNull(),
  bedType: text("bed_type").notNull(),
  settings: jsonb("settings").$type<PrintSettings>().notNull(),
  /** True on older plates, where the slicer chose the spots. */
  arrange: boolean("arrange").notNull().default(false),
  notes: text("notes").notNull().default(""),

  /** A small PNG of the plate with everything on it. Relative to DATA_DIR. */
  thumbPath: text("thumb_path"),

  // What the slicer made of it.
  outputPath: text("output_path"),
  outputBytes: integer("output_bytes"),
  grams: real("grams"),
  seconds: integer("seconds"),
  plateCount: integer("plate_count"),
  supportUsed: boolean("support_used"),
  warnings: jsonb("warnings").$type<Array<Record<string, string>>>(),
  error: text("error"),
  errorDetail: text("error_detail"),

  // Sending and printing. The task name is what the printer reports back as
  // subtask_name, which is how its reports are matched to this plate.
  taskName: text("task_name"),
  amsTray: integer("ams_tray"),
  printError: text("print_error"),

  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  slicedAt: timestamp("sliced_at", { withTimezone: true }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

/** A job on a plate: how many copies, its orientation and its support paint. */
export const plateJobs = pgTable(
  "plate_jobs",
  {
    id: serial("id").primaryKey(),
    plateId: integer("plate_id")
      .notNull()
      .references(() => plates.id, { onDelete: "cascade" }),
    jobId: integer("job_id")
      .notNull()
      .references(() => jobs.id),
    copies: integer("copies").notNull().default(1),
    placement: jsonb("placement").$type<PlateObjectPlacement>().notNull(),
    position: integer("position").notNull().default(0),
  },
  (t) => [uniqueIndex("plate_jobs_plate_job").on(t.plateId, t.jobId)],
);

export type User = typeof users.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;
export type Printer = typeof printers.$inferSelect;
export type Plate = typeof plates.$inferSelect;
export type PlateJob = typeof plateJobs.$inferSelect;
