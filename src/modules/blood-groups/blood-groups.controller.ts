import { Controller, Get, Header } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { BloodGroupsService } from './blood-groups.service';

@ApiTags('Blood Groups')
@Controller('blood-groups')
export class BloodGroupsController {
  constructor(private readonly bloodGroupsService: BloodGroupsService) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'List all active blood groups in display order' })
  findAll() {
    return this.bloodGroupsService.findAllActive();
  }
}
