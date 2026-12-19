import { Module } from '@nestjs/common';
import { VetDiagnosisController } from './vet-diagnosis.controller';
import { VetDiagnosisService } from './vet-diagnosis.service';
import { FollowupModule } from '../followup/followup.module';

@Module({
  imports: [FollowupModule],
  controllers: [VetDiagnosisController],
  providers: [VetDiagnosisService],
})
export class VetDiagnosisModule {}
