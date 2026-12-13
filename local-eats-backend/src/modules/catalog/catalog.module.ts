import { OnMenuCatalogChangedHandler } from "./application/event-handlers/on-menu-catalog-changed.handler";
import { CATALOG_REVISION } from "./application/ports/catalog-revision.port";
import { PrismaCatalogRevision } from "./infrastructure/persistence/prisma-catalog-revision";
import { MenuCategoryCreatedEvent } from "./domain/events/menu-category-created.event";
import { MenuCategoryUpdatedEvent } from "./domain/events/menu-category-updated.event";
import { MenuCategoryDeletedEvent } from "./domain/events/menu-category-deleted.event";
import { MenuItemCreatedEvent } from "./domain/events/menu-item-created.event";
import { MenuItemUpdatedEvent } from "./domain/events/menu-item-updated.event";
import { MenuItemStatusChangedEvent } from "./domain/events/menu-item-status-changed.event";
import { MenuItemDeletedEvent } from "./domain/events/menu-item-deleted.event";
import { Inject, Module, OnModuleInit } from "@nestjs/common";
import { IamModule } from "../iam/iam.module";
import { RestaurantsModule } from "../restaurants/restaurants.module";
import { MENU_CATEGORY_REPOSITORY } from "./application/ports/menu-category.repository.port";
import { MENU_ITEM_REPOSITORY } from "./application/ports/menu-item.repository.port";
import { CATALOG_READER } from "./application/ports/catalog-reader.port";
import { PrismaMenuCategoryRepository } from "./infrastructure/persistence/prisma-menu-category.repository";
import { PrismaMenuItemRepository } from "./infrastructure/persistence/prisma-menu-item.repository";
import { PrismaCatalogReader } from "./infrastructure/readers/prisma-catalog-reader";
import { InProcessDomainEventPublisher } from "../../shared/infrastructure/events/in-process-domain-event-publisher";
import { OnRestaurantStatusChangedHandler } from "./application/event-handlers/on-restaurant-status-changed.handler";
import { CreateMenuCategoryUseCase } from "./application/use-cases/create-menu-category/create-menu-category.use-case";
import { UpdateMenuCategoryUseCase } from "./application/use-cases/update-menu-category/update-menu-category.use-case";
import { DeleteMenuCategoryUseCase } from "./application/use-cases/delete-menu-category/delete-menu-category.use-case";
import { CreateMenuItemUseCase } from "./application/use-cases/create-menu-item/create-menu-item.use-case";
import { UpdateMenuItemUseCase } from "./application/use-cases/update-menu-item/update-menu-item.use-case";
import { ChangeMenuItemStatusUseCase } from "./application/use-cases/change-menu-item-status/change-menu-item-status.use-case";
import { DeleteMenuItemUseCase } from "./application/use-cases/delete-menu-item/delete-menu-item.use-case";
import { GetRestaurantCatalogUseCase } from "./application/use-cases/get-restaurant-catalog/get-restaurant-catalog.use-case";
import { GetPublicRestaurantCatalogUseCase } from "./application/use-cases/get-public-restaurant-catalog/get-public-restaurant-catalog.use-case";
import { MenuCategoriesController } from "./presentation/http/menu-categories.controller";
import { MenuItemsController } from "./presentation/http/menu-items.controller";
import { ManagerCatalogController } from "./presentation/http/manager-catalog.controller";
import { PublicCatalogController } from "./presentation/http/public-catalog.controller";
import { RestaurantApprovedEvent } from "../restaurants/domain/events/restaurant-approved.event";
import { RestaurantRejectedEvent } from "../restaurants/domain/events/restaurant-rejected.event";
import { RestaurantPausedEvent } from "../restaurants/domain/events/restaurant-paused.event";
import { RestaurantActivatedEvent } from "../restaurants/domain/events/restaurant-activated.event";
import { RestaurantBlockedEvent } from "../restaurants/domain/events/restaurant-blocked.event";

