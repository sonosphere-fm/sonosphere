import { useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";

type ImageProps = Pick<ComponentProps<"img">, "width" | "height" | "srcSet" | "sizes"> & {
  src?: string | null;
  alt: string;
  className?: string;
  fallback?: ReactNode;
  errorFallback?: ReactNode;
  loading?: "lazy" | "eager";
  onLoad?: (img: HTMLImageElement) => void;
};

export const imageFrameClass =
  "image-frame block [:where(&)]:relative overflow-hidden [&>:where(img)]:absolute [&>:where(img)]:inset-0 " +
  "[&>:where(img)]:size-full [&>:where(img)]:object-cover [&>:where(img)]:[border-radius:inherit]";

export const artFallbackClass = "art-none bg-(--art-none) [&_svg]:fill-(--art-glyph)";
const artFrameClass = "[:where(&.art)]:aspect-square [:where(&.art)]:w-full [:where(&.art)]:bg-site-panel";

export function ImageWithFallback(props: ImageProps) {
  // A new URL gets fresh state and cannot inherit errors from the previous image.
  return <ImageState key={props.src} {...props} />;
}

export const bannerStyle = ({ bannerBlur, bannerTint }: { bannerBlur?: number; bannerTint?: number }) =>
  ({
    "--banner-filter": bannerBlur ? `blur(${bannerBlur}px)` : undefined,
    "--banner-tint": bannerTint === undefined ? undefined : bannerTint / 100,
    "--banner-text-outline":
      bannerTint === undefined || bannerTint === 100
        ? undefined
        : "0 0 2px var(--bg), 0 0 2px var(--bg), 0 0 4px var(--bg), 0 0 4px var(--bg), 0 0 6px var(--bg)",
  }) as CSSProperties;

export function BannerImage({ className = "", ...props }: Omit<ImageProps, "alt">) {
  const framing =
    "hero-banner pointer-events-none absolute inset-0 overflow-hidden bg-cover bg-center " +
    "[&>img]:[filter:var(--banner-filter,none)] after:absolute after:inset-0 after:opacity-(--banner-tint,1) after:content-[''] " +
    "after:[background:linear-gradient(0deg,var(--bg)_0%,transparent_75%),linear-gradient(90deg,color-mix(in_srgb,var(--bg)_82%,transparent),color-mix(in_srgb,var(--bg)_55%,transparent))] " +
    "[.profile-theme[data-profile-accent=custom]_&]:after:[background:var(--profile-banner-shade)]";
  return <ImageWithFallback {...props} alt="" className={`${framing} ${className}`} />;
}

function ImageState({
  src,
  alt,
  className = "",
  fallback = null,
  errorFallback = fallback,
  loading = "lazy",
  width,
  height,
  srcSet,
  sizes,
  onLoad,
}: ImageProps) {
  const [state, setState] = useState<"loading" | "loaded" | "error">(src ? "loading" : "error");
  return (
    <span
      className={`${imageFrameClass} ${artFrameClass} [&:not(.art-eager):not([data-state=loaded])>img]:opacity-0 ${className}`}
      data-state={state}
    >
      {state !== "loaded" && (state === "error" ? errorFallback : fallback)}
      {src && state !== "error" && (
        <img
          sizes={sizes}
          srcSet={srcSet}
          src={src}
          alt={alt}
          width={width}
          height={height}
          loading={loading}
          decoding="async"
          aria-hidden={state !== "loaded"}
          onLoad={(e) => {
            const ok = e.currentTarget.naturalWidth > 0;
            setState(ok ? "loaded" : "error");
            if (ok) onLoad?.(e.currentTarget);
          }}
          onError={() => setState("error")}
        />
      )}
    </span>
  );
}
