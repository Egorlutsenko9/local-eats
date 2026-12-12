export const PUBLIC_RESTAURANT_QUERY = Symbol("PUBLIC_RESTAURANT_QUERY");
export type PublicRestaurantView = {
  id: string;
  name: string;
  cuisine: string;
  ratingAvg: number;
  minOrderAmount: number;
  priceTier: "$" | "$$" | "$$$";
  deliveryTime: string;
  coverUrl: string | null;
  tags: string[];
  deliveryFee: number;
  serviceFee: number;
  workingHours: string;
};
export interface PublicRestaurantQuery {
  list(): Promise<PublicRestaurantView[]>;
}
