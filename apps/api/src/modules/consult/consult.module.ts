import { Module } from '@nestjs/common';
import { ConsultController } from './consult.controller';
import { ConsultService } from './consult.service';
import { FollowupModule } from '../followup/followup.module';

@Module({
  imports: [FollowupModule],
  controllers: [ConsultController],
  providers: [ConsultService],
})
export class ConsultModule {}
