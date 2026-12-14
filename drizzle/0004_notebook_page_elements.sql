CREATE TABLE "notebook_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"notebook_id" uuid NOT NULL,
	"object_key" text NOT NULL,
	"name" text NOT NULL,
	"content_type" text NOT NULL,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notebook_page_elements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"page_id" uuid NOT NULL,
	"client_id" text NOT NULL,
	"type" text NOT NULL,
	"x" double precision DEFAULT 0 NOT NULL,
	"y" double precision DEFAULT 0 NOT NULL,
	"width" double precision DEFAULT 120 NOT NULL,
	"height" double precision DEFAULT 80 NOT NULL,
	"z_index" integer DEFAULT 1 NOT NULL,
	"rotation" double precision DEFAULT 0 NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notebook_assets" ADD CONSTRAINT "notebook_assets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notebook_assets" ADD CONSTRAINT "notebook_assets_notebook_id_notebooks_id_fk" FOREIGN KEY ("notebook_id") REFERENCES "public"."notebooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notebook_page_elements" ADD CONSTRAINT "notebook_page_elements_page_id_notebook_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."notebook_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notebook_assets_notebook_id_idx" ON "notebook_assets" USING btree ("notebook_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notebook_page_elements_page_client_idx" ON "notebook_page_elements" USING btree ("page_id","client_id");--> statement-breakpoint
CREATE INDEX "notebook_page_elements_page_id_idx" ON "notebook_page_elements" USING btree ("page_id");