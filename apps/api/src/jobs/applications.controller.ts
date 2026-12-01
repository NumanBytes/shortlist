import { Body, Controller, Get, Post } from '@nestjs/common';
import { AddApplicationSchema, type AddApplicationData } from '@shortlist/shared';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { ApplicationsService } from './applications.service.js';

@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.applications.list(user.id);
  }

  @Post()
  add(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(AddApplicationSchema)) body: AddApplicationData) {
    return this.applications.add(user.id, body);
  }
}
