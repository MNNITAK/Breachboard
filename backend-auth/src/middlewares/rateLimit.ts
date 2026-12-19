import { Request, Response, NextFunction } from "express";

interface Options {
  windowMs: number;
  max: number;
  /** Bucket key for a request; return null to skip limiting. Defaults to the client IP. */
  key?: (req: Request) => string | null;
}

/**
 * Fixed-window, in-memory rate limiter. State is per process, so behind
 * several instances the effective limit is max x instances; move to a shared
 * store before scaling out.
 */
export const rateLimit = ({ windowMs, max, key }: Options) => {
  const hits = new Map<string, { count: number; resetAt: number }>();

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [bucket, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(bucket);
    }
  }, windowMs);
  sweep.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const bucket = key ? key(req) : req.ip ?? "unknown";
    if (bucket === null) return next();

    const now = Date.now();
    const entry = hits.get(bucket);
    if (!entry || entry.resetAt <= now) {
      hits.set(bucket, { count: 1, resetAt: now + windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      res.setHeader("Retry-After", Math.ceil((entry.resetAt - now) / 1000).toString());
      return res.status(429).json({ message: "Too many requests. Try again later." });
    }
    return next();
  };
};
