/**
 * The demo data, by hand:
 *
 *   npm run seed          add it (does nothing if it is already there)
 *   npm run seed:clear    take it away again
 *
 * In Docker: docker compose exec app node dist/server/seed.js [clear]
 */
import { migrateAndSeed } from "@server/db/migrate";

import { clearDemo, seedDemo } from "./index";

await migrateAndSeed();
if (process.argv.includes("clear")) await clearDemo();
else await seedDemo();
process.exit(0);
