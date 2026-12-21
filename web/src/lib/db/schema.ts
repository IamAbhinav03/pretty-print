import {
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// Relative, not "@/": drizzle-kit loads this file without the app's aliases.
import { JOB_STATUSES } from "../status";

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

export type User = typeof users.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;
