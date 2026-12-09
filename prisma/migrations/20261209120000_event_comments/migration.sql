-- D-37: comentarios posteriores de un evento realizado. Solo se agregan (I-10).
CREATE TABLE "event_comments" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_comments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "event_comments_event_id_created_at_idx" ON "event_comments"("event_id", "created_at");

ALTER TABLE "event_comments" ADD CONSTRAINT "event_comments_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "event_comments" ADD CONSTRAINT "event_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "event_comments" ADD CONSTRAINT "event_comments_body_length"
  CHECK (char_length("body") BETWEEN 1 AND 2000);

CREATE TRIGGER event_comments_frozen BEFORE UPDATE OR DELETE ON "event_comments"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();
