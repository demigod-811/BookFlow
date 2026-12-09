CREATE TABLE "blocked_times" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" integer,
	"date" date NOT NULL,
	"start_hour" smallint NOT NULL,
	"end_hour" smallint NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "blocked_hours_valid" CHECK ("blocked_times"."start_hour" >= 0 and "blocked_times"."end_hour" <= 24 and "blocked_times"."end_hour" > "blocked_times"."start_hour")
);
--> statement-breakpoint
CREATE TABLE "assistant_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" text NOT NULL,
	"collected" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"unresolved" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"turns" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" text NOT NULL,
	"room_id" integer NOT NULL,
	"date" date NOT NULL,
	"start_hour" smallint NOT NULL,
	"criteria" jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" integer NOT NULL,
	"date" date NOT NULL,
	"start_hour" smallint NOT NULL,
	"session_id" text NOT NULL,
	"booker_name" text NOT NULL,
	"status" text DEFAULT 'confirmed' NOT NULL,
	"draft_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reservations_hour_range" CHECK ("reservations"."start_hour" between 0 and 23),
	CONSTRAINT "reservations_status_values" CHECK ("reservations"."status" in ('confirmed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"location" text NOT NULL,
	"capacity" integer NOT NULL,
	"layout" text NOT NULL,
	"equipment" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "rooms_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "blocked_times" ADD CONSTRAINT "blocked_times_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "blocked_times_date_idx" ON "blocked_times" USING btree ("date");--> statement-breakpoint
CREATE INDEX "conversations_session_idx" ON "assistant_conversations" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "drafts_session_idx" ON "drafts" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reservations_one_confirmed_per_slot" ON "reservations" USING btree ("room_id","date","start_hour") WHERE "reservations"."status" = 'confirmed';--> statement-breakpoint
CREATE INDEX "reservations_session_idx" ON "reservations" USING btree ("session_id");