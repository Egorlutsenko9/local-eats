import { randomUUID } from "node:crypto";
export abstract class DomainEvent {
  readonly eventId = randomUUID();
  readonly occurredAt: Date;

  protected constructor() {
    this.occurredAt = new Date();
  }
}
