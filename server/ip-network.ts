import { isIP } from "node:net";

export const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

export function hextets(ip: string): string[] {
  const [head, tail = ""] = ip.toLowerCase().split("::");
  const a = head ? head.split(":") : [];
  const b = tail ? tail.split(":") : [];
  const fill = ip.includes("::") ? Array<string>(8 - a.length - b.length).fill("0") : [];
  return [...a, ...fill, ...b].map((h) => h.replace(/^0+(?=.)/, ""));
}

export function ipNetwork(ip: string): string {
  if (isIP(ip) !== 6) return ip;
  const host = new URL(`http://[${ip.split("%")[0]}]/`).hostname.slice(1, -1);
  const parts = hextets(host);
  if (parts.slice(0, 6).join(":") === "0:0:0:0:0:ffff") {
    const high = parseInt(parts[6]!, 16);
    const low = parseInt(parts[7]!, 16);
    return [high >> 8, high & 255, low >> 8, low & 255].join(".");
  }
  return `${parts.slice(0, 4).join(":")}::/64`;
}
