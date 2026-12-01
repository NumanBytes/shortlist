import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { HideCompanySchema, type HideCompanyInput } from '@shortlist/shared';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { HiddenCompaniesService } from './hidden-companies.service.js';

@Controller('hidden-companies')
export class HiddenCompaniesController {
  constructor(private readonly hidden: HiddenCompaniesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.hidden.list(user.id);
  }

  @Post()
  hide(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(HideCompanySchema)) body: HideCompanyInput) {
    return this.hidden.hide(user.id, body.company);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  unhide(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.hidden.unhide(user.id, id);
  }
}
