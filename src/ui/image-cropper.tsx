import { useEffect, useRef, useState } from "react";
import { Button, Modal } from "../kit";
import { moveCropDrag, type CropDrag, type Point } from "./crop-drag";
import { locale, t } from "../i18n";

type Source = { url: string; width: number; height: number };
const center: Point = { x: 0, y: 0 };
const cropToolClass =
  "inline-flex h-[64px] w-[96px] flex-[0_0_96px] cursor-pointer flex-col items-center justify-center gap-[2px] rounded-none border border-site-sun bg-site-sun p-[4px] text-[13px] font-semibold text-[#17150f] [&:hover:not(:disabled)]:border-site-sun-dark [&:hover:not(:disabled)]:bg-site-sun-dark disabled:cursor-default disabled:opacity-40";

export function ImageCropper({
  file,
  maxMb,
  kind,
  onClose,
  onSave,
}: {
  file: File;
  maxMb: number;
  kind: "avatar" | "banner";
  onClose: () => void;
  onSave: (image: Blob) => Promise<void>;
}) {
  const banner = kind === "banner";
  const gif = file.type === "image/gif" || /\.gif$/i.test(file.name);
  const aspect = banner ? 4 : 1;
  const [source, setSource] = useState<Source | null>(null);
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Point>(center);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const drag = useRef<CropDrag | null>(null);
  const currentOffset = useRef<Point>(center);
  const setPosition = (p: Point) => {
    currentOffset.current = p;
    setOffset(p);
  };

  // Listen for the entire gesture, including moves/releases outside the frame.
  // Pointer refs are updated synchronously, independent of React render timing.
  useEffect(() => {
    const move = (e: globalThis.PointerEvent) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      if (e.pointerType === "mouse" && !(e.buttons & 1)) {
        end();
        return;
      }
      if (e.cancelable) e.preventDefault();
      const p = moveCropDrag(d, e.pointerId, { x: e.clientX, y: e.clientY });
      if (p) {
        currentOffset.current = p;
        setOffset(p);
      }
    };
    const end = (e?: globalThis.PointerEvent) => {
      if (!drag.current || (e && e.pointerId !== drag.current.id)) return;
      drag.current = null;
      setDragging(false);
    };
    const blur = () => end();
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("blur", blur);
    return () => {
      drag.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("blur", blur);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (!active) return;
      if (image.naturalWidth * image.naturalHeight > 40_000_000) {
        setError(t("common.imageTooLarge"));
      } else setSource({ url, width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      if (active) setError(t("common.pictureOpenFailed"));
    };
    if (file.size > maxMb * 1_000_000) setError(t("common.imageExceedsUploadLimit", { max: maxMb }));
    else image.src = url;
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [file, maxMb]);

  const width = source ? (rotation % 180 ? source.height : source.width) : 1;
  const height = source ? (rotation % 180 ? source.width : source.height) : 1;
  // Coordinates use a frame width of one, independent of the viewport size.
  const scale = Math.max(1 / width, 1 / aspect / height) * zoom;
  const bound = (p: Point, z = zoom): Point => {
    const s = Math.max(1 / width, 1 / aspect / height) * z;
    const x = Math.max(0, (width * s - 1) / 2);
    const y = Math.max(0, (height * s - 1 / aspect) / 2);
    return { x: Math.max(-x, Math.min(x, p.x)), y: Math.max(-y, Math.min(y, p.y)) };
  };
  const changeZoom = (z: number) => {
    setZoom(z);
    setPosition(bound(currentOffset.current, z));
  };
  const reset = () => {
    setRotation(0);
    setZoom(1);
    setPosition(center);
  };
  const save = async () => {
    if (!source || busy) return;
    setBusy(true);
    setError("");
    try {
      if (gif) {
        await onSave(new Blob([file], { type: "image/gif" }));
        onClose();
        return;
      }
      const image = new Image();
      image.src = source.url;
      await image.decode();
      const edge = Math.max(1, Math.min(banner ? 1200 : 800, Math.floor(1 / scale)));
      const canvas = document.createElement("canvas");
      canvas.width = edge;
      canvas.height = Math.max(1, Math.round(edge / aspect));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error(t("common.picturePrepareFailed"));
      ctx.translate(edge / 2 + offset.x * edge, canvas.height / 2 + offset.y * edge);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(
        image,
        (-source.width * scale * edge) / 2,
        (-source.height * scale * edge) / 2,
        source.width * scale * edge,
        source.height * scale * edge
      );
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(t("common.pictureExportFailed")))), "image/webp", 0.92)
      );
      await onSave(blob);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (gif)
    return (
      <Modal
        title={banner ? t("common.uploadBanner") : t("common.uploadPicture")}
        width={720}
        onClose={() => {
          if (!busy) onClose();
        }}
      >
        {source && (
          <img
            src={source.url}
            alt={t("common.animatedPreview")}
            className="block w-full max-h-[420px] object-contain"
          />
        )}
        <p className="crop-hint text-[12px] text-site-muted [margin:0_0_22px] [line-height:1.6]">
          {t("common.gifHint")}
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="row">
          <Button kind="btn" type="button" loading={busy} disabled={!source} onClick={save}>
            {banner ? t("common.saveBanner") : t("common.savePicture")}
          </Button>
          <Button kind="btn ghost" type="button" disabled={busy} onClick={onClose}>
            {t("common.cancel")}
          </Button>
        </div>
      </Modal>
    );

  return (
    <Modal
      title={banner ? t("common.cropBanner") : t("common.cropPicture")}
      width={720}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="flex-[1_1_auto] min-h-0 overflow-y-auto px-[24px] pb-[24px] text-site-ink [@media(max-width:520px)]:px-[14px] [@media(max-width:520px)]:pb-[18px]"
        aria-busy={busy}
      >
        <div
          className={`crop-workspace relative grid place-items-center overflow-hidden border border-site-line bg-[#171923] ${banner ? "is-banner" : "is-avatar"} [@media(max-height:760px)]:px-[18px] [@media(max-height:760px)]:py-[16px] [@media(height>760px)]:[padding:28px_30px_46px] [@media(height>760px)_and_(max-width:520px)]:[padding:20px_18px_40px]`}
        >
          <div
            className={`crop-frame group/crop-frame isolate relative w-full touch-none select-none overflow-hidden bg-[#232633] [box-shadow:0_0_0_2000px_#0002] [outline:1px_solid_#ffffffb3] focus-visible:[outline:3px_solid_var(--sun)] focus-visible:outline-offset-[4px] ${banner ? "max-w-none" : "max-w-[clamp(160px,calc(75dvh-400px),340px)]"} ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
            style={{ aspectRatio: aspect }}
            tabIndex={source && !busy ? 0 : -1}
            role="group"
            aria-label={t("common.framingHint")}
            onKeyDown={(e) => {
              if (!source || busy || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
              e.preventDefault();
              const step = e.shiftKey ? 0.05 : 0.01;
              const p = currentOffset.current;
              setPosition(
                bound({
                  x: p.x + (e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0),
                  y: p.y + (e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0),
                })
              );
            }}
            onPointerDown={(e) => {
              if (!source || busy || e.button !== 0 || drag.current) return;
              e.preventDefault();
              e.currentTarget.focus({ preventScroll: true });
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = {
                id: e.pointerId,
                last: { x: e.clientX, y: e.clientY },
                offset: currentOffset.current,
                frameWidth: e.currentTarget.getBoundingClientRect().width,
                limit: { x: Math.max(0, (width * scale - 1) / 2), y: Math.max(0, (height * scale - 1 / aspect) / 2) },
              };
              setDragging(true);
            }}
            onPointerUp={(e) => {
              if (drag.current?.id !== e.pointerId) return;
              drag.current = null;
              setDragging(false);
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            }}
            onDragStart={(e) => e.preventDefault()}
          >
            {source ? (
              <img
                className="pointer-events-none absolute max-w-none select-none object-fill"
                src={source.url}
                draggable={false}
                alt=""
                style={{
                  width: `${source.width * scale * 100}%`,
                  height: `${source.height * scale * aspect * 100}%`,
                  left: `${50 + offset.x * 100}%`,
                  top: `${50 + offset.y * aspect * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                }}
              />
            ) : (
              <span className="crop-loading grid place-items-center h-full p-[18px] text-[#d2d1d9] text-center text-[14px]">
                {error ? t("common.chooseAnother") : t("common.openingPicture")}
              </span>
            )}
            <div
              className={`pointer-events-none absolute inset-0 [transition:opacity_0.15s] motion-reduce:[transition:none] group-focus-visible/crop-frame:opacity-100 ${dragging ? "opacity-100" : "opacity-0"}`}
              aria-hidden="true"
            >
              <i className="absolute inset-y-0 start-[33.333%] w-px bg-[#ffffff70]" />
              <i className="absolute inset-y-0 start-[66.666%] w-px bg-[#ffffff70]" />
              <i className="absolute inset-x-0 top-[33.333%] h-px bg-[#ffffff70]" />
              <i className="absolute inset-x-0 top-[66.666%] h-px bg-[#ffffff70]" />
            </div>
            {!banner && (
              <div
                className="crop-circle pointer-events-none absolute inset-0 rounded-[50%] border border-[#fff9] [box-shadow:0_0_0_160px_#0008]"
                aria-hidden="true"
              />
            )}
          </div>
        </div>
        <div className="flex items-center gap-[28px] pt-[22px] pb-[16px] [@media(max-width:520px)]:flex-wrap [@media(max-width:520px)]:gap-[18px] [@media(max-height:760px)]:pt-[14px] [@media(max-height:760px)]:pb-[10px]">
          <label className="crop-zoom block min-w-0 flex-1 text-[13px] font-semibold [@media(max-width:520px)]:basis-full">
            <span className="flex justify-between">
              {t("common.zoom")}{" "}
              <output className="font-normal text-site-muted tabular-nums">
                {zoom.toLocaleString(locale(), { style: "percent", maximumFractionDigits: 0 })}
              </output>
            </span>
            <input
              className="block w-full cursor-pointer [margin:10px_0_0] accent-site-sun-dark"
              type="range"
              min="1"
              max="4"
              step=".01"
              value={zoom}
              disabled={!source || busy}
              onChange={(e) => changeZoom(Number(e.target.value))}
            />
          </label>
          <div className="flex gap-[8px] [@media(max-width:520px)]:mt-[-12px]">
            <button
              className={cropToolClass}
              type="button"
              disabled={!source || busy}
              onClick={() => {
                setRotation((r) => (r + 90) % 360);
                setPosition(center);
                setZoom(1);
              }}
              aria-label={t("common.rotateLabel")}
            >
              ↻ <span>{t("common.rotate")}</span>
            </button>
            <button className={cropToolClass} type="button" disabled={!source || busy} onClick={reset}>
              {t("common.reset")}
            </button>
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-[10px] border-t border-site-line pt-[18px]">
          <Button kind="btn ghost" type="button" disabled={busy} onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button kind="btn" type="button" disabled={!source} loading={busy} onClick={save}>
            {banner ? t("common.saveBanner") : t("common.savePicture")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
