-- Avisos del sistema al grupo de WhatsApp (diseño avisos-del-sistema §4.3).
CREATE TABLE "system_notifications" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "event_id" TEXT,
  "payload" JSONB NOT NULL,
  "dedupe_key" TEXT NOT NULL,
  "status" "MessageStatus" NOT NULL DEFAULT 'PENDING',
  "provider_idempotency_key" TEXT NOT NULL,
  "provider_message_id" TEXT,
  "rendered_body" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "first_attempt_at" TIMESTAMP(3),
  "last_error_kind" TEXT,
  "last_error_detail" TEXT,
  "claimed_at" TIMESTAMP(3),
  "accepted_at" TIMESTAMP(3),
  "sent_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "system_notifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "system_notifications_attempts_nonneg" CHECK ("attempts" >= 0),
  CONSTRAINT "system_notifications_kind_known" CHECK (
    "kind" IN ('event.created', 'payment.registered', 'expense.registered', 'event.changed')
  )
);
CREATE UNIQUE INDEX "system_notifications_dedupe_key_key" ON "system_notifications"("dedupe_key");
CREATE INDEX "system_notifications_status_created_at_idx" ON "system_notifications"("status", "created_at");
CREATE INDEX "system_notifications_event_id_idx" ON "system_notifications"("event_id");

-- §5.2: los avisos son históricos; nunca se borran (la función ya existe desde V5).
CREATE TRIGGER system_notifications_no_delete BEFORE DELETE ON "system_notifications"
  FOR EACH ROW EXECUTE FUNCTION forbid_history_delete();
