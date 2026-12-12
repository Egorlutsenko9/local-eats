import { redactDeliveryContacts } from "./delivery-contact-projection";
import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import {
  COURIER_ACCESS_READER,
  type CourierAccessReader,
} from "../../../couriers/application/ports/courier-access-reader.port";
import {
  ORDER_DELIVERY_READER,
  type OrderDeliveryReader,
  type OrderDeliveryView,
} from "../../../orders/application/ports/order-delivery-reader.port";
import { AssignCourierToOrderUseCase } from "../use-cases/assign-courier-to-order/assign-courier-to-order.use-case";
import { UserRole } from "../../../iam/domain/enums/user-role.enum";
@Injectable()
export class CourierQueueService {
  constructor(
    @Inject(COURIER_ACCESS_READER)
    private readonly couriers: CourierAccessReader,
    @Inject(ORDER_DELIVERY_READER) private readonly orders: OrderDeliveryReader,
    private readonly assign: AssignCourierToOrderUseCase,
  ) {}
  async available(userId: string): Promise<OrderDeliveryView[]> {
    const courier = await this.couriers.findByUserId(userId);
    if (
      !courier ||
      !(await this.couriers.isCourierReadyForDelivery(courier.courierProfileId))
    )
      return [];
    return (await this.orders.findAvailable()).map(redactDeliveryContacts);
  }
  async history(userId: string): Promise<OrderDeliveryView[]> {
    const courier = await this.couriers.findByUserId(userId);
    if (!courier) throw new ForbiddenException();
    return (await this.orders.findHistory(courier.courierProfileId)).map(
      redactDeliveryContacts,
    );
  }
  async claim(userId: string, orderId: string): Promise<OrderDeliveryView> {
    const courier = await this.couriers.findByUserId(userId);
    if (!courier) throw new ForbiddenException();
    return this.assign.execute({
      actorUserId: userId,
      actorRole: UserRole.COURIER,
      orderId,
      courierProfileId: courier.courierProfileId,
    });
  }
}
