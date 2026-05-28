const SERVICE_FEE_VARIANTS = [15, 16, 18, 20] as const;
const WORKING_HOURS_VARIANTS = ['08:00-23:00', '08:30-23:00', '09:00-22:30', '10:00-23:30'] as const;

export const DEFAULT_DELIVERY_FEE = 49;

function hashString(value: string): number {
    let hash = 0;
    for (let i = 0; i < value.length; i += 1) {
        hash = (hash << 5) - hash + value.charCodeAt(i);
        hash |= 0;
    }
    return Math.abs(hash);
}

export function getRestaurantServiceFee(restaurantId: string): number {
    return SERVICE_FEE_VARIANTS[hashString(restaurantId) % SERVICE_FEE_VARIANTS.length];
}

export function getRestaurantWorkingHoursFallback(restaurantId: string): string {
    return WORKING_HOURS_VARIANTS[hashString(restaurantId) % WORKING_HOURS_VARIANTS.length];
}
