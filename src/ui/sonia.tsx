import { useEffect, useRef } from "react";
import { mascotUrl, MASCOT_HEIGHT, MASCOT_PLACEHOLDER, MASCOT_WIDTH } from "../../shared/mascot";
import { logger } from "../../shared/log";
import { readPalette } from "./sonia-palette";

const log = logger("sonia");

export function Mascot({ className = "mascot" }: { className?: string }) {
  const imageRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const image = imageRef.current;
    if (!image) return;
    let cancelled = false;
    let lastUrl = image.getAttribute("src") ?? "";
    const update = () => {
      if (cancelled) return;
      try {
        const url = mascotUrl(readPalette(image.parentElement));
        if (url === lastUrl) return;
        lastUrl = url;
        image.src = url;
      } catch (error) {
        log.debug("could not update the mascot", { error });
      }
    };
    update();
    const observer = typeof MutationObserver === "undefined" ? null : new MutationObserver(update);
    observer?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-scheme", "data-profile-shell", "style"],
    });
    const profile = image.closest(".profile-theme");
    if (profile && profile !== document.documentElement)
      observer?.observe(profile, { attributes: true, attributeFilter: ["data-profile-accent", "style"] });
    const media = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
    media?.addEventListener("change", update);
    return () => {
      cancelled = true;
      observer?.disconnect();
      media?.removeEventListener("change", update);
    };
  }, []);
  return (
    <img
      ref={imageRef}
      className={`${className} h-auto outline-none`}
      src={MASCOT_PLACEHOLDER}
      alt=""
      width={MASCOT_WIDTH}
      height={MASCOT_HEIGHT}
      loading="lazy"
    />
  );
}
