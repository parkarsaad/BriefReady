import { evaluateAmbiguity } from './ambiguity-meter.js';
import { runStandardAnalysis } from './standard-analyzer.js';
import { runDeepAnalysis } from './deep-analyzer.js';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_AI = 15;
const ipBuckets = new Map();

function getSecurityHeaders() {
  return {
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()'
  };
}

function resolveAllowedOrigin(request, env) {
  const reqOrigin = request.headers.get('origin');
  const selfOrigin = new URL(request.url).origin;
  const configured = (env.ALLOWED_ORIGIN || '').trim();
  const allowed = new Set([selfOrigin]);

  // Never allow wildcard '*' in production responses
  if (configured && configured !== '*') {
    configured.split(',').forEach((o) => {
      const cleaned = o.trim();
      if (cleaned && cleaned !== '*') allowed.add(cleaned);
    });
  }

  if (reqOrigin && allowed.has(reqOrigin)) {
    return reqOrigin;
  }
  return selfOrigin;
}

function corsHeaders(request, env) {
  return {
    'Access-Control-Allow-Origin': resolveAllowedOrigin(request, env),
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  };
}

function jsonResponse(request, env, status, payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...getSecurityHeaders(),
      ...corsHeaders(request, env),
      ...extraHeaders
    }
  });
}

function checkRateLimit(request) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const now = Date.now();
  const entry = ipBuckets.get(ip);

  if (!entry || now >= entry.resetAt) {
    ipBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfter: 0 };
  }

  if (entry.count >= RATE_LIMIT_MAX_AI) {
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { allowed: false, retryAfter };
  }

  entry.count += 1;
  return { allowed: true, retryAfter: 0 };
}

async function readJsonBody(request) {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > 100_000) {
    throw new Error('Payload too large');
  }
  const text = await request.text();
  if (text.length > 100_000) {
    throw new Error('Payload too large');
  }
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error('Invalid JSON body');
  }
}

function validateBasicInput(body) {
  const originalRequest = typeof body?.originalRequest === 'string' ? body.originalRequest.trim() : '';
  if (!originalRequest || originalRequest.length > 15000) {
    return { ok: false, error: 'originalRequest must be a non-empty string (max 15000 chars)' };
  }
  const customTitle = typeof body?.customTitle === 'string' ? body.customTitle.trim().slice(0, 120) : undefined;
  const localAnalysis =
    body?.localAnalysis && typeof body.localAnalysis === 'object' ? body.localAnalysis : undefined;
  return { ok: true, data: { originalRequest, customTitle, localAnalysis } };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method.toUpperCase();

    // Enforce HTTPS redirect on non-local hosts
    if (url.protocol === 'http:' && url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }

    if (method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...getSecurityHeaders(),
          ...corsHeaders(request, env)
        }
      });
    }

    if (pathname === '/health' && method === 'GET') {
      return jsonResponse(request, env, 200, {
        ok: true,
        service: 'briefready-backend',
        hasMode2Key: Boolean(env.GEMINI_API_KEY_MODE2 || env.GEMINI_API_KEY),
        hasMode3Key: Boolean(env.GEMINI_API_KEY_MODE3 || env.GEMINI_API_KEY)
      });
    }

    if (pathname.startsWith('/api/')) {
      if (method !== 'POST') {
        return jsonResponse(request, env, 405, { error: 'Method not allowed' });
      }
      const contentType = String(request.headers.get('content-type') || '');
      if (!contentType.startsWith('application/json')) {
        return jsonResponse(request, env, 415, { error: 'Content-Type must be application/json' });
      }

      let body;
      try {
        body = await readJsonBody(request);
      } catch (err) {
        return jsonResponse(request, env, 400, { error: err.message });
      }

      const parsed = validateBasicInput(body);
      if (!parsed.ok) {
        return jsonResponse(request, env, 400, { error: parsed.error });
      }

      if (pathname === '/api/ambiguity') {
        const ambiguity = evaluateAmbiguity(parsed.data.originalRequest);
        return jsonResponse(request, env, 200, ambiguity);
      }

      const rate = checkRateLimit(request);
      if (!rate.allowed) {
        return jsonResponse(
          request,
          env,
          429,
          { error: 'Too many requests. Please wait a moment and try again.' },
          { 'Retry-After': String(rate.retryAfter) }
        );
      }

      const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

      if (pathname === '/api/analyze') {
        try {
          const ambiguity = evaluateAmbiguity(parsed.data.originalRequest);
          if (ambiguity.level === 1) {
            return jsonResponse(request, env, 200, {
              engine: 'mode1_local_js',
              runLocally: true,
              ambiguity
            });
          }

          const isMode2 = ambiguity.level === 2;
          const runner = isMode2 ? runStandardAnalysis : runDeepAnalysis;
          const apiKey = isMode2
            ? env.GEMINI_API_KEY_MODE2 || env.GEMINI_API_KEY
            : env.GEMINI_API_KEY_MODE3 || env.GEMINI_API_KEY;

          const result = await runner({
            originalRequest: parsed.data.originalRequest,
            customTitle: parsed.data.customTitle,
            localAnalysis: parsed.data.localAnalysis,
            apiKey,
            model
          });

          return jsonResponse(request, env, 200, result);
        } catch (err) {
          console.error(JSON.stringify({ route: '/api/analyze', error: err.name, message: err.message }));
          const status = err.name === 'ZodError' ? 502 : 500;
          return jsonResponse(request, env, status, {
            error: 'Analysis service is temporarily unavailable. Please try again.'
          });
        }
      }

      if (pathname === '/api/analyze/standard') {
        try {
          const result = await runStandardAnalysis({
            originalRequest: parsed.data.originalRequest,
            customTitle: parsed.data.customTitle,
            localAnalysis: parsed.data.localAnalysis,
            apiKey: env.GEMINI_API_KEY_MODE2 || env.GEMINI_API_KEY,
            model
          });
          return jsonResponse(request, env, 200, result);
        } catch (err) {
          console.error(JSON.stringify({ route: '/api/analyze/standard', error: err.name, message: err.message }));
          return jsonResponse(request, env, 500, {
            error: 'Standard analysis is temporarily unavailable. Please try again.'
          });
        }
      }

      if (pathname === '/api/analyze/deep') {
        try {
          const result = await runDeepAnalysis({
            originalRequest: parsed.data.originalRequest,
            customTitle: parsed.data.customTitle,
            localAnalysis: parsed.data.localAnalysis,
            apiKey: env.GEMINI_API_KEY_MODE3 || env.GEMINI_API_KEY,
            model
          });
          return jsonResponse(request, env, 200, result);
        } catch (err) {
          console.error(JSON.stringify({ route: '/api/analyze/deep', error: err.name, message: err.message }));
          const status = err.name === 'ZodError' ? 502 : 500;
          return jsonResponse(request, env, status, {
            error: 'Deep analysis is temporarily unavailable. Please try again.'
          });
        }
      }

      return jsonResponse(request, env, 404, { error: 'Not found' });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return jsonResponse(request, env, 404, { error: 'Not found' });
  }
};
