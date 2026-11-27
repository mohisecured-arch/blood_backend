import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { LocationsService } from './locations.service';

@ApiTags('Locations')
@Controller('locations')
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Public()
  @Get('default')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'Get default search location (Shyamnagar, Satkhira)' })
  getDefault() {
    return this.locationsService.getDefaultSearchLocation();
  }

  @Public()
  @Get('divisions')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'List all active Bangladesh divisions' })
  getDivisions() {
    return this.locationsService.getDivisions();
  }

  @Public()
  @Get('districts/:divisionId')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'List districts for a division' })
  getDistricts(@Param('divisionId', ParseUUIDPipe) divisionId: string) {
    return this.locationsService.getDistricts(divisionId);
  }

  @Public()
  @Get('upazilas/:districtId')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'List upazilas for a district' })
  getUpazilas(@Param('districtId', ParseUUIDPipe) districtId: string) {
    return this.locationsService.getUpazilas(districtId);
  }

  @Public()
  @Get('unions/:upazilaId')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'List unions for an upazila' })
  getUnions(@Param('upazilaId', ParseUUIDPipe) upazilaId: string) {
    return this.locationsService.getUnions(upazilaId);
  }
}
