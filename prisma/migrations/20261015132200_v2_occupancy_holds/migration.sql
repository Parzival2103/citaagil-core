-- AlterTable
ALTER TABLE "events" ADD COLUMN     "cancellation_charge_amount" BIGINT,
ADD COLUMN     "completed_at" TIMESTAMP(3),
ADD COLUMN     "expired_at" TIMESTAMP(3),
ADD COLUMN     "hold_expires_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "events_status_hold_expires_at_idx" ON "events"("status", "hold_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "events_id_venue_id_key" ON "events"("id", "venue_id");

-- AddForeignKey
-- I-02b. Diferida: rescheduleEvent actualiza events.venue_id y después occupancies(venue_id, period)
-- en una sola sentencia; la FK se comprueba al COMMIT, con ambas tablas ya consistentes.
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_event_id_venue_id_fkey" FOREIGN KEY ("event_id", "venue_id") REFERENCES "events"("id", "venue_id") ON DELETE RESTRICT ON UPDATE NO ACTION DEFERRABLE INITIALLY DEFERRED;
