import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/utils/pagination.dto';
import { CampaignsService } from '../campaigns/campaigns.service';
import { ContentService } from './content.service';

@ApiTags('Public Content')
@Controller('content')
export class ContentController {
  constructor(
    private readonly contentService: ContentService,
    private readonly campaignsService: CampaignsService,
  ) {}

  @Public()
  @Get('about')
  @Header('Cache-Control', 'public, max-age=120')
  @ApiOperation({ summary: 'Get About Nurnagar Blood Bank content' })
  getAbout() {
    return this.contentService.getContentByKey('about_us');
  }

  @Public()
  @Get('guide')
  @Header('Cache-Control', 'public, max-age=120')
  @ApiOperation({ summary: 'Get Blood Donation Guide & Safety information' })
  getGuide() {
    return this.contentService.getContentByKey('blood_donation_guide');
  }

  @Public()
  @Get('contact')
  @Header('Cache-Control', 'public, max-age=120')
  @ApiOperation({ summary: 'Get public contact information' })
  getContact() {
    return this.contentService.getContentByKey('contact_info');
  }

  @Public()
  @Get('faqs')
  @Header('Cache-Control', 'public, max-age=120')
  @ApiOperation({ summary: 'List published FAQs' })
  getFaqs() {
    return this.contentService.listFaqs(false);
  }

  @Public()
  @Get('campaigns')
  @ApiOperation({ summary: 'List published blood donation campaigns' })
  getCampaigns(@Query() query: PaginationQueryDto) {
    return this.campaignsService.listPublicCampaigns(
      query.page ?? 1,
      query.limit ?? 10,
    );
  }
}
