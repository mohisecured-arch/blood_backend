import { Module } from '@nestjs/common';
import { LocationsModule } from '../locations/locations.module';
import { BloodRequestsController } from './blood-requests.controller';
import { BloodRequestsService } from './blood-requests.service';

@Module({
  imports: [LocationsModule],
  controllers: [BloodRequestsController],
  providers: [BloodRequestsService],
  exports: [BloodRequestsService],
})
export class BloodRequestsModule {}
