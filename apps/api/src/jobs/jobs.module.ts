import { Module } from '@nestjs/common';
import { HiddenCompaniesController } from './hidden-companies.controller.js';
import { HiddenCompaniesService } from './hidden-companies.service.js';
import { JobsController } from './jobs.controller.js';
import { JobsService } from './jobs.service.js';

@Module({
  controllers: [JobsController, HiddenCompaniesController],
  providers: [JobsService, HiddenCompaniesService],
})
export class JobsModule {}
