import type { PaymentMethod } from "../../../domain/enums/payment-method.enum";

export type CreateOrderItemInput = {
  menuItemId: string;
  quantity: number;
  comment?: string | null;
};

export type CreateOrderCommandProps = {
  catalogVersion: number;
  currentUserId: string;
  restaurantId: string;
  customerAddressId: string;
  paymentMethod: PaymentMethod;
  expectedTotal?: number;
  checkoutKey?: string;
  recipientName?: string;
  recipientPhone?: string;
  customerComment?: string | null;
  items: CreateOrderItemInput[];
};

export class CreateOrderCommand {
  readonly catalogVersion: number;
  readonly expectedTotal?: number;
  readonly checkoutKey?: string;
  readonly recipientName?: string;
  readonly recipientPhone?: string;
  readonly currentUserId: string;
  readonly restaurantId: string;
  readonly customerAddressId: string;
  readonly paymentMethod: PaymentMethod;
  readonly customerComment: string | null;
  readonly items: Array<{
    menuItemId: string;
    quantity: number;
    comment: string | null;
  }>;

  private constructor(props: CreateOrderCommand) {
    Object.assign(this, props);
  }

  static create(props: CreateOrderCommandProps): CreateOrderCommand {
    return new CreateOrderCommand({
      catalogVersion: props.catalogVersion,
      expectedTotal: props.expectedTotal,
      checkoutKey: props.checkoutKey,
      recipientName: props.recipientName?.trim(),
      recipientPhone: props.recipientPhone?.trim(),
      currentUserId: props.currentUserId,
      restaurantId: props.restaurantId,
      customerAddressId: props.customerAddressId,
      paymentMethod: props.paymentMethod,
      customerComment: props.customerComment ?? null,
      items: props.items.map((i) => ({
        menuItemId: i.menuItemId,
        quantity: i.quantity,
        comment: i.comment ?? null,
      })),
    });
  }
}
