import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApplicationAnswersSchema, APPLICATION_ANSWER_FIELDS, type ApplicationAnswers } from '@shortlist/shared';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { PrismaService } from '../prisma/prisma.service.js';

const EMPTY = Object.fromEntries(APPLICATION_ANSWER_FIELDS.map((f) => [f.key, null])) as ApplicationAnswers;
const SELECT = Object.fromEntries(APPLICATION_ANSWER_FIELDS.map((f) => [f.key, true])) as Record<
  keyof ApplicationAnswers,
  true
>;

// The answers application forms ask for (docs/resume.md §13.5), saved once by the user and
// shown in every job's application kit. One row per user, created on the first save.
@Controller('application-answers')
export class ApplicationAnswersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser): Promise<ApplicationAnswers> {
    const row = await this.prisma.applicationAnswers.findUnique({ where: { userId: user.id }, select: SELECT });
    return row ?? EMPTY;
  }

  // PUT with the fields to change; a field sent as "" or null is cleared, one left out is kept.
  @Put()
  async save(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(ApplicationAnswersSchema)) body: Partial<ApplicationAnswers>,
  ): Promise<ApplicationAnswers> {
    return this.prisma.applicationAnswers.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...body },
      update: body,
      select: SELECT,
    });
  }
}
