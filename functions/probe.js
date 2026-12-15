// TEMPORARY probe route — verifies Pages Functions registration end-to-end.
// Remove after diagnosis (see PR that introduced the _handlers staging fix).
export async function onRequest() {
  return Response.json({ ok: true, probe: "functions-registered" });
}
