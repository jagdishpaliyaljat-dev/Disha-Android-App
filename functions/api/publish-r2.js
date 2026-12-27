import handler from "../_handlers/publish-r2.js";
import { adaptVercelHandler } from "../_shared/vercel-adapter.js";

export const onRequest = adaptVercelHandler(handler);
