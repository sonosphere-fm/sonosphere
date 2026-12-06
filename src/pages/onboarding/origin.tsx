import { t } from "../../i18n";
import { LibraryIcon, StarIcon } from "../../icons";
import { Card, cardIconClass, Rise, titleClass } from "./parts";

export default function Origin({ choose }: { choose: (route: "import" | "new") => void }) {
  const iconClass = `${cardIconClass} bg-(--ob-blue) text-white`;
  return (
    <>
      <Rise i={0}>
        <h2 className={titleClass}>{t("onboarding.playedBefore")}</h2>
      </Rise>
      <div className="mt-6 grid gap-2.5">
        <Rise i={1}>
          <Card
            icon={
              <span className={iconClass}>
                <LibraryIcon />
              </span>
            }
            title={t("onboarding.historyTitle")}
            sub={t("onboarding.historyBody")}
            onClick={() => choose("import")}
          />
        </Rise>
        <Rise i={2}>
          <Card
            icon={
              <span className={iconClass}>
                <StarIcon />
              </span>
            }
            title={t("onboarding.newTitle")}
            sub={t("onboarding.newBody")}
            onClick={() => choose("new")}
          />
        </Rise>
      </div>
    </>
  );
}
