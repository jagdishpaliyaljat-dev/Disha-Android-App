import handler from "../_handlers/sitemap.js";
import { adaptVercelHandler } from "../_shared/vercel-adapter.js";

export const onRequest = adaptVercelHandler(handler);
