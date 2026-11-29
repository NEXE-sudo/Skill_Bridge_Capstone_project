import { ipKeyGenerator } from "express-rate-limit";
import type { Request } from "express";

export function requestIpRateLimitKey(req: Request): string {
  return ipKeyGenerator(req.ip ?? req.socket.remoteAddress ?? "unknown");
}
