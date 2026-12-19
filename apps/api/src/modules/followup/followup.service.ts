import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';

const DAY_OFFSETS = [1, 3, 7];

@Injectable()
export class FollowupService {
  private readonly logger = new Logger(FollowupService.name);

  constructor(private prisma: PrismaService) {}

  private aiUrl() {
    return process.env.AI_SERVICE_URL ?? 'http://localhost:5000';
  }

  // 诊断完成后自动建 1/3/7 日回访任务（幂等）
  async createTasksForVetCase(userId: string, caseId: string) {
    const vc = await this.prisma.vetCase.findUnique({ where: { id: caseId } });
    if (!vc || vc.userId !== userId) return;

    const existing = await this.prisma.followUpTask.count({
      where: { sourceType: 'vet_case', sourceId: caseId },
    });
    if (existing > 0) return;

    const result = vc.diagnosisResult as any;
    const disease = result?.disease ?? result?.primary?.disease ?? '';
    const base = vc.updatedAt ?? new Date();

    await this.prisma.followUpTask.createMany({
      data: DAY_OFFSETS.map((d) => ({
        userId,
        sourceType: 'vet_case',
        sourceId: caseId,
        disease,
        dayOffset: d,
        scheduledAt: new Date(base.getTime() + d * 24 * 3600 * 1000),
      })),
    });
  }

  // 手动为某个来源创建回访任务（幂等）
  async generate(userId: string, sourceType: string, sourceId: string) {
    if (!['vet_case', 'diagnosis', 'consult'].includes(sourceType)) {
      throw new BadRequestException('不支持的回访来源类型');
    }

    let disease = '';
    if (sourceType === 'vet_case') {
      const vc = await this.prisma.vetCase.findUnique({ where: { id: sourceId } });
      if (!vc) throw new NotFoundException('病例不存在');
      if (vc.userId !== userId) throw new ForbiddenException('无权操作该病例');
      const r = vc.diagnosisResult as any;
      disease = r?.disease ?? r?.primary?.disease ?? '';
    } else if (sourceType === 'diagnosis') {
      const d = await this.prisma.diagnosis.findUnique({ where: { id: sourceId } });
      if (!d) throw new NotFoundException('诊断记录不存在');
      if (d.userId !== userId) throw new ForbiddenException('无权操作该诊断');
      disease = (d.aiResult as any)?.disease ?? '';
    } else {
      const s = await this.prisma.consultSession.findUnique({ where: { id: sourceId } });
      if (!s) throw new NotFoundException('问诊会话不存在');
      if (s.userId !== userId) throw new ForbiddenException('无权操作该会话');
      const report = s.report as any;
      disease = report?.diagnosis ?? report?.disease ?? 'AI问诊';
    }

    const existing = await this.prisma.followUpTask.count({
      where: { sourceType, sourceId },
    });
    if (existing > 0) {
      return this.prisma.followUpTask.findMany({
        where: { sourceType, sourceId },
        orderBy: { dayOffset: 'asc' },
      });
    }

    const now = new Date();
    await this.prisma.followUpTask.createMany({
      data: DAY_OFFSETS.map((d) => ({
        userId,
        sourceType,
        sourceId,
        disease,
        dayOffset: d,
        scheduledAt: new Date(now.getTime() + d * 24 * 3600 * 1000),
      })),
    });
    return this.prisma.followUpTask.findMany({
      where: { sourceType, sourceId },
      orderBy: { dayOffset: 'asc' },
    });
  }

  private withOverdue<T extends { status: string; scheduledAt: Date }>(t: T) {
    const overdue =
      t.status === 'pending' && t.scheduledAt.getTime() < Date.now();
    return { ...t, overdue };
  }

