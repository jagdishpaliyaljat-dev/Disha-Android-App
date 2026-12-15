import handler from "../_handlers/curriculum-sync.js";
import { adaptVercelHandler } from "../_shared/vercel-adapter.js";

export const onRequest = adaptVercelHandler(handler);
