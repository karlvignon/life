CREATE TABLE "created_cards" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"draft" jsonb NOT NULL,
	"rank" serial NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "decks" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"card_ids" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "created_cards" ADD CONSTRAINT "created_cards_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decks" ADD CONSTRAINT "decks_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "created_cards_account_idx" ON "created_cards" USING btree ("account_id");