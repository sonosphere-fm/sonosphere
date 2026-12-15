import { useEffect, useState, type FormEvent } from "react";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { createPortal, preload } from "react-dom";
import { Link, useNavigate, useParams } from "react-router-dom";
import { t } from "../../i18n";
import { api, date, imageUrl, invalidate, invalidateMatching, qs, useApi, useAuth, userUrl } from "../../lib";
import { Async, Empty, Section, sectionHeadClass, sectionHeadingClass, useAction } from "../../ui/base";
import { ImageWithFallback } from "../../ui/image";
import { Loading } from "../../ui/loading";
import { ReportButton, Shoutbox } from "../../ui/shoutbox";
import { Button, Modal, Textarea, useConfirm } from "../../kit";
import { StarIcon } from "../../icons";
import { ThumbsUpIcon, ThumbsDownIcon, DeleteIcon, ChevLeftIcon, ChevronIcon } from "../../icons";
import { UploadImage } from "./shared";
import {
  IMAGE_CREDIT_MAX,
  IMAGE_EDGES,
  type GalleryImage,
  type GalleryList,
  type GalleryVote,
} from "../../../shared/images";

type Kind = "artist" | "album";
type Props = { type: Kind; id: number; name: string; base: string };

const galleryButton = "[border:0] [background:none] text-site-muted";
const tileButton = "grid place-items-center w-[30px] h-[30px] p-[0] [@media(pointer:coarse)]:size-[40px]";
const photoVoteButton =
  "inline-flex items-center gap-[6px] w-auto h-[30px] p-[0_8px] [@media(pointer:coarse)]:h-[40px]";
const voteButton = `gallery-vote ${galleryButton} [&:hover:not(:disabled):not([aria-pressed=true])]:text-site-ink aria-pressed:text-site-link disabled:opacity-[0.45] disabled:cursor-default`;
const mainLabel = "bg-[var(--sun)] text-site-on-sun text-[12px] [font-weight:700] uppercase [letter-spacing:0.06em]";
const photoNav =
  "photo-nav absolute top-[50%] [translate:0_-50%] z-1 grid place-items-center size-[40px] [border:0] bg-[rgb(0_0_0/0.45)] text-[#fff] text-[20px] [transition:background-color_0.15s] [&:hover]:bg-[rgb(0_0_0/0.65)] [&:hover]:text-[#fff]";
const galleryGrid =
  "image-gallery grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-[20px] list-none m-[0] p-[0] upto-560:grid-cols-[repeat(auto-fill,minmax(140px,1fr))] upto-560:gap-[14px]";
const photoViewport = "h-[min(70vh,640px)] upto-560:h-[min(60vh,480px)]";
const galleryVotes =
  "gallery-votes flex items-center gap-[2px] p-[2px_4px_2px_2px] [border-width:0_1px_1px] [border-style:solid] [border-color:var(--line)] bg-[var(--card)]";

