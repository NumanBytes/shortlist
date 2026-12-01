import { Module } from '@nestjs/common';
import { ApplicationsController } from './applications.controller.js';
import { ApplicationsService } from './applications.service.js';
import { HiddenCompaniesController } from './hidden-companies.controller.js';
import { HiddenCompaniesService } from './hidden-companies.service.js';
import { JobsController } from './jobs.controller.js';
import { JobsService } from './jobs.service.js';

@Module({
  controllers: [JobsController, HiddenCompaniesController, ApplicationsController],
  providers: [JobsService, HiddenCompaniesService, ApplicationsService],
})
export class JobsModule {}
