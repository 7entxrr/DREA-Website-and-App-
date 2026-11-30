import "server-only";

/**
 * The app only listens on 127.0.0.1, but a page open in another tab could still
 * try to POST to it. Require a same-host request with our custom header (which
 * forces a CORS preflight that we never approve) and a localhost Host header
 * (blocks DNS-rebinding).
 */
// Extra exact hostnames allowed (comma separated), e.g. the private Tailscale
// name "drea.tailnet-xxxx.ts.net". Only set this for private networks.
const EXTRA_HOSTS = (process.env.DREA_ALLOWED_HOSTS || "")
  .split(",")
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

function isAllowedHost(hostWithPort: string): boolean {
  const m = /^([a-z0-9.-]+|\[[0-9a-f:]+\])(:\d+)?$/.exec(hostWithPort);
  if (!m) return false;
  const h = m[1];
  return h === "127.0.0.1" || h === "localhost" || EXTRA_HOSTS.includes(h);
}

export function isTrustedRequest(req: Request): boolean {
  const host = (req.headers.get("host") || "").toLowerCase();
  const okHost = isAllowedHost(host);
  const origin = (req.headers.get("origin") || "").toLowerCase();
  let okOrigin = !origin;
  if (origin) {
    const om = /^https?:\/\/(.+)$/.exec(origin);
    okOrigin = !!om && isAllowedHost(om[1]);
  }
  const hasHeader = req.headers.get("x-drea") === "1";
  return okHost && okOrigin && hasHeader;
}
