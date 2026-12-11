import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { supabaseFetch, SUPABASE_URL } from '../src/lib/supabase';
// @ts-ignore - JS serverless handler
import sbHandler from '../api/sb.js';

describe('Supabase Proxy Failover & Login Timeout Hardening', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test('falls back to /sb proxy when direct supabase.co request fails with network/timeout error', async () => {
    const calls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      calls.push(url);
      if (url.startsWith(SUPABASE_URL)) {
        throw new Error('Supabase request timed out after 4s');
      }
      return new Response(JSON.stringify({ access_token: 'tok', refresh_token: 'ref' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const res = await supabaseFetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.access_token).toBe('tok');
    expect(calls[0]).toBe(`${SUPABASE_URL}/auth/v1/token?grant_type=password`);
    expect(calls[1]).toBe('https://dishapyq.online/sb/auth/v1/token?grant_type=password');
  });

  test('does not accept 405 or text/html SPA fallback from /sb proxy as a valid auth response', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (url.startsWith(SUPABASE_URL)) {
        throw new Error('Direct Supabase blocked');
      }
      return new Response('<html>405 Not Allowed</html>', {
        status: 405,
        headers: { 'Content-Type': 'text/html' },
      });
    }) as typeof fetch;

    await expect(
      supabaseFetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
      })
    ).rejects.toThrow('Direct Supabase blocked');
  });

  test('api/sb.js forwards POST auth requests and returns upstream JSON', async () => {
    const mockFetch = vi.fn(async (url: string, opts: any) => {
      expect(url).toBe('https://eaidivceejkdqsshlraj.supabase.co/auth/v1/token?grant_type=password');
      expect(opts.method).toBe('POST');
      expect(opts.body).toBe(JSON.stringify({ email: 'test@example.com', password: 'secret' }));
      return new Response(JSON.stringify({ error: 'invalid_grant' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = mockFetch as typeof fetch;

    const req: any = {
      method: 'POST',
      headers: {
        origin: 'https://dishapyq.online',
        'content-type': 'application/json',
        apikey: 'test-key',
      },
      query: {
        __sbpath: 'auth/v1/token',
        grant_type: 'password',
      },
      body: { email: 'test@example.com', password: 'secret' },
    };

    const resState: any = { statusCode: 200, headers: {}, body: null };
    const res: any = {
      setHeader: (k: string, v: string) => {
        resState.headers[k] = v;
      },
      status: (code: number) => {
        resState.statusCode = code;
        return res;
      },
      send: (buf: any) => {
        resState.body = buf;
        return res;
      },
      json: (obj: any) => {
        resState.body = obj;
        return res;
      },
      end: () => res,
    };

    await sbHandler(req, res);
    expect(resState.statusCode).toBe(400);
    expect(JSON.parse(Buffer.from(resState.body).toString('utf8'))).toEqual({ error: 'invalid_grant' });
    expect(resState.headers['Access-Control-Allow-Origin']).toBe('https://dishapyq.online');
  });
});
