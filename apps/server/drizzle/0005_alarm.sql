ALTER TABLE "bots" ADD COLUMN "alarm" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "alarm_next_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "alarm_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "messages_alarm_idx" ON "messages" USING btree ("alarm_next_at");