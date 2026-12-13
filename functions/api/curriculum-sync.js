import handler from "../../api/curriculum-sync.js";
import { adaptVercelHandler } from "../_shared/vercel-adapter.js";

export const onRequest = adaptVercelHandler(handler);
