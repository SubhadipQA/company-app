CREATE TYPE "public"."outcome_reason_type" AS ENUM('won', 'lost');--> statement-breakpoint
CREATE TYPE "public"."quotation_status" AS ENUM('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT', 'WON', 'LOST', 'EXPIRED', 'SUPERSEDED');--> statement-breakpoint
CREATE TYPE "public"."email_status" AS ENUM('SENT', 'FAILED');--> statement-breakpoint
CREATE TABLE "outcome_reasons" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "outcome_reasons_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"type" "outcome_reason_type" NOT NULL,
	"label" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quotation_lines" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "quotation_lines_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"quotation_id" integer NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"product_id" integer,
	"description" text NOT NULL,
	"hsn_sac" text DEFAULT '' NOT NULL,
	"quantity" numeric(12, 3) NOT NULL,
	"unit" "product_unit" NOT NULL,
	"unit_price" numeric(14, 2) NOT NULL,
	"gst_rate" numeric(5, 2) NOT NULL,
	"taxable_amount" numeric(14, 2) NOT NULL,
	"cgst" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"sgst" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"igst" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"line_total" numeric(14, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quotations" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "quotations_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"quotation_number" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"root_quotation_id" integer,
	"customer_id" integer NOT NULL,
	"owner_id" integer NOT NULL,
	"status" "quotation_status" DEFAULT 'DRAFT' NOT NULL,
	"issue_date" date NOT NULL,
	"valid_until" date NOT NULL,
	"place_of_supply_state_code" text,
	"subtotal" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"cgst_total" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"sgst_total" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"igst_total" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"round_off" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"grand_total" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"terms" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"submitted_at" timestamp with time zone,
	"approved_by_id" integer,
	"approved_at" timestamp with time zone,
	"rejection_comment" text,
	"sent_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"closed_by_id" integer,
	"outcome_reason_id" integer,
	"outcome_note" text DEFAULT '' NOT NULL,
	"competitor_name" text,
	"outcome_value" numeric(14, 2),
	"deleted_at" timestamp with time zone,
	"created_by_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_logs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "email_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"entity_type" text NOT NULL,
	"entity_id" integer NOT NULL,
	"to_emails" text[] NOT NULL,
	"cc_emails" text[] DEFAULT '{}' NOT NULL,
	"subject" text NOT NULL,
	"status" "email_status" NOT NULL,
	"error" text,
	"sent_by_id" integer NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "number_sequences" (
	"key" text NOT NULL,
	"financial_year" text NOT NULL,
	"last_value" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "number_sequences_key_financial_year_pk" PRIMARY KEY("key","financial_year")
);
--> statement-breakpoint
ALTER TABLE "quotation_lines" ADD CONSTRAINT "quotation_lines_quotation_id_quotations_id_fk" FOREIGN KEY ("quotation_id") REFERENCES "public"."quotations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotation_lines" ADD CONSTRAINT "quotation_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_root_quotation_id_quotations_id_fk" FOREIGN KEY ("root_quotation_id") REFERENCES "public"."quotations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_place_of_supply_state_code_states_gst_state_code_fk" FOREIGN KEY ("place_of_supply_state_code") REFERENCES "public"."states"("gst_state_code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_approved_by_id_users_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_closed_by_id_users_id_fk" FOREIGN KEY ("closed_by_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_outcome_reason_id_outcome_reasons_id_fk" FOREIGN KEY ("outcome_reason_id") REFERENCES "public"."outcome_reasons"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_sent_by_id_users_id_fk" FOREIGN KEY ("sent_by_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "outcome_reasons_type_idx" ON "outcome_reasons" USING btree ("type");--> statement-breakpoint
CREATE INDEX "outcome_reasons_is_active_idx" ON "outcome_reasons" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "quotation_lines_quotation_id_idx" ON "quotation_lines" USING btree ("quotation_id");--> statement-breakpoint
CREATE INDEX "quotation_lines_product_id_idx" ON "quotation_lines" USING btree ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quotations_number_revision_unique_idx" ON "quotations" USING btree ("quotation_number","revision");--> statement-breakpoint
CREATE INDEX "quotations_number_idx" ON "quotations" USING btree ("quotation_number");--> statement-breakpoint
CREATE INDEX "quotations_customer_id_idx" ON "quotations" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "quotations_owner_id_idx" ON "quotations" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "quotations_status_idx" ON "quotations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "quotations_issue_date_idx" ON "quotations" USING btree ("issue_date");--> statement-breakpoint
CREATE INDEX "quotations_valid_until_idx" ON "quotations" USING btree ("valid_until");--> statement-breakpoint
CREATE INDEX "quotations_root_quotation_id_idx" ON "quotations" USING btree ("root_quotation_id");--> statement-breakpoint
CREATE INDEX "quotations_outcome_reason_id_idx" ON "quotations" USING btree ("outcome_reason_id");--> statement-breakpoint
CREATE INDEX "quotations_deleted_at_idx" ON "quotations" USING btree ("deleted_at");--> statement-breakpoint
CREATE INDEX "email_logs_entity_idx" ON "email_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "email_logs_sent_at_idx" ON "email_logs" USING btree ("sent_at");