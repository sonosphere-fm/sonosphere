import { useEffect, useRef, useState } from "react";
import sonia from "../../brand/sonia.webp";
import { logger } from "../../shared/log";

const log = logger("sonia");

export function Mascot({ className = "mascot" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let running = false;
    let queued = false;
    let lastKey = "";
    const paint = async () => {
      if (running) {
        queued = true;
        return;
      }
      running = true;
      try {
        const { paintMascot, readPalette } = await import("./sonia-render");
        do {
          queued = false;
          const palette = readPalette(canvas.parentElement);
          const key = `${palette.hair}|${palette.clothes}|${palette.highlight}|${palette.gold}`;
          if (key === lastKey) continue;
          await paintMascot(canvas, palette);
          if (cancelled) return;
          lastKey = key;
          setReady(true);
        } while (queued);
      } catch (error) {
        log.debug("could not recolor the mascot", { error });
      } finally {
        running = false;
      }
    };
    const update = () => {
      void paint();
    };
    update();
    const observer = typeof MutationObserver === "undefined" ? null : new MutationObserver(update);
    observer?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-scheme", "data-profile-shell", "style"],
    });
    const media = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
    media?.addEventListener("change", update);
    return () => {
      cancelled = true;
      observer?.disconnect();
      media?.removeEventListener("change", update);
    };
  }, []);
  return (
    <>
      <img
        className={`${className} h-auto outline-none`}
        src={sonia}
        alt=""
        width={400}
        height={519}
        loading="lazy"
        style={ready ? { display: "none" } : undefined}
      />
      <canvas
        ref={canvasRef}
        className={`${className} h-auto outline-none`}
        aria-hidden="true"
        style={ready ? undefined : { display: "none" }}
      />
    </>
  );
}
