-- Un aviso que despierta fuera de Max se cancela con PLAN.
-- MODULE_DISABLED se conserva para filas ya guardadas.
ALTER TABLE "outbound_messages" DROP CONSTRAINT "outbound_messages_cancel_reason_known";
ALTER TABLE "outbound_messages" ADD CONSTRAINT "outbound_messages_cancel_reason_known"
  CHECK (cancel_reason IS NULL OR cancel_reason IN ('TOO_LATE', 'LATE', 'RESCHEDULED',
    'APPOINTMENT_CANCELLED', 'APPOINTMENT_CLOSED', 'TEMPLATE_DISABLED', 'MODULE_DISABLED',
    'DUPLICATE_PHONE', 'PLAN'));
