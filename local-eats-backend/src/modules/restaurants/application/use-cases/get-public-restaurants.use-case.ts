import { Inject, Injectable } from "@nestjs/common";
import {
  PUBLIC_RESTAURANT_QUERY,
  type PublicRestaurantQuery,
  type PublicRestaurantView,
} from "../ports/public-restaurant-query.port";
@Injectable()
export class GetPublicRestaurantsUseCase {
  constructor(
    @Inject(PUBLIC_RESTAURANT_QUERY)
    private readonly query: PublicRestaurantQuery,
  ) {}
  execute(): Promise<PublicRestaurantView[]> {
    return this.query.list();
  }
}
