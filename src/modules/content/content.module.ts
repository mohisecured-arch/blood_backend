import { Module } from '@nestjs/common';
import { BloodGroupsModule } from '../blood-groups/blood-groups.module';
import { BloodRequestsModule } from '../blood-requests/blood-requests.module';
import { CampaignsModule } from '../campaigns/campaigns.module';
import { LocationsModule } from '../locations/locations.module';
import { ReportsModule } from '../reports/reports.module';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { PublicController } from './public.controller';

@Module({
  imports: [
    BloodGroupsModule,
    LocationsModule,
    BloodRequestsModule,
    CampaignsModule,
    ReportsModule,
  ],
  controllers: [ContentController, PublicController],
  providers: [ContentService],
  exports: [ContentService],
})
export class ContentModule {}