@Module({
  imports: [IamModule, RestaurantsModule],
  exports: [CATALOG_REVISION],
  controllers: [
    MenuCategoriesController,
    MenuItemsController,
    ManagerCatalogController,
    PublicCatalogController,
  ],
  providers: [
    { provide: CATALOG_REVISION, useClass: PrismaCatalogRevision },
    {
      provide: MENU_CATEGORY_REPOSITORY,
      useClass: PrismaMenuCategoryRepository,
    },
    {
      provide: MENU_ITEM_REPOSITORY,
      useClass: PrismaMenuItemRepository,
    },
    {
      provide: CATALOG_READER,
      useClass: PrismaCatalogReader,
    },
    OnRestaurantStatusChangedHandler,
    OnMenuCatalogChangedHandler,
    CreateMenuCategoryUseCase,
    UpdateMenuCategoryUseCase,
    DeleteMenuCategoryUseCase,
    CreateMenuItemUseCase,
    UpdateMenuItemUseCase,
    ChangeMenuItemStatusUseCase,
    DeleteMenuItemUseCase,
    GetRestaurantCatalogUseCase,
    GetPublicRestaurantCatalogUseCase,
  ],
})
export class CatalogModule implements OnModuleInit {
  constructor(
    @Inject(InProcessDomainEventPublisher)
    private readonly publisher: InProcessDomainEventPublisher,
    private readonly onRestaurantStatusChanged: OnRestaurantStatusChangedHandler,
    private readonly onMenuChanged: OnMenuCatalogChangedHandler,
  ) {}

  onModuleInit(): void {
    this.publisher.subscribe(
      MenuCategoryCreatedEvent,
      (event) => this.onMenuChanged.handle(event),
      "catalog.invalidatePublicCatalog",
    );
    this.publisher.subscribe(
      MenuCategoryUpdatedEvent,
      (event) => this.onMenuChanged.handle(event),
      "catalog.invalidatePublicCatalog",
    );
    this.publisher.subscribe(
      MenuCategoryDeletedEvent,
      (event) => this.onMenuChanged.handle(event),
      "catalog.invalidatePublicCatalog",
    );
    this.publisher.subscribe(
      MenuItemCreatedEvent,
      (event) => this.onMenuChanged.handle(event),
      "catalog.invalidatePublicCatalog",
    );
    this.publisher.subscribe(
      MenuItemUpdatedEvent,
      (event) => this.onMenuChanged.handle(event),
      "catalog.invalidatePublicCatalog",
    );
    this.publisher.subscribe(
      MenuItemStatusChangedEvent,
      (event) => this.onMenuChanged.handle(event),
      "catalog.invalidatePublicCatalog",
    );
    this.publisher.subscribe(
      MenuItemDeletedEvent,
      (event) => this.onMenuChanged.handle(event),
      "catalog.invalidatePublicCatalog",
    );
    this.publisher.subscribe(
      RestaurantApprovedEvent,
      (e) => this.onRestaurantStatusChanged.handle(e),
      "catalog.onRestaurantStatusChanged",
    );
    this.publisher.subscribe(
      RestaurantRejectedEvent,
      (e) => this.onRestaurantStatusChanged.handle(e),
      "catalog.onRestaurantStatusChanged",
    );
    this.publisher.subscribe(
      RestaurantPausedEvent,
      (e) => this.onRestaurantStatusChanged.handle(e),
      "catalog.onRestaurantStatusChanged",
    );
    this.publisher.subscribe(
      RestaurantActivatedEvent,
      (e) => this.onRestaurantStatusChanged.handle(e),
      "catalog.onRestaurantStatusChanged",
    );
    this.publisher.subscribe(
      RestaurantBlockedEvent,
      (e) => this.onRestaurantStatusChanged.handle(e),
      "catalog.onRestaurantStatusChanged",
    );
  }
}
