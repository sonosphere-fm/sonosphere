CREATE TABLE "album_releases" (
	"mbid" text PRIMARY KEY NOT NULL,
	"album_id" integer NOT NULL,
	"created_at" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "albums" ADD COLUMN "provenance" text;--> statement-breakpoint
ALTER TABLE "scrobbles" ADD COLUMN "sent_album_artist" text;--> statement-breakpoint
ALTER TABLE "scrobbles" ADD COLUMN "sent_release_mbid" text;--> statement-breakpoint
ALTER TABLE "scrobbles" ADD COLUMN "album_corrected" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "album_releases" ADD CONSTRAINT "album_releases_album_id_albums_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."albums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "album_releases_album" ON "album_releases" USING btree ("album_id");