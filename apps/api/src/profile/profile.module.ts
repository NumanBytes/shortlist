import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ApplicationAnswersController } from './application-answers.controller.js';
import { ProfileController } from './profile.controller.js';

@Module({ imports: [AuthModule], controllers: [ProfileController, ApplicationAnswersController] })
export class ProfileModule {}
