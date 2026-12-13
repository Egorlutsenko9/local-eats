CREATE INDEX "idx_outbox_audit_chronology" ON "outbox_events" ("created_at", "id");
CREATE INDEX "idx_outbox_audit_type_chronology" ON "outbox_events" ("type", "created_at", "id");
