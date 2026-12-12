import { Module } from "@nestjs/common";
import { IamModule } from "../iam/iam.module";
import { RestaurantsModule } from "../restaurants/restaurants.module";
import { CommunicationModule } from "../communication/communication.module";
import { COMPLAINT_REPOSITORY } from "./application/complaint.repository.port";
import { PrismaComplaintRepository } from "./infrastructure/prisma-complaint.repository";
import { ComplaintService } from "./application/complaint.service";
import { ComplaintsController } from "./presentation/complaints.controller";
@Module({
  imports: [IamModule, RestaurantsModule, CommunicationModule],
  providers: [
    { provide: COMPLAINT_REPOSITORY, useClass: PrismaComplaintRepository },
    ComplaintService,
  ],
  controllers: [ComplaintsController],
})
export class ComplaintsModule {}
