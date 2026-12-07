CREATE TABLE "import_recordings" (
	"job_id" integer NOT NULL,
	"mbid" text NOT NULL,
	"track_id" integer NOT NULL,
	CONSTRAINT "import_recordings_job_id_mbid_pk" PRIMARY KEY("job_id","mbid")
);
--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "upload_bytes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "recording_mbids" ADD COLUMN "verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "import_recordings" ADD CONSTRAINT "import_recordings_job_id_import_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."import_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_recordings" ADD CONSTRAINT "import_recordings_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "import_recordings_track" ON "import_recordings" USING btree ("track_id");