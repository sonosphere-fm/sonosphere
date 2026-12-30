CREATE TABLE "artist_folds" (
	"name_norm" text PRIMARY KEY NOT NULL,
	"artist_id" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "artist_folds" ADD CONSTRAINT "artist_folds_artist_id_artists_id_fk" FOREIGN KEY ("artist_id") REFERENCES "public"."artists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "artist_folds_artist" ON "artist_folds" USING btree ("artist_id");--> statement-breakpoint
WITH plain AS (
	SELECT DISTINCT ON (key) id, key
	FROM (
		SELECT id, mbid, regexp_replace(name_norm, '[‐‑]|(?<=[A-Za-zÀ-ɏ])–(?=[A-Za-zÀ-ɏ])', '-', 'g') AS key, name_norm
		FROM artists WHERE name_norm ~ '[‐‑–]'
	) a
	WHERE key <> name_norm AND NOT EXISTS (SELECT 1 FROM artists b WHERE b.name_norm = a.key)
	ORDER BY key, mbid IS NULL, id
)
UPDATE artists SET
	name = regexp_replace(name, '[‐‑]|(?<=[A-Za-zÀ-ɏ])–(?=[A-Za-zÀ-ɏ])', '-', 'g'),
	name_norm = plain.key
FROM plain WHERE artists.id = plain.id;
