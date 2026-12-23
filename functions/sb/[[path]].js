import handler from "../_handlers/sb.js";
import { adaptVercelHandler } from "../_shared/vercel-adapter.js";

// Vercel route: /sb/:path* -> /api/sb?__sbpath=:path*
// On Cloudflare this file route receives /sb/* directly; inject the
// captured path as __sbpath so api/sb.js stays unchanged.
export const onRequest = adaptVercelHandler(handler, (context, url) => {
  const segments = context.params?.path;
  const sbPath = Array.isArray(segments) ? segments.join("/") : String(segments || "");
  if (sbPath) url.searchParams.set("__sbpath", sbPath);
});