  async list(userId: string, status?: string, sourceType?: string, sourceId?: string) {
    const where: any = { userId };
    if (status === 'pending' || status === 'completed') where.status = status;
    if (sourceType) where.sourceType = sourceType;
    if (sourceId) where.sourceId = sourceId;

    const tasks = await this.prisma.followUpTask.findMany({
      where,
      orderBy: [{ status: 'asc' }, { scheduledAt: 'asc' }],
      take: 100,
    });
    // 待回访按时间升序（最紧急在前），已完成按完成时间倒序
    const sorted = tasks.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
      const ta = a.status === 'completed' ? (a.completedAt?.getTime() ?? 0) : a.scheduledAt.getTime();
      const tb = b.status === 'completed' ? (b.completedAt?.getTime() ?? 0) : b.scheduledAt.getTime();
      return a.status === 'completed' ? tb - ta : ta - tb;
    });
    return sorted.map((t) => this.withOverdue(t));
  }

  async pendingCount(userId: string) {
    const count = await this.prisma.followUpTask.count({
      where: { userId, status: 'pending' },
    });
    return { count };
  }

  async findById(userId: string, id: string) {
    const task = await this.prisma.followUpTask.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('回访任务不存在');
    if (task.userId !== userId) throw new ForbiddenException('无权查看该回访任务');
    return this.withOverdue(task);
  }

  async submitRecord(userId: string, id: string, record: Record<string, any>) {
    const task = await this.findById(userId, id);
    if (!record || Object.keys(record).length === 0) {
      throw new BadRequestException('回访记录不能为空');
    }

    const updated = await this.prisma.followUpTask.update({
      where: { id: task.id },
      data: {
        record: record as any,
        status: 'completed',
        completedAt: new Date(),
      },
    });

    // 病情加重时生成提醒通知
    if (record.flockCondition === '加重') {
      await this.prisma.notification
        .create({
          data: {
            userId,
            type: 'warning',
            title: '回访提示：病情加重',
            content: `第 ${task.dayOffset} 日回访记录显示鸡群病情加重，建议尽快进行 AI 复诊或联系执业兽医。`,
            data: { followUpTaskId: task.id, sourceType: task.sourceType, sourceId: task.sourceId } as any,
          },
        })
        .catch(() => {});
    }

    return this.withOverdue(updated);
  }

  async assess(userId: string, id: string) {
    const task = await this.findById(userId, id);
    if (!task.record) {
      throw new BadRequestException('请先提交回访记录，再进行 AI 评估');
    }

    // 取原诊断结论作为上下文
    let diagnosis: any = null;
    if (task.sourceType === 'vet_case') {
      const vc = await this.prisma.vetCase.findUnique({ where: { id: task.sourceId } });
      diagnosis = vc?.diagnosisResult ?? null;
    } else if (task.sourceType === 'diagnosis') {
      const d = await this.prisma.diagnosis.findUnique({ where: { id: task.sourceId } });
      diagnosis = d?.aiResult ?? null;
    } else {
      const s = await this.prisma.consultSession.findUnique({ where: { id: task.sourceId } });
      diagnosis = s?.report ?? null;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
      const response = await fetch(`${this.aiUrl()}/followup/assess`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          disease: task.disease ?? '',
          day_offset: task.dayOffset,
          diagnosis,
          record: task.record,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`回访评估返回 ${response.status}: ${await response.text()}`);
      }
      const raw = await response.json();
      // AI 返回 snake_case，映射为 camelCase
      const assessment = {
        outcome: raw.outcome ?? '',
        riskLevel: raw.risk_level ?? '',
        summary: raw.summary ?? '',
        adjustTreatment: raw.adjust_treatment ?? false,
        suggestions: raw.suggestions ?? [],
        needVet: raw.need_vet ?? false,
      };

      const updated = await this.prisma.followUpTask.update({
        where: { id: task.id },
        data: { assessment: assessment as any },
      });
      return this.withOverdue(updated);
    } finally {
      clearTimeout(timeout);
    }
  }

  async remove(userId: string, id: string) {
    const task = await this.findById(userId, id);
    await this.prisma.followUpTask.delete({ where: { id: task.id } });
    return { success: true };
  }
}
