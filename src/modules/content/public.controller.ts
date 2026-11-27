import { Controller, Get, Header } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { BloodGroupsService } from '../blood-groups/blood-groups.service';
import { BloodRequestsService } from '../blood-requests/blood-requests.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { LocationsService } from '../locations/locations.service';
import { ReportsService } from '../reports/reports.service';
import { ContentService } from './content.service';

@ApiTags('Public Homepage & Statistics')
@Controller('public')
export class PublicController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly bloodGroupsService: BloodGroupsService,
    private readonly locationsService: LocationsService,
    private readonly bloodRequestsService: BloodRequestsService,
    private readonly campaignsService: CampaignsService,
    private readonly contentService: ContentService,
  ) {}

  @Public()
  @Get('statistics')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({
    summary: 'Get real database-backed organization statistics',
  })
  getStatistics() {
    return this.reportsService.getPublicStatistics();
  }

  @Public()
  @Get('home')
  @ApiOperation({
    summary:
      'Get complete homepage data (stats, urgent requests, campaigns, FAQs, about, default location)',
  })
  async getHomeData() {
    const [
      statistics,
      bloodGroups,
      defaultLocation,
      urgentRequests,
      campaigns,
      faqs,
      about,
      guide,
      contact,
      publicSettings,
    ] = await Promise.all([
      this.reportsService.getPublicStatistics(),
      this.bloodGroupsService.findAllActive(),
      this.locationsService.getDefaultSearchLocation(),
      this.bloodRequestsService.listUrgentPublicRequests({ page: 1, limit: 6 }),
      this.campaignsService.listPublicCampaigns(1, 3),
      this.contentService.listFaqs(false),
      this.contentService.getContentByKey('about_us').catch(() => null),
      this.contentService.getContentByKey('blood_donation_guide').catch(() => null),
      this.contentService.getContentByKey('contact_info').catch(() => null),
      this.reportsService.getSystemSettings(true),
    ]);

    return {
      statistics,
      bloodGroups,
      defaultLocation,
      urgentRequests: urgentRequests.items,
      campaigns: campaigns.items,
      faqs,
      content: {
        about,
        guide,
        contact,
      },
      settings: publicSettings.reduce<Record<string, unknown>>((acc, s) => {
        acc[s.key] = s.valueJson;
        return acc;
      }, {}),
    };
  }
}
