CREATE TABLE "catalogue_image_favorites" (
	"user_id" integer NOT NULL,
	"item_type" text NOT NULL,
	"item_id" integer NOT NULL,
	"entry_id" integer NOT NULL,
	CONSTRAINT "catalogue_image_favorites_user_id_item_type_item_id_pk" PRIMARY KEY("user_id","item_type","item_id")
);
--> statement-breakpoint
ALTER TABLE "catalogue_image_favorites" ADD CONSTRAINT "catalogue_image_favorites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue_image_favorites" ADD CONSTRAINT "catalogue_image_favorites_entry_id_catalogue_images_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."catalogue_images"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalogue_image_favorites_entry" ON "catalogue_image_favorites" USING btree ("entry_id");