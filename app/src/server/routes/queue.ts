import { Hono } from "hono";

import { viewer } from "@server/http";
import { queueView } from "@server/jobs";

/** The whole queue, for everyone. Only codes and titles: no names, no times. */
export const queueRoutes = new Hono().get("/", async (c) => c.json(await queueView(await viewer(c))));
