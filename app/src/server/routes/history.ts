import { and, desc, eq, gte, ilike, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

import { db } from "@server/db";
import { jobParts, jobs, plateObjects, plates, printRuns, printers, users, type PrintRun } from "@server/db/schema";
import { HttpError, adminOnly, notFound, uuidParam } from "@server/http";
import { RUN_STATUSES, type HistoryPage, type RunDetail, type RunView } from "@shared/history";

const PAGE_SIZE = 50;
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}/, "Use a date like 2026-12-23.").transform((s) => s.slice(0, 10));
const Query = z.object({
  q: z.string().trim().max(100).optional(),
  printer: z.string().trim().max(40).optional(),
  status: z.enum(RUN_STATUSES as [string, ...string[]]).optional(),
  filament: z.string().trim().max(40).optional(),
  source: z.enum(["portal", "printer"]).optional(),
  from: Day.optional(),
  to: Day.optional(),
  page: z.coerce.number().int().min(1).default(1),
});

const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");

type Row = { run: PrintRun; printer: { code: string; name: string }; plateCode: string | null };

async function peopleOf(plateIds: string[]) {
  const byPlate = new Map<string, Array<{ id: string; code: string; name: string }>>();
  if (!plateIds.length) return byPlate;
  const rows = await db
    .selectDistinct({ plateId: plateObjects.plateId, id: users.id, code: users.code, name: users.name })
    .from(plateObjects)
    .innerJoin(jobParts, eq(jobParts.id, plateObjects.partId))
    .innerJoin(jobs, eq(jobs.id, jobParts.jobId))
    .innerJoin(users, eq(users.id, jobs.ownerId))
    .where(inArray(plateObjects.plateId, plateIds));
  for (const r of rows) byPlate.set(r.plateId, [...(byPlate.get(r.plateId) ?? []), { id: r.id, code: r.code, name: r.name }]);
  return byPlate;
}

export function toRunView(row: Row, people: Array<{ id: string; code: string; name: string }>): RunView {
  const r = row.run;
  return {
    id: r.id,
    source: r.source,
    name: r.name,
    plateCode: row.plateCode,
    file: r.file,
    people,
    printer: row.printer,
    filaments: r.filaments,
    gramsEstimated: r.gramsEstimated,
    gramsUsed: r.gramsUsed,
    status: r.status,
    percent: r.percent,
    layer: r.layer,
    totalLayers: r.totalLayers,
    remainingMinutes: r.remainingMinutes,
    error: r.error,
    startedAt: r.startedAt.toISOString(),
    endedAt: r.endedAt?.toISOString() ?? null,
  };
}

const select = () =>
  db
    .select({ run: printRuns, printer: { code: printers.code, name: printers.name }, plateCode: plates.code })
    .from(printRuns)
    .innerJoin(printers, eq(printers.id, printRuns.printerId))
    .leftJoin(plates, eq(plates.id, printRuns.plateId));

export const historyRoutes = new Hono()
  .use(adminOnly)

  .get("/", async (c) => {
    const parsed = Query.safeParse(c.req.query());
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "That search did not look right.");
    const f = parsed.data;
    const where: Array<SQL | undefined> = [];
    if (f.printer) where.push(eq(printers.code, f.printer.toUpperCase()));
    if (f.status) where.push(eq(printRuns.status, f.status as never));
    if (f.source) where.push(eq(printRuns.source, f.source));
    if (f.filament) where.push(sql`exists (select 1 from jsonb_array_elements(${printRuns.filaments}) fil where lower(fil->>'type') = lower(${f.filament}))`);
    if (f.from) where.push(gte(printRuns.startedAt, sql`${f.from}::date`));
    if (f.to) where.push(lt(printRuns.startedAt, sql`(${f.to}::date + 1)`));
    if (f.q) {
      const like = `%${escapeLike(f.q)}%`;
      where.push(
        or(
          ilike(printRuns.name, like),
          ilike(printRuns.file, like),
          ilike(plates.code, like),
          sql`exists (select 1 from plate_objects po join job_parts jp on jp.id = po.part_id join jobs j on j.id = jp.job_id join users u on u.id = j.owner_id where po.plate_id = ${printRuns.plateId} and u.name ilike ${like})`,
        ),
      );
    }
    const condition = and(...where);
    const [totalRow] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(printRuns)
      .innerJoin(printers, eq(printers.id, printRuns.printerId))
      .leftJoin(plates, eq(plates.id, printRuns.plateId))
      .where(condition);
    const rows = await select()
      .where(condition)
      .orderBy(desc(printRuns.startedAt))
      .limit(PAGE_SIZE)
      .offset((f.page - 1) * PAGE_SIZE);
    const [first] = await db.select({ at: sql<Date | null>`min(${printRuns.startedAt})` }).from(printRuns);
    const people = await peopleOf(rows.flatMap((r) => (r.run.plateId ? [r.run.plateId] : [])));
    return c.json({
      runs: rows.map((r) => toRunView(r, (r.run.plateId && people.get(r.run.plateId)) || [])),
      total: totalRow?.n ?? 0,
      page: f.page,
      pageSize: PAGE_SIZE,
      firstStartedAt: first?.at ? new Date(first.at).toISOString() : null,
    } satisfies HistoryPage);
  })

  .get("/:id", async (c) => {
    const [row] = await select().where(eq(printRuns.id, uuidParam(c)));
    if (!row) throw notFound();
    const people = await peopleOf(row.run.plateId ? [row.run.plateId] : []);
    return c.json({ ...toRunView(row, (row.run.plateId && people.get(row.run.plateId)) || []), reported: row.run.reported } satisfies RunDetail);
  });
