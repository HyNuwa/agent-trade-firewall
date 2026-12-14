import type { IncomingMessage, ServerResponse } from "node:http";
import { createWebApiHandler, toNodeListener } from "../src/web-api.ts";

const listener = toNodeListener(createWebApiHandler());

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await listener(req, res);
}