export function ImageGallerySkeleton() {
  const { image } = useParams();
  const { me } = useAuth();
  return (
    <Section title={t("music.images")} aside={me ? <Skeleton width={112} height={36} radius="none" /> : undefined}>
      <Loading>
        {image ? (
          <>
            <div className={photoViewport}>
              <Skeleton radius="none" />
            </div>
            <div className="flex items-center justify-between border-b border-site-line py-2.5">
              <Skeleton width="min(48%, 18rem)" height={15} radius="none" />
              <Skeleton width={110} height={30} radius="none" />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} width={64} height={64} radius="none" />
              ))}
            </div>
          </>
        ) : (
          <ul className={galleryGrid} aria-hidden="true">
            {Array.from({ length: 10 }, (_, i) => (
              <li key={i} className="gallery-item min-w-0">
                <div className="aspect-square border border-site-line">
                  <Skeleton radius="none" />
                </div>
                <div className={galleryVotes}>
                  <Skeleton width={28} height={17} radius="none" />
                  <div className="grid h-[30px] flex-1 place-items-center pointer-coarse:h-10">
                    <Skeleton width={22} height={13} radius="none" />
                  </div>
                  <Skeleton width={28} height={17} radius="none" />
                </div>
                <div className="mt-[6px] grid h-5 items-center">
                  <Skeleton width="65%" height={12} radius="none" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Loading>
    </Section>
  );
}

export function ImageGallery({ type, id, name, base }: Props) {
  const q = useApi<GalleryList>(`/gallery${qs({ type, id })}`);
  const { me } = useAuth();
  const { image: shown } = useParams();
  const refreshArtwork = () => {
    invalidate("/gallery/favorites");
    invalidateMatching((path) => /^\/(?:artist\/(?:albums|tracks|similar)|track|album|artist)\?/.test(path));
  };
  const refresh = () => {
    q.reload();
    refreshArtwork();
  };
  const apply = (list: GalleryList) => {
    q.setData(list);
    refreshArtwork();
  };

  return (
    <Async q={q}>
      {(g) => {
        if (shown) {
          const item = g.items.find((it) => it.image === shown);
          return item ? (
            <GalleryPhoto
              item={item}
              items={g.items}
              type={type}
              id={id}
              name={name}
              base={base}
              onApply={apply}
              onDone={refresh}
            />
          ) : (
            <section className="section">
              <Empty>{t("common.nothingHere")}</Empty>
              <p className="gallery-back m-[0] text-[14px] [font-weight:600]">
                <Link to={`${base}/+images`}>{t("music.images")}</Link>
              </p>
            </section>
          );
        }
        return (
          <section className="section">
            <header className={`${sectionHeadClass} gallery-head items-center`}>
              <h2 className={sectionHeadingClass}>{t("music.images")}</h2>
              {me && <UploadImage type={type} id={id} onDone={refresh} />}
            </header>
            {g.items.length ? (
              <ul className={galleryGrid}>
                {g.items.map((item, i) => (
                  <GalleryItem
                    key={item.id}
                    item={item}
                    name={name}
                    base={base}
                    position={i + 1}
                    total={g.items.length}
                    onApply={apply}
                  />
                ))}
              </ul>
            ) : (
              <Empty>{t("common.nothingHere")}</Empty>
            )}
          </section>
        );
      }}
    </Async>
  );
}

function useGalleryActions(
  item: GalleryImage,
  name: string,
  onApply: (list: GalleryList) => void,
  afterRemove?: () => void
) {
  const { me } = useAuth();
  const act = useAction();
  const confirm = useConfirm();
  const canRemove = !!me && (item.uploaderId === me.id || me.role !== "user");

  const vote = (value: 1 | -1) =>
    act.run(async () => {
      const next: GalleryVote = item.mine === value ? 0 : value;
      onApply(await api<GalleryList>("/gallery/vote", { body: { entryId: item.id, value: next } }));
    });

  const favorite = () =>
    act.run(async () => {
      onApply(await api<GalleryList>("/gallery/favorite", { body: { entryId: item.id, favorite: !item.favorite } }));
    });

  const remove = () =>
    confirm.ask({
      title: t("music.removeImageTitle"),
      body: t("music.removeImageBody", { name }),
      action: t("music.removeImageAction"),
      danger: true,
      run: async () => {
        onApply(await api<GalleryList>(`/gallery/${item.id}`, { method: "DELETE" }));
        afterRemove?.();
      },
    });

  return { me, act, canRemove, vote, favorite, remove, dialog: confirm.dialog };
}

function FavoriteButton({
  item,
  busy,
  counts,
  onClick,
}: {
  item: GalleryImage;
  busy: boolean;
  counts?: boolean;
  onClick: () => void;
}) {
  const label = t(item.favorite ? "music.removeFavoriteArtwork" : "music.favoriteArtwork");
  return (
    <button
      type="button"
      className={`${voteButton} ${counts ? photoVoteButton : tileButton}`}
      aria-label={label}
      title={label}
      aria-pressed={!!item.favorite}
      disabled={busy}
      onClick={onClick}
    >
      <span className={item.favorite ? "text-site-link" : undefined}>
        <StarIcon />
      </span>
    </button>
  );
}

function VoteButtons({
  item,
  busy,
  canVote,
  counts,
  onVote,
}: {
  item: GalleryImage;
  busy: boolean;
  canVote: boolean;
  counts?: boolean;
  onVote: (value: 1 | -1) => void;
}) {
  const mine = canVote ? item.mine : 0;
  const className = `${voteButton} ${counts ? photoVoteButton : tileButton}`;
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={t("music.voteUp")}
        aria-pressed={mine === 1}
        disabled={!canVote || busy}
        onClick={() => onVote(1)}
      >
        <ThumbsUpIcon on={mine === 1} />
        {counts && (
          <span className="gallery-vote-count text-[13px] [font-weight:700] [font-variant-numeric:tabular-nums]">
            {item.up}
          </span>
        )}
      </button>
      {!counts && (
        <span className="gallery-score flex-1 text-center [font-weight:700] [font-variant-numeric:tabular-nums]">
          {item.score}
        </span>
      )}
      <button
        type="button"
        className={className}
        aria-label={t("music.voteDown")}
        aria-pressed={mine === -1}
        disabled={!canVote || busy}
        onClick={() => onVote(-1)}
      >
        {counts && (
          <span className="gallery-vote-count text-[13px] [font-weight:700] [font-variant-numeric:tabular-nums]">
            {item.down}
          </span>
        )}
        <ThumbsDownIcon on={mine === -1} />
      </button>
    </>
  );
}

function PersonalVote({ value }: { value: GalleryVote }) {
  return (
    <span
      className="gallery-personal-vote [&:not(:empty)]:block [&:not(:empty)]:[margin-block-start:6px] [&:not(:empty)]:text-site-link [&:not(:empty)]:text-[13px] [&:not(:empty)]:[font-weight:600]"
      aria-live="polite"
    >
      {value !== 0 && t(value === 1 ? "music.youVotedUp" : "music.youVotedDown")}
    </span>
  );
}

function GalleryItem({
  item,
  name,
  base,
  position,
  total,
  onApply,
}: {
  item: GalleryImage;
  name: string;
  base: string;
  position: number;
  total: number;
  onApply: (list: GalleryList) => void;
}) {
  const { me, act, canRemove, vote, favorite, remove, dialog } = useGalleryActions(item, name, onApply);
  const label = t(item.main ? "music.currentImageOf" : "music.imageOf", { position, total });

  return (
    <>
      <li className="gallery-item min-w-[0]">
        <Link
          className="gallery-tile relative block w-full aspect-[1] p-[0] [border:1px_solid_var(--line)] bg-[var(--panel)] text-site-ink overflow-hidden [&:hover]:border-site-ink [&:hover]:text-site-ink"
          to={`${base}/+images/${item.image}`}
          aria-label={label}
        >
          <ImageWithFallback src={imageUrl(item.image, "small")} alt="" className="gallery-thumb block w-full h-full" />
          {item.main && (
            <span
              className={`gallery-main ${mainLabel} absolute [inset-block-start:0] start-[0] p-[3px_8px]`}
              aria-hidden="true"
            >
              {t("music.currentImage")}
            </span>
          )}
        </Link>
        <div className={galleryVotes}>
          <VoteButtons item={item} busy={act.busy} canVote={!!me} onVote={vote} />
          {me && <FavoriteButton item={item} busy={act.busy} onClick={favorite} />}
          {canRemove && (
            <button
              type="button"
              className={`gallery-remove ${galleryButton} ${tileButton} ms-auto [&:hover]:text-site-ink`}
              aria-label={t("music.removeImage")}
              title={t("music.removeImage")}
              onClick={remove}
            >
              <DeleteIcon />
            </button>
          )}
        </div>
        {me && <PersonalVote value={item.mine} />}
        <p className="gallery-meta m-[6px_0_0] text-site-muted text-[13px] wrap-anywhere">
          {item.uploader ? (
            <Link className="text-site-muted [&:hover]:text-site-link" to={userUrl(item.uploader)}>
              {t("music.uploadedBy", { name: item.uploader })}
            </Link>
          ) : (
            <time className="block" dateTime={new Date(item.createdAt * 1000).toISOString()}>
              {date(item.createdAt)}
            </time>
          )}
        </p>
        {act.note}
      </li>
      {createPortal(dialog, document.body)}
    </>
  );
}

function photoSource({ image, width, height, resized }: GalleryImage) {
  const src = imageUrl(image);
  if (!resized || !width || !height) return { src };
  const small = imageUrl(image, "small");
  const edge = Math.max(width, height);
  if (edge <= IMAGE_EDGES.small) return { src: small };

  const smallWidth = Math.max(1, Math.round((width * IMAGE_EDGES.small) / edge));
  if (smallWidth === width) return { src };

  // Match the width of the contained photo inside the .photo-full stage.
  const ratio = width / height;
  const mobile = `min(calc(100vw - 40px), ${60 * ratio}vh, ${480 * ratio}px)`;
  const desktop = `min(calc(100vw - 40px), 1140px, ${70 * ratio}vh, ${640 * ratio}px)`;
  return {
    src,
    srcSet: `${small} ${smallWidth}w, ${src} ${width}w`,
    sizes: `(max-width: 560px) ${mobile}, ${desktop}`,
  };
}

function GalleryPhoto({
  item,
  items,
  type,
  id,
  name,
  base,
  onApply,
  onDone,
}: {
  item: GalleryImage;
  items: GalleryImage[];
  type: Kind;
  id: number;
  name: string;
  base: string;
  onApply: (list: GalleryList) => void;
  onDone: () => void;
}) {
  const navigate = useNavigate();
  const { me, act, canRemove, vote, favorite, remove, dialog } = useGalleryActions(item, name, onApply, () =>
    navigate(`${base}/+images`)
  );
  const [crediting, setCrediting] = useState(false);
  const at = items.findIndex((it) => it.id === item.id);
  const prev = at > 0 ? items[at - 1] : null;
  const next = at >= 0 && at < items.length - 1 ? items[at + 1] : null;

  useEffect(() => {
    if (!next) return;
    const { src, srcSet, sizes } = photoSource(next);
    preload(src, { as: "image", imageSrcSet: srcSet, imageSizes: sizes, fetchPriority: "low" });
  }, [next]);

  return (
    <section className="section gallery-photo [&>.section]:mt-[32px] [&_.section-head]:items-center">
      <header className={`${sectionHeadClass} gallery-head`}>
        <h2 className={sectionHeadingClass}>
          <Link to={`${base}/+images`}>{t("music.images")}</Link>
        </h2>
        <span className="photo-count text-site-muted text-[14px] [font-variant-numeric:tabular-nums]">
          {at + 1} / {items.length}
        </span>
        {me && <UploadImage type={type} id={id} onDone={onDone} />}
      </header>
      <div className="photo-stage relative overflow-hidden bg-[var(--panel)]">
        <div
          className="photo-backdrop absolute inset-[-40px] bg-cover bg-center [filter:blur(40px)_brightness(0.55)]"
          style={{ backgroundImage: `url(${imageUrl(item.image, "small")})` }}
        />
        {prev && (
          <Link
            className={`${photoNav} photo-prev start-[10px]`}
            to={`${base}/+images/${prev.image}`}
            aria-label={t("music.previous")}
          >
            <ChevLeftIcon />
          </Link>
        )}
        <ImageWithFallback
          className={`photo-full relative block w-full ${photoViewport} [&>img]:object-contain`}
          {...photoSource(item)}
          width={item.width ?? undefined}
          height={item.height ?? undefined}
          alt={name}
          loading="eager"
        />
        {next && (
          <Link
            className={`${photoNav} photo-next end-[10px]`}
            to={`${base}/+images/${next.image}`}
            aria-label={t("music.next")}
          >
            <ChevronIcon />
          </Link>
        )}
      </div>
      <div className="photo-bar flex items-center justify-between gap-[8px_16px] flex-wrap p-[10px_0] [border-bottom:1px_solid_var(--line)]">
        <p className="photo-meta flex items-center gap-[6px_12px] flex-wrap m-[0] text-site-muted text-[14px] [&_a]:text-site-muted [&_a:hover]:text-site-link">
          {item.main && (
            <span className={`gallery-main-open ${mainLabel} inline-block p-[1px_7px]`}>{t("music.currentImage")}</span>
          )}
          {item.uploader && <Link to={userUrl(item.uploader)}>{t("music.uploadedBy", { name: item.uploader })}</Link>}
          <time dateTime={new Date(item.createdAt * 1000).toISOString()}>{date(item.createdAt)}</time>
          {me && item.uploaderId !== me.id && <ReportButton type="image" id={item.id} />}
        </p>
        <div className="photo-votes flex items-center gap-[4px]">
          <VoteButtons item={item} busy={act.busy} canVote={!!me} counts onVote={vote} />
          {me && <FavoriteButton item={item} busy={act.busy} counts onClick={favorite} />}
          {canRemove && (
            <button
              type="button"
              className={`gallery-remove ${galleryButton} ${tileButton} ms-[4px] [&:hover]:text-site-ink`}
              aria-label={t("music.removeImage")}
              title={t("music.removeImage")}
              onClick={remove}
            >
              <DeleteIcon />
            </button>
          )}
        </div>
      </div>
      {(item.credit || canRemove) && (
        <p className="photo-credit flex items-baseline gap-[4px_12px] flex-wrap m-[10px_0_0] text-site-muted text-[14px] [overflow-wrap:anywhere]">
          {item.credit && <span>{t("music.imageCredit", { credit: item.credit })}</span>}
          {canRemove && (
            <button
              type="button"
              className="photo-credit-edit [border:0] [background:none] p-[0] text-site-link [&:hover]:underline"
              onClick={() => setCrediting(true)}
            >
              {item.credit ? t("music.editImageCredit") : t("music.addImageCredit")}
            </button>
          )}
        </p>
      )}
      {me && <PersonalVote value={item.mine} />}
      {act.note}
      {items.length > 1 && (
        <ul className="photo-thumbs flex flex-wrap gap-[8px] m-[12px_0_0] p-[0] [list-style:none]">
          {items.map((it, n) => (
            <li key={it.id}>
              <Link
                className="photo-thumb block size-[64px] bg-[var(--panel)] opacity-[0.5] [transition:opacity_0.15s] [&:hover:not([aria-current=page])]:opacity-[0.8] aria-[current=page]:opacity-[1]"
                to={`${base}/+images/${it.image}`}
                aria-current={it.id === item.id ? "page" : undefined}
                aria-label={`${n + 1} / ${items.length}`}
              >
                <ImageWithFallback className="photo-thumb-img w-full h-full" src={imageUrl(it.image, "small")} alt="" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Section title={t("music.wall")}>
        <Shoutbox key={item.id} type="image" id={item.id} limit={10} word="comment" />
      </Section>
      {createPortal(dialog, document.body)}
      {crediting &&
        createPortal(<CreditDialog item={item} onApply={onApply} close={() => setCrediting(false)} />, document.body)}
    </section>
  );
}

function CreditDialog({
  item,
  onApply,
  close,
}: {
  item: GalleryImage;
  onApply: (list: GalleryList) => void;
  close: () => void;
}) {
  const [credit, setCredit] = useState(item.credit ?? "");
  const act = useAction();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    act.run(async () => {
      onApply(await api<GalleryList>(`/gallery/${item.id}`, { method: "PATCH", body: { credit } }));
      close();
    });
  };
  return (
    <Modal title={t("music.imageCreditTitle")} onClose={close}>
      <form className="form" onSubmit={submit}>
        <p>{t("music.imageCreditHint")}</p>
        <label>
          {t("music.imageCreditLabel")}
          <Textarea
            autoFocus
            maxLength={IMAGE_CREDIT_MAX}
            rows={3}
            value={credit}
            onChange={(event) => setCredit(event.target.value)}
          />
        </label>
        {act.note}
        <Button kind="btn" loading={act.busy}>
          {t("music.save")}
        </Button>
      </form>
    </Modal>
  );
}
