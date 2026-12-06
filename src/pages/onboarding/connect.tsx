import { t } from "../../i18n";
import { Arrow, ScrobbleIcon } from "../../icons";
import { Button } from "../../kit";
import { actionsClass, Card, cardIconClass, primaryButtonKind, Rise, titleClass } from "./parts";
import { BrandIcon } from "../../ui/profile-link-icon";

export default function Connect({ onNext }: { onNext: () => void }) {
  return (
    <>
      <Rise i={0}>
        <h2 className={titleClass}>{t("onboarding.connectTitle")}</h2>
      </Rise>
      <div className="mt-6 grid grid-cols-2 gap-2.5 [@media(max-width:900px)]:grid-cols-1">
        <Rise i={1} className="flex">
          <Card
            tile
            icon={
              <span className={`${cardIconClass} bg-[#1ed760] text-black`}>
                <BrandIcon brand="spotify" />
              </span>
            }
            title="Spotify"
            sub={t("onboarding.spotifyBody")}
            to="/settings/applications?from=onboarding#spotify"
          />
        </Rise>
        <Rise i={2} className="flex">
          <Card
            tile
            icon={
              <span className={`${cardIconClass} bg-(--ob-blue) text-white`}>
                <ScrobbleIcon />
              </span>
            }
            title={t("onboarding.anyScrobblerTitle")}
            sub={t("onboarding.anyScrobblerBody")}
            to="/settings/applications?from=onboarding#scrobblers"
          />
        </Rise>
      </div>
      <Rise i={3} className={actionsClass}>
        <Button kind={primaryButtonKind} type="button" onClick={onNext}>
          {t("onboarding.finish")} <Arrow />
        </Button>
      </Rise>
    </>
  );
}
