import { t } from "../../i18n";
import { Arrow } from "../../icons";
import { Button } from "../../kit";
import { actionsClass, ledeClass, outlineButtonKind, primaryButtonKind, Rise, titleClass } from "./parts";
import { userUrl } from "../../lib";

export default function Done({ username, importing }: { username?: string; importing: boolean }) {
  return (
    <>
      <Rise i={0}>
        <h2 className={titleClass}>{t("onboarding.doneTitle")}</h2>
      </Rise>
      <Rise i={1}>
        <p className={`${ledeClass} mx-auto`}>
          {importing ? t("onboarding.doneImporting") : t("onboarding.doneFresh")}
        </p>
      </Rise>
      <Rise i={2} className={`${actionsClass} justify-center`}>
        <Button kind={primaryButtonKind} href={username ? userUrl(username) : "/"}>
          {t("onboarding.goProfile")} <Arrow />
        </Button>
        <Button kind={outlineButtonKind} href="/charts">
          {t("onboarding.exploreCharts")}
        </Button>
      </Rise>
    </>
  );
}
