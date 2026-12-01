import { Module } from '@nestjs/common';
import { ApplicationsController } from './applications.controller.js';
import { ApplicationsService } from './applications.service.js';
import { HiddenCompaniesController } from './hidden-companies.controller.js';
import { HiddenCompaniesService } from './hidden-companies.service.js';
import { JobsController } from './jobs.controller.js';
import { JobsService } from './jobs.service.js';
import { SkillGapsController } from './skill-gaps.controller.js';
import { SkillGapsService } from './skill-gaps.service.js';

@Module({
  controllers: [JobsController, HiddenCompaniesController, ApplicationsController, SkillGapsController],
  providers: [JobsService, HiddenCompaniesService, ApplicationsService, SkillGapsService],
})
export class JobsModule {}
