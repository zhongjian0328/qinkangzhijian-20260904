import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';

const DAY_OFFSETS = [1, 3, 7];
const VET_ROLES = ['vet', 'technician'];
const NOTIFY_INTERVAL_MS = 60 * 60 * 1000; // 每小时扫描一次到期任务

@Injectable()
export class FollowupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FollowupService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private prisma: PrismaService) {}

  private aiUrl() {
    return process.env.AI_SERVICE_URL ?? 'http://localhost:5000';
  }

  // ===== V5.1-B 到期定时推送：启动后周期性扫描逾期任务并推送提醒 =====
  onModuleInit() {
    // 启动 30s 后先跑一轮（等 DB 就绪），之后每小时一轮
    const first = setTimeout(() => {
      this.notifyDue().catch((err) =>
        this.logger.error(`回访到期首轮扫描失败: ${err.message}`),
      );
    }, 30000);
    first.unref?.();
    this.timer = setInterval(() => {
      this.notifyDue().catch((err) =>
        this.logger.error(`回访到期扫描失败: ${err.message}`),
      );
    }, NOTIFY_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async notifyDue() {
    const due = await this.prisma.followUpTask.findMany({
      where: { status: 'pending', scheduledAt: { lte: new Date() }, notifiedAt: null },
      take: 50,
      orderBy: { scheduledAt: 'asc' },
    });
    for (const task of due) {
      try {
        await this.prisma.notification.create({
          data: {
            userId: task.userId,
            type: 'followup',
            title: `回访提醒：第 ${task.dayOffset} 日回访已到期`,
            content: `${task.disease ?? '诊疗'} 的第 ${task.dayOffset} 日回访已到期，请前往「回访中心」填写鸡群恢复情况。`,
            data: { followUpTaskId: task.id } as any,
          },
        });
        await this.prisma.followUpTask.update({
          where: { id: task.id },
          data: { notifiedAt: new Date() },
        });
      } catch (err) {
        this.logger.error(`回访提醒推送失败 #${task.id}: ${(err as Error).message}`);
      }
    }
    if (due.length > 0) this.logger.log(`已推送 ${due.length} 条回访到期提醒`);
  }

  // ===== 通用建任务（幂等）：V5.1-A 起 consult/diagnosis/vet_case 三链路共用 =====
  async createTasks(
    userId: string,
    sourceType: string,
    sourceId: string,
    disease: string,
    base?: Date,
  ) {
    const existing = await this.prisma.followUpTask.count({
      where: { sourceType, sourceId },
    });
    if (existing > 0) return;

    const b = base ?? new Date();
    await this.prisma.followUpTask.createMany({
      data: DAY_OFFSETS.map((d) => ({
        userId,
        sourceType,
        sourceId,
        disease,
        dayOffset: d,
        scheduledAt: new Date(b.getTime() + d * 24 * 3600 * 1000),
      })),
    });
  }

  // AI兽医诊断完成后自动建 1/3/7 日回访任务（幂等）
  async createTasksForVetCase(userId: string, caseId: string) {
    const vc = await this.prisma.vetCase.findUnique({ where: { id: caseId } });
    if (!vc || vc.userId !== userId) return;

    const result = vc.diagnosisResult as any;
    const disease = result?.disease ?? result?.primary?.disease ?? '';
    await this.createTasks(userId, 'vet_case', caseId, disease, vc.updatedAt ?? new Date());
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

    await this.createTasks(userId, sourceType, sourceId, disease);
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

  // ===== V5.1-C 兽医代回访权限：本人，或兽医/技术员且任务主人在其客户档案中（手机号匹配） =====
  private isVet(user: any) {
    return VET_ROLES.includes(user?.role);
  }

  private async canAccess(user: any, task: { userId: string }) {
    if (task.userId === user.id) return true;
    if (!this.isVet(user)) return false;
    const owner = await this.prisma.user.findUnique({
      where: { id: task.userId },
      select: { phone: true },
    });
    if (!owner?.phone) return false;
    const customer = await this.prisma.customer.findFirst({
      where: { ownerId: user.id, phone: owner.phone },
      select: { id: true },
    });
    return !!customer;
  }

  private async requireAccess(user: any, id: string) {
    const task = await this.prisma.followUpTask.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('回访任务不存在');
    if (!(await this.canAccess(user, task))) {
      throw new ForbiddenException('无权查看该回访任务');
    }
    return task;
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

  // 兽医端：其客户（Customer.phone 匹配）的全部回访任务
  async listForVet(vet: any, status?: string) {
    if (!this.isVet(vet)) throw new ForbiddenException('仅兽医/技术员可查看客户回访');

    const customers = await this.prisma.customer.findMany({
      where: { ownerId: vet.id, phone: { not: null } },
      select: { phone: true, name: true },
    });
    const phones = customers.map((c) => c.phone!).filter(Boolean);
    if (phones.length === 0) return [];

    const owners = await this.prisma.user.findMany({
      where: { phone: { in: phones } },
      select: { id: true, username: true, phone: true },
    });
    if (owners.length === 0) return [];
    const ownerMap = new Map(owners.map((o) => [o.id, o]));

    const where: any = { userId: { in: owners.map((o) => o.id) } };
    if (status === 'pending' || status === 'completed') where.status = status;

    const tasks = await this.prisma.followUpTask.findMany({
      where,
      orderBy: [{ status: 'asc' }, { scheduledAt: 'asc' }],
      take: 200,
    });
    const sorted = tasks.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
      return a.scheduledAt.getTime() - b.scheduledAt.getTime();
    });
    return sorted.map((t) => ({
      ...this.withOverdue(t),
      ownerName: ownerMap.get(t.userId)?.username ?? '',
      ownerPhone: ownerMap.get(t.userId)?.phone ?? '',
    }));
  }

  async pendingCount(userId: string) {
    const count = await this.prisma.followUpTask.count({
      where: { userId, status: 'pending' },
    });
    return { count };
  }

  // ===== V5.2-C 企业端批量回访看板：聚合本人的回访任务 =====
  async dashboard(userId: string) {
    const tasks = await this.prisma.followUpTask.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    const now = Date.now();
    const pending = tasks.filter((t) => t.status === 'pending');
    const completed = tasks.filter((t) => t.status === 'completed');

    const conditionCounts: Record<string, number> = { 痊愈: 0, 好转: 0, 稳定: 0, 加重: 0 };
    for (const t of completed) {
      const c = (t.record as any)?.flockCondition;
      if (c && c in conditionCounts) conditionCounts[c] += 1;
    }

    const recentWorsening = completed
      .filter((t) => (t.record as any)?.flockCondition === '加重')
      .sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0))
      .slice(0, 10)
      .map((t) => ({
        id: t.id,
        disease: t.disease,
        sourceType: t.sourceType,
        sourceId: t.sourceId,
        dayOffset: t.dayOffset,
        completedAt: t.completedAt,
        deathCount: (t.record as any)?.deathCount ?? null,
      }));

    return {
      total: tasks.length,
      pending: pending.length,
      completed: completed.length,
      overdue: pending.filter((t) => t.scheduledAt.getTime() < now).length,
      completionRate:
        tasks.length > 0 ? Math.round((completed.length / tasks.length) * 100) : 0,
      conditionCounts,
      recentWorsening,
    };
  }

  async findById(user: any, id: string) {
    const task = await this.requireAccess(user, id);
    return this.withOverdue(task);
  }

  async submitRecord(user: any, id: string, record: Record<string, any>) {
    const task = await this.requireAccess(user, id);
    if (!record || Object.keys(record).length === 0) {
      throw new BadRequestException('回访记录不能为空');
    }

    const isProxy = task.userId !== user.id;
    const updated = await this.prisma.followUpTask.update({
      where: { id: task.id },
      data: {
        record: { ...record, recordedByRole: isProxy ? 'vet' : 'self' } as any,
        status: 'completed',
        completedAt: new Date(),
        recordedById: isProxy ? user.id : null,
      },
    });

    // 病情加重时生成提醒通知（通知发给养殖户本人；兽医代访时同时提醒兽医）
    if (record.flockCondition === '加重') {
      const notify = (uid: string, prefix: string) =>
        this.prisma.notification
          .create({
            data: {
              userId: uid,
              type: 'warning',
              title: '回访提示：病情加重',
              content: `${prefix}第 ${task.dayOffset} 日回访记录显示鸡群病情加重，建议尽快进行 AI 复诊或联系执业兽医。`,
              data: { followUpTaskId: task.id, sourceType: task.sourceType, sourceId: task.sourceId } as any,
            },
          })
          .catch(() => {});
      await notify(task.userId, '');
      if (isProxy) await notify(user.id, '【你的客户】');
    }

    return this.withOverdue(updated);
  }

  async assess(user: any, id: string) {
    const task = await this.requireAccess(user, id);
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

  async remove(user: any, id: string) {
    const task = await this.prisma.followUpTask.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('回访任务不存在');
    if (task.userId !== user.id) throw new ForbiddenException('仅本人可删除回访任务');
    await this.prisma.followUpTask.delete({ where: { id: task.id } });
    return { success: true };
  }
}
