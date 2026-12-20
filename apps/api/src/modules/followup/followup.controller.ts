import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { FollowupService } from './followup.service';

@ApiTags('followup')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('followup')
export class FollowupController {
  constructor(private followupService: FollowupService) {}

  @Post('generate')
  @ApiOperation({ summary: '为诊断/病例/问诊手动创建回访任务（幂等）' })
  generate(@Request() req, @Body() dto: { sourceType: string; sourceId: string }) {
    return this.followupService.generate(req.user.id, dto.sourceType, dto.sourceId);
  }

  @Get('tasks')
  @ApiOperation({ summary: '我的回访任务列表（?status=pending|completed&sourceType=&sourceId=）' })
  list(
    @Request() req,
    @Query('status') status?: string,
    @Query('sourceType') sourceType?: string,
    @Query('sourceId') sourceId?: string,
  ) {
    return this.followupService.list(req.user.id, status, sourceType, sourceId);
  }

  @Get('tasks/pending-count')
  @ApiOperation({ summary: '待回访任务数（首页提醒）' })
  pendingCount(@Request() req) {
    return this.followupService.pendingCount(req.user.id);
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'V5.2-C 回访看板聚合（总数/待办/逾期/转归分布/加重预警）' })
  dashboard(@Request() req) {
    return this.followupService.dashboard(req.user.id);
  }

  @Get('vet/tasks')
  @ApiOperation({ summary: '兽医端：客户回访任务列表（?status=pending|completed）' })
  listForVet(@Request() req, @Query('status') status?: string) {
    return this.followupService.listForVet(req.user, status);
  }

  @Get('tasks/:id')
  @ApiOperation({ summary: '回访任务详情（本人或兽医代访）' })
  findById(@Request() req, @Param('id') id: string) {
    return this.followupService.findById(req.user, id);
  }

  @Post('tasks/:id/record')
  @ApiOperation({ summary: '提交结构化回访记录（本人或兽医代访）' })
  submitRecord(@Request() req, @Param('id') id: string, @Body() record: Record<string, any>) {
    return this.followupService.submitRecord(req.user, id, record);
  }

  @Post('tasks/:id/assess')
  @ApiOperation({ summary: 'AI 回访转归评估（本人或兽医代访）' })
  assess(@Request() req, @Param('id') id: string) {
    return this.followupService.assess(req.user, id);
  }

  @Delete('tasks/:id')
  @ApiOperation({ summary: '删除回访任务（仅本人）' })
  remove(@Request() req, @Param('id') id: string) {
    return this.followupService.remove(req.user, id);
  }
}
