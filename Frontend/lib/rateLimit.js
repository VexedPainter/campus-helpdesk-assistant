export function createRateLimiter({ limit = 5, windowMs = 60_000 } = {}) {
  const buckets = new Map();

  return {
    check(key, now = Date.now()) {
      const id = key || 'unknown';
      const cutoff = now - windowMs;
      const timestamps = (buckets.get(id) || []).filter((t) => t > cutoff);

      if (timestamps.length >= limit) {
        const oldest = timestamps[0];
        const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
        buckets.set(id, timestamps);
        return { allowed: false, remaining: 0, retryAfterSeconds };
      }

      timestamps.push(now);
      buckets.set(id, timestamps);
      return {
        allowed: true,
        remaining: Math.max(0, limit - timestamps.length),
        retryAfterSeconds: 0,
      };
    },
    reset() {
      buckets.clear();
    },
  };
}

export const enquiryRateLimiter = createRateLimiter({ limit: 5, windowMs: 60_000 });

export function getClientIp(request) {
  const xff = request.headers?.get?.('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  const realIp = request.headers?.get?.('x-real-ip');
  if (realIp) return realIp.trim();
  return '127.0.0.1';
}
