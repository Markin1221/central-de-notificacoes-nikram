CREATE TABLE "user_layouts" (
	"user_id" integer NOT NULL,
	"scope" text NOT NULL,
	"device_id" text DEFAULT '' NOT NULL,
	"config" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_layouts_user_id_scope_device_id_pk" PRIMARY KEY("user_id","scope","device_id")
);
--> statement-breakpoint
ALTER TABLE "user_layouts" ADD CONSTRAINT "user_layouts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;