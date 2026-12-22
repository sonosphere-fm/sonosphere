import { memo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { TITLES, useTitle } from "../lib";
import { useSearchAhead } from "../search-ahead";
import { Button, SearchField } from "../kit";
import { t } from "../i18n";
import { Mascot } from "../ui/sonia";
import { NotFoundLayout } from "../../shared/not-found";

export const NotFound = memo(function NotFound() {
  useTitle(TITLES.notFound);
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  useSearchAhead(q);
  const search = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    if (term) navigate(`/search?q=${encodeURIComponent(term)}`);
  };
  return (
    <NotFoundLayout
      mascot={<Mascot />}
      title={t("common.pageNotFound")}
      description={t("common.notFoundBody")}
      search={
        <form className="mt-[10px] w-full" onSubmit={search} role="search">
          <SearchField
            value={q}
            onChange={setQ}
            placeholder={t("common.searchMusicPlaceholder")}
            label={t("common.searchMusic")}
          />
        </form>
      }
      links={
        <>
          <Button kind="btn" href="/">
            {t("common.navHome")}
          </Button>
          <Button kind="btn ghost" href="/charts">
            {t("common.navCharts")}
          </Button>
        </>
      }
    />
  );
});
