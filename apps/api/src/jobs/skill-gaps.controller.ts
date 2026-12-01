import { Controller, Get } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { SkillGapsService } from './skill-gaps.service.js';

@Controller('skill-gaps')
export class SkillGapsController {
  constructor(private readonly gaps: SkillGapsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.gaps.list(user.id);
  }
}
