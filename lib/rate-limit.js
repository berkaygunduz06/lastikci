export async function consumeRateLimit(store, {
  key,
  limit,
  windowSeconds,
}) {
  if (!key || !limit || !windowSeconds) {
    throw new TypeError('key, limit and windowSeconds are required');
  }

  if (store?.rpc) {
    const { data, error } = await store.rpc('consume_rate_limit', {
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) {
      throw new Error('Rate limit check failed');
    }
    return {
      allowed: Boolean(data?.allowed),
      remaining: Number(data?.remaining || 0),
    };
  }

  // In-memory fallback for tests only.
  const now = Date.now();
  const bucket = store.get(key) || { count: 0, resetAt: now + windowSeconds * 1000 };
  if (bucket.resetAt <= now) {
    bucket.count = 0;
    bucket.resetAt = now + windowSeconds * 1000;
  }
  bucket.count += 1;
  store.set(key, bucket);
  return {
    allowed: bucket.count <= limit,
    remaining: Math.max(0, limit - bucket.count),
  };
}
