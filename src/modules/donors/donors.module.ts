import { Module } from '@nestjs/common';
import { LocationsModule } from '../locations/locations.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DonorPortalController } from './donor-portal.controller';
import { DonorsController } from './donors.controller';
import { DonorsService } from './donors.service';

@Module({
  imports: [LocationsModule, NotificationsModule],
  controllers: [DonorsController, DonorPortalController],
  providers: [DonorsService],
  exports: [DonorsService],
})
export class DonorsModule {}
