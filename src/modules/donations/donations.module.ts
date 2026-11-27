import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { DonationsService } from './donations.service';

@Module({
  imports: [NotificationsModule],
  providers: [DonationsService],
  exports: [DonationsService],
})
export class DonationsModule {}
