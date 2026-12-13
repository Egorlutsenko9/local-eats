import { ADMIN_DELIVERY_REASSIGNMENT } from "./application/ports/admin-delivery-reassignment.port";
import { PrismaAdminDeliveryReassignment } from "./infrastructure/writers/prisma-admin-delivery-reassignment";
import { RestaurantDeadlineWorker } from "./application/services/restaurant-deadline.worker";
import { PaymentsModule } from "../payments/payments.module";
import { CatalogModule } from "../catalog/catalog.module";
import { Module } from "@nestjs/common";
import { IamModule } from "../iam/iam.module";
import { RestaurantsModule } from "../restaurants/restaurants.module";
import { ORDER_REPOSITORY } from "./application/ports/order.repository.port";
import { ORDER_STATUS_HISTORY_REPOSITORY } from "./application/ports/order-status-history.repository.port";
import { ORDER_PUBLIC_CODE_GENERATOR } from "./application/ports/order-public-code-generator.port";
import { CUSTOMER_ORDER_READER } from "./application/ports/customer-order-reader.port";
import { CATALOG_ORDER_READER } from "./application/ports/catalog-order-reader.port";
import { RESTAURANT_ORDER_READER } from "./application/ports/restaurant-order-reader.port";
import { ORDER_DELIVERY_READER } from "./application/ports/order-delivery-reader.port";
import { ORDER_DELIVERY_WRITER } from "./application/ports/order-delivery-writer.port";
import { PrismaOrderRepository } from "./infrastructure/persistence/prisma-order.repository";
import { PrismaOrderStatusHistoryRepository } from "./infrastructure/persistence/prisma-order-status-history.repository";
import { PrismaCustomerOrderReader } from "./infrastructure/readers/prisma-customer-order-reader";
import { PrismaCatalogOrderReader } from "./infrastructure/readers/prisma-catalog-order-reader";
import { PrismaRestaurantOrderReader } from "./infrastructure/readers/prisma-restaurant-order-reader";
import { PrismaOrderDeliveryReader } from "./infrastructure/readers/prisma-order-delivery-reader";
import { PrismaOrderDeliveryWriter } from "./infrastructure/writers/prisma-order-delivery-writer";
import { DefaultOrderPublicCodeGenerator } from "./infrastructure/services/default-order-public-code-generator";
import { CreateOrderUseCase } from "./application/use-cases/create-order/create-order.use-case";
import { GetOrderDetailsUseCase } from "./application/use-cases/get-order-details/get-order-details.use-case";
import { GetMyOrdersUseCase } from "./application/use-cases/get-my-orders/get-my-orders.use-case";
import { GetRestaurantOrdersUseCase } from "./application/use-cases/get-restaurant-orders/get-restaurant-orders.use-case";
import { AcceptOrderByRestaurantUseCase } from "./application/use-cases/accept-order-by-restaurant/accept-order-by-restaurant.use-case";
import { RejectOrderByRestaurantUseCase } from "./application/use-cases/reject-order-by-restaurant/reject-order-by-restaurant.use-case";
import { StartOrderPreparationUseCase } from "./application/use-cases/start-order-preparation/start-order-preparation.use-case";
import { MarkOrderReadyForPickupUseCase } from "./application/use-cases/mark-order-ready-for-pickup/mark-order-ready-for-pickup.use-case";
import { CancelOrderUseCase } from "./application/use-cases/cancel-order/cancel-order.use-case";
import { CustomerOrdersController } from "./presentation/http/customer-orders.controller";
import { RestaurantOrdersController } from "./presentation/http/restaurant-orders.controller";

@Module({
  imports: [IamModule, RestaurantsModule, PaymentsModule, CatalogModule],
  controllers: [CustomerOrdersController, RestaurantOrdersController],
  providers: [
    RestaurantDeadlineWorker,
    {
      provide: ADMIN_DELIVERY_REASSIGNMENT,
      useClass: PrismaAdminDeliveryReassignment,
    },
    { provide: ORDER_REPOSITORY, useClass: PrismaOrderRepository },
    {
      provide: ORDER_STATUS_HISTORY_REPOSITORY,
      useClass: PrismaOrderStatusHistoryRepository,
    },
    { provide: CUSTOMER_ORDER_READER, useClass: PrismaCustomerOrderReader },
    { provide: CATALOG_ORDER_READER, useClass: PrismaCatalogOrderReader },
    { provide: RESTAURANT_ORDER_READER, useClass: PrismaRestaurantOrderReader },
    { provide: ORDER_DELIVERY_READER, useClass: PrismaOrderDeliveryReader },
    { provide: ORDER_DELIVERY_WRITER, useClass: PrismaOrderDeliveryWriter },
    {
      provide: ORDER_PUBLIC_CODE_GENERATOR,
      useClass: DefaultOrderPublicCodeGenerator,
    },
    CreateOrderUseCase,
    GetOrderDetailsUseCase,
    GetMyOrdersUseCase,
    GetRestaurantOrdersUseCase,
    AcceptOrderByRestaurantUseCase,
    RejectOrderByRestaurantUseCase,
    StartOrderPreparationUseCase,
    MarkOrderReadyForPickupUseCase,
    CancelOrderUseCase,
  ],
  exports: [
    ORDER_DELIVERY_READER,
    ORDER_DELIVERY_WRITER,
    ADMIN_DELIVERY_REASSIGNMENT,
  ],
})
export class OrdersModule {}
