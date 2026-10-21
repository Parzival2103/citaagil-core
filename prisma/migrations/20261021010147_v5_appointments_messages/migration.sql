-- CreateEnum
CREATE TYPE "AppointmentKind" AS ENUM ('VISIT', 'CALL');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('SCHEDULED', 'DONE', 'NO_SHOW', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MessageRecipients" AS ENUM ('STAFF', 'CUSTOMER', 'BOTH');

-- CreateEnum
CREATE TYPE "RecipientRole" AS ENUM ('STAFF', 'CUSTOMER');

-- CreateEnum
CREATE TYPE "MessageStatus" AS ENUM ('PENDING', 'SENDING', 'ACCEPTED', 'SENT', 'FAILED_PROVIDER', 'FAILED', 'CANCELLED', 'UNCERTAIN');

-- CreateTable
CREATE TABLE "appointments" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "venue_id" TEXT,
    "seller_id" TEXT NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "duration_min" INTEGER NOT NULL,
    "kind" "AppointmentKind" NOT NULL,
    "interest_date" TEXT,
    "notes" TEXT,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'SCHEDULED',
    "schedule_version" INTEGER NOT NULL DEFAULT 1,
    "overlap_override_reason" TEXT,
    "cancel_reason" TEXT,
    "closed_at" TIMESTAMP(3),
    "time_zone" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_templates" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "recipients" "MessageRecipients" NOT NULL DEFAULT 'STAFF',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "message_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbound_messages" (
    "id" TEXT NOT NULL,
    "appointment_id" TEXT NOT NULL,
    "template_key" TEXT NOT NULL,
    "recipient_role" "RecipientRole" NOT NULL,
    "schedule_version" INTEGER NOT NULL,
    "scheduled_for" TIMESTAMP(3) NOT NULL,
    "dedupe_key" TEXT NOT NULL,
    "status" "MessageStatus" NOT NULL DEFAULT 'PENDING',
    "provider_idempotency_key" TEXT NOT NULL,
    "provider_message_id" TEXT,
    "recipient_phone" TEXT,
    "rendered_body" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "first_attempt_at" TIMESTAMP(3),
    "last_error_kind" TEXT,
    "last_error_detail" TEXT,
    "cancel_reason" TEXT,
    "claimed_at" TIMESTAMP(3),
    "accepted_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "stale_at" TIMESTAMP(3),
    "stale_reason" TEXT,
    "reconcile_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outbound_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fake_whatsapp_messages" (
    "id" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "provider_message_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fake_whatsapp_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "appointments_seller_id_starts_at_idx" ON "appointments"("seller_id", "starts_at");

-- CreateIndex
CREATE INDEX "appointments_customer_id_starts_at_idx" ON "appointments"("customer_id", "starts_at");

-- CreateIndex
CREATE INDEX "appointments_venue_id_starts_at_idx" ON "appointments"("venue_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "message_templates_key_key" ON "message_templates"("key");

-- CreateIndex
CREATE UNIQUE INDEX "outbound_messages_dedupe_key_key" ON "outbound_messages"("dedupe_key");

-- CreateIndex
CREATE INDEX "outbound_messages_status_scheduled_for_idx" ON "outbound_messages"("status", "scheduled_for");

-- CreateIndex
CREATE INDEX "outbound_messages_appointment_id_idx" ON "outbound_messages"("appointment_id");

-- CreateIndex
CREATE UNIQUE INDEX "fake_whatsapp_messages_idempotency_key_key" ON "fake_whatsapp_messages"("idempotency_key");

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outbound_messages" ADD CONSTRAINT "outbound_messages_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- §8.1: claves cerradas de plantilla y motivos de cancelación (SQL manual; Prisma no modela CHECK).
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_key_known"
  CHECK (key IN ('appointment.created', 'appointment.h1', 'appointment.m30',
                 'appointment.start', 'appointment.rescheduled'));
ALTER TABLE "outbound_messages" ADD CONSTRAINT "outbound_messages_template_key_known"
  CHECK (template_key IN ('appointment.created', 'appointment.h1', 'appointment.m30',
                          'appointment.start', 'appointment.rescheduled'));
ALTER TABLE "outbound_messages" ADD CONSTRAINT "outbound_messages_cancel_reason_known"
  CHECK (cancel_reason IS NULL OR cancel_reason IN ('TOO_LATE', 'LATE', 'RESCHEDULED',
    'APPOINTMENT_CANCELLED', 'APPOINTMENT_CLOSED', 'TEMPLATE_DISABLED', 'MODULE_DISABLED',
    'DUPLICATE_PHONE'));
ALTER TABLE "outbound_messages" ADD CONSTRAINT "outbound_messages_attempts_nonneg"
  CHECK (attempts >= 0);
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_duration_range"
  CHECK (duration_min BETWEEN 15 AND 480);

-- §5.2: citas y mensajes son históricos; nunca se borran.
CREATE FUNCTION forbid_history_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Histórico: una cita o un mensaje no se borra' USING ERRCODE = 'P0001';
END $$;
CREATE TRIGGER appointments_no_delete BEFORE DELETE ON "appointments"
  FOR EACH ROW EXECUTE FUNCTION forbid_history_delete();
CREATE TRIGGER outbound_messages_no_delete BEFORE DELETE ON "outbound_messages"
  FOR EACH ROW EXECUTE FUNCTION forbid_history_delete();

-- Plantillas por defecto (D-06, D-21): las cinco habilitadas y dirigidas al personal.
INSERT INTO "message_templates" (id, key, body, recipients, enabled, updated_at) VALUES
(gen_random_uuid()::text, 'appointment.created',
 'Nueva cita: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}) el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}. Atiende {{vendedor.nombre}}.',
 'STAFF', true, now()),
(gen_random_uuid()::text, 'appointment.h1',
 'En 1 hora: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.',
 'STAFF', true, now()),
(gen_random_uuid()::text, 'appointment.m30',
 'En 30 minutos: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.',
 'STAFF', true, now()),
(gen_random_uuid()::text, 'appointment.start',
 'Es la hora: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}), {{salon.nombre}}.',
 'STAFF', true, now()),
(gen_random_uuid()::text, 'appointment.rescheduled',
 'Cita reprogramada: {{cita.tipo}} con {{cliente.nombre}}, ahora el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}.',
 'STAFF', true, now());
