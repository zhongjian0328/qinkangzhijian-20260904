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

  @Get('tasks/:id')
  @ApiOperation({ summary: '回访任务详情' })
  findById(@Request() req, @Param('id') id: string) {
    return this.followupService.findById(req.user.id, id);
  }

  @Post('tasks/:id/record')
  @ApiOperation({ summary: '提交结构化回访记录' })
  submitRecord(@Request() req, @Param('id') id: string, @Body() record: Record<string, any>) {
    return this.followupService.submitRecord(req.user.id, id, record);
  }

  @Post('tasks/:id/assess')
  @ApiOperation({ summary: 'AI 回访转归评估' })
  assess(@Request() req, @Param('id') id: string) {
    return this.followupService.assess(req.user.id, id);
  }

  @Delete('tasks/:id')
  @ApiOperation({ summary: '删除回访任务' })
  remove(@Request() req, @Param('id') id: string) {
    return this.followupService.remove(req.user.id, id);
  }
}
