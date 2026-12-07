import { derivePalette, LIGHT_PALETTE, normalizeHex, type MascotPalette } from "../../shared/mascot";

function resolveColor(value: string | null | undefined): string | null {
  const direct = normalizeHex(value);
  if (direct || !value) return direct;
  if (typeof document === "undefined") return null;
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return null;
  context.fillStyle = "#000";
  context.fillStyle = value;
  return normalizeHex(String(context.fillStyle));
}

function themeColor(name: string, scope: Element): string | null {
  if (!scope.isConnected) return null;
  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  probe.style.display = "none";
  scope.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return resolveColor(color);
}

function prefersDark(scope: Element): boolean {
  const scheme = getComputedStyle(scope).colorScheme;
  if (scheme === "dark") return true;
  if (scheme === "light") return false;
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
}

export function readPalette(scope?: Element | null): MascotPalette {
  const profile = scope?.closest<Element>('[data-profile-accent="custom"]') ?? null;
  const host = profile ?? scope ?? document.body;
  const sun = themeColor("--sun", host);
  const custom = !!profile || document.documentElement.dataset.profileShell === "custom";
  if (!custom && !prefersDark(host)) return { ...LIGHT_PALETTE, gold: sun ?? LIGHT_PALETTE.gold };
  return derivePalette(themeColor("--black", host), themeColor("--panel", host), sun, sun);
}
