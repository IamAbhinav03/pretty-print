import { sql } from "drizzle-orm";

import { db } from "@server/db";

import { isSealed, keyring, open, seal, sealedWith } from "./keyring";

const COLUMNS = ["access_code", "api_key", "camera_url"] as const;

export type ProtectReport = { sealed: number; rewrapped: number; kept: number; unreadable: number };

/**
 * Startup, safe to repeat: seal any secret still saved as plain text, and
 * re-seal ones written with an old key under the current one. Values that
 * can not be read are left alone and counted. Never logs a value.
 */
export async function protectSecrets(): Promise<ProtectReport> {
  const ring = keyring();
  const report: ProtectReport = { sealed: 0, rewrapped: 0, kept: 0, unreadable: 0 };
  const rows = (await db.execute(sql`select id, access_code, api_key, camera_url from printers`)) as unknown as Array<Record<string, string | null>>;
  for (const row of rows) {
    for (const column of COLUMNS) {
      const value = row[column];
      if (!value) continue;
      let next: string | null = null;
      if (!isSealed(value)) {
        next = seal(value, ring);
        report.sealed++;
      } else if (sealedWith(value) !== ring.current.id) {
        try {
          next = seal(open(value, ring), ring);
          report.rewrapped++;
        } catch {
          report.unreadable++;
        }
      } else {
        try {
          open(value, ring);
          report.kept++;
        } catch {
          report.unreadable++;
        }
      }
      if (next) await db.execute(sql`update printers set ${sql.identifier(column)} = ${next} where id = ${row.id}`);
    }
  }
  console.log(`[secrets] key ${ring.current.id} (${ring.source}): ${report.sealed} sealed, ${report.rewrapped} moved to the current key, ${report.kept} already fine${report.unreadable ? `, ${report.unreadable} UNREADABLE (key lost? enter them again)` : ""}`);
  return report;
}
