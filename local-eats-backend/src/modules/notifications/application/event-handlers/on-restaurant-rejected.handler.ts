import { Injectable, Logger } from '@nestjs/common';
import { RestaurantRejectedEvent } from '../../../restaurants/domain/events/restaurant-rejected.event';

@Injectable()
export class OnRestaurantRejectedHandler {
    private readonly logger = new Logger(OnRestaurantRejectedHandler.name);

    async handle(event: RestaurantRejectedEvent): Promise<void> {
        this.logger.debug(
            `RestaurantRejectedEvent received for restaurantId=${event.restaurantId}, reason=${event.reason}`,
        );
    }
}

