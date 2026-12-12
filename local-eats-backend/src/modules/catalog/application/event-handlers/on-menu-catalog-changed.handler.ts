import { Inject, Injectable } from "@nestjs/common";
import { CACHE_SERVICE } from "../../../../shared/infrastructure/redis/redis.tokens";
import type { CachePort } from "../../../../shared/infrastructure/redis/cache.port";
@Injectable()
export class OnMenuCatalogChangedHandler {
  constructor(@Inject(CACHE_SERVICE) private readonly cache: CachePort) {}
  async handle(event: { restaurantId: string }): Promise<void> {
    // Outbox calls this only after the menu transaction commits. Rejection leaves
    // the durable consumer unacknowledged, so a later worker/restart retries it.
    await this.cache.delete(`catalog:public:${event.restaurantId}`);
  }
}
