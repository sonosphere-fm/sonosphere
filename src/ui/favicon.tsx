import { useEffect } from "react";
import icon from "../../brand/icon.svg" with { type: "text" };
import { isProfileAccent } from "../../shared/profile-accent";
import { contrast } from "./profile-accent";

function isDarkMode() {
  const root = document.documentElement;
  const scheme = root.dataset.scheme;
  if (scheme === "dark") return true;
  if (scheme === "light") return false;
  return matchMedia("(prefers-color-scheme: dark)").matches;
}

function currentBackground() {
  const root = document.documentElement;
  if (root.dataset.profileShell === "custom") {
    const accent = root.style.getPropertyValue("--profile-accent-raw").trim();
    if (isProfileAccent(accent)) return accent;
  }
  return isDarkMode() ? "#101114" : "#2438d6";
}

function buildHref() {
  const bg = currentBackground();
  const artwork =
    contrast(bg, "#ffcf33") < 3
      ? icon.replaceAll("#ffcf33", "#1a299f").replaceAll("#e3b532", "#172486").replaceAll("#cca035", "#131e73")
      : icon;
  const svg = artwork.replace('color="#2438d6"', `color="${bg}"`);
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function Favicon() {
  useEffect(() => {
    const update = () => {
      const href = buildHref();
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]');
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        link.type = "image/svg+xml";
        link.setAttribute("sizes", "any");
        document.head.appendChild(link);
      }
      if (link.getAttribute("href") !== href) link.setAttribute("href", href);
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-scheme", "data-profile-shell", "style"],
    });
    const media = matchMedia("(prefers-color-scheme: dark)");
    const onMedia = () => update();
    media.addEventListener("change", onMedia);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", onMedia);
    };
  }, []);
  return null;
}
