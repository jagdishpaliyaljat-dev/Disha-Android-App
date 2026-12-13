import handler from "../../api/sitemap.js";
import { adaptVercelHandler } from "../_shared/vercel-adapter.js";

export const onRequest = adaptVercelHandler(handler);
