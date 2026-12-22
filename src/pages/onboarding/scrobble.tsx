import { useState } from "react";
import { Suspense } from "../../suspense";
import { imageUrl, num, useApi } from "../../lib";
import { ALBUMS_PATH, type Album } from "./system";
import { t } from "../../i18n";
import { Arrow } from "../../icons";
import { Button } from "../../kit";
import {
  actionsClass,
  eyebrowClass,
  ledeClass,
  primaryButtonKind,
  progressTrackClass,
  Rise,
  titleClass,
} from "./parts";

function ScrobbleDemo() {
  const { data } = useApi<{ items: Album[] }>(ALBUMS_PATH);
  const [plays, setPlays] = useState(0);
  const items = data?.items ?? [];
  if (!items.length) return null;
  const now = items[plays % items.length];
  return (
    <div className="ob-demo mt-6 flex items-stretch gap-2.5">
      <div className="ob-track flex min-w-0 flex-1 items-center gap-3.5 bg-(--ob-paper) py-3 pr-4 pl-3 text-(--ob-ink)">
        {now.image && <img className="size-14 object-cover" src={imageUrl(now.image, "small")} alt="" />}
        <div className="grid min-w-0 flex-1">
          <span className={`${eyebrowClass} text-(--ob-subtle-ink)`}>{t("onboarding.nowPlaying")}</span>
          <b className="truncate">{now.title}</b>
          <span className="ob-artist truncate text-[14px] text-(--ob-subtle-ink)">{now.artist}</span>
          <div className={progressTrackClass}>
            <div
              className="ob-fill h-full origin-left animate-[ob-play_2.6s_linear_infinite] bg-(--ob-blue)"
              onAnimationIteration={() => setPlays((p) => p + 1)}
            />
          </div>
        </div>
      </div>
      <div className="ob-count grid min-w-[112px] place-content-center justify-items-center">
        <b
          key={plays}
          className="ob-tick animate-[ob-tick_0.45s_var(--ob-spring)] [font:700_40px/1.1_var(--display)] tracking-[-0.03em] tabular-nums"
        >
          {num(plays)}
        </b>
        <span className={`${eyebrowClass} text-(--ob-soft)`}>{t("onboarding.scrobbleLabel", { count: plays })}</span>
      </div>
    </div>
  );
}

export default function Scrobble({ onNext }: { onNext: () => void }) {
  return (
    <>
      <Rise i={0}>
        <h2 className={titleClass}>{t("onboarding.scrobbleTitle")}</h2>
      </Rise>
      <Rise i={1}>
        <p className={ledeClass}>{t("onboarding.scrobbleBody")}</p>
      </Rise>
      <Rise i={2}>
        <Suspense fallback={null}>
          <ScrobbleDemo />
        </Suspense>
      </Rise>
      <Rise i={3} className={actionsClass}>
        <Button kind={primaryButtonKind} type="button" onClick={onNext}>
          {t("onboarding.next")} <Arrow />
        </Button>
      </Rise>
    </>
  );
}
