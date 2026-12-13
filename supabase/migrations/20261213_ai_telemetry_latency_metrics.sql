-- AI telemetry latency honesty (2026-12-13)
-- first_token_ms: time until the first streamed token reached the gateway
--                 (null for non-streaming rows and rows logged before this).
-- attempts:       how many upstream candidates were launched for the request
--                 (>1 means the hedge/failover path was used).
ALTER TABLE public.ai_telemetry
  ADD COLUMN IF NOT EXISTS first_token_ms integer,
  ADD COLUMN IF NOT EXISTS attempts smallint;
