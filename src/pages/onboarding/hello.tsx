import { t, tx } from "../../i18n";
import { Arrow } from "../../icons";
import { Button } from "../../kit";
import { actionsClass, ledeClass, primaryButtonKind, Rise, titleClass } from "./parts";

export default function Hello({ username, onNext }: { username?: string; onNext: () => void }) {
  return (
    <>
      <Rise i={0}>
        <h1 className={titleClass}>
          {tx("onboarding.welcomeTitle", { name: <span className="ob-name text-(--ob-sun)">{username}</span> })}
        </h1>
      </Rise>
      <Rise i={1}>
        <p className={`${ledeClass} mx-auto`}>{t("onboarding.welcomeBody")}</p>
      </Rise>
      <Rise i={2} className={`${actionsClass} justify-center`}>
        <Button kind={primaryButtonKind} type="button" onClick={onNext}>
          {t("onboarding.getStarted")} <Arrow />
        </Button>
      </Rise>
    </>
  );
}
