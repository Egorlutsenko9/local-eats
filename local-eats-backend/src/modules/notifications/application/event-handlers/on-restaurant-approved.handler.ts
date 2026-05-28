import { Injectable, Logger } from '@nestjs/common';
import { RestaurantApprovedEvent } from '../../../restaurants/domain/events/restaurant-approved.event';

@Injectable()
export class OnRestaurantApprovedHandler {
    private readonly logger = new Logger(OnRestaurantApprovedHandler.name);

    async handle(event: RestaurantApprovedEvent): Promise<void> {
        this.logger.debug(`RestaurantApprovedEvent received for restaurantId=${event.restaurantId}`);
    }
}

