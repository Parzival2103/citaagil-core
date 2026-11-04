-- V9 §4: `post-restore` cancela con `cancelReason=RESTORED` los avisos que debieron salir
-- durante el intervalo perdido entre el respaldo y la restauración. El resto no cambia.
ALTER TABLE "outbound_messages" DROP CONSTRAINT "outbound_messages_cancel_reason_known";
ALTER TABLE "outbound_messages" ADD CONSTRAINT "outbound_messages_cancel_reason_known"
  CHECK (cancel_reason IS NULL OR cancel_reason IN ('TOO_LATE', 'LATE', 'RESCHEDULED',
    'APPOINTMENT_CANCELLED', 'APPOINTMENT_CLOSED', 'TEMPLATE_DISABLED', 'MODULE_DISABLED',
    'DUPLICATE_PHONE', 'PLAN', 'RESTORED'));
