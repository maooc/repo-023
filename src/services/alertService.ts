import { DeviceAlert, PrismaClient } from '@prisma/client';
import prisma from '../lib/prisma';
import {
  RuleMatchResult,
  AlertStatus,
  AlertQueryParams,
  BatchResolveAlertsResult,
  DeduplicationCheckResult,
  DeduplicationResultType,
  AlertCreationResult,
  BatchAlertCreationResult,
} from '../types';

export class AlertService {
  private prisma: PrismaClient;
  private DEFAULT_DEDUPLICATION_WINDOW = 300;

  constructor() {
    this.prisma = prisma;
  }

  async checkDeduplication(
    deviceId: string,
    ruleId: string,
    deduplicationWindowSeconds?: number
  ): Promise<DeduplicationCheckResult> {
    const windowSeconds = deduplicationWindowSeconds ?? this.DEFAULT_DEDUPLICATION_WINDOW;

    const activeAlert = await this.prisma.deviceAlert.findFirst({
      where: {
        deviceId,
        ruleId,
        status: AlertStatus.ACTIVE,
      },
      orderBy: { triggeredAt: 'desc' },
    });

    if (activeAlert) {
      return {
        shouldDeduplicate: true,
        resultType: DeduplicationResultType.DEDUPLICATED_ACTIVE,
        existingAlertId: activeAlert.id,
        message: `存在活动告警，跳过创建: ${activeAlert.id}`,
      };
    }

    if (windowSeconds > 0) {
      const windowStartTime = new Date(Date.now() - windowSeconds * 1000);

      const recentResolvedAlert = await this.prisma.deviceAlert.findFirst({
        where: {
          deviceId,
          ruleId,
          status: AlertStatus.RESOLVED,
          lastOccurredAt: {
            gte: windowStartTime,
          },
        },
        orderBy: { lastOccurredAt: 'desc' },
      });

      if (recentResolvedAlert) {
        return {
          shouldDeduplicate: true,
          resultType: DeduplicationResultType.DEDUPLICATED_WINDOW,
          existingAlertId: recentResolvedAlert.id,
          message: `在去重时间窗口(${windowSeconds}秒)内存在已解决告警，跳过创建: ${recentResolvedAlert.id}`,
        };
      }
    }

    return {
      shouldDeduplicate: false,
      resultType: DeduplicationResultType.NEW_ALERT,
      message: '没有命中去重条件，将创建新告警',
    };
  }

  async createAlert(
    deviceId: string,
    telemetryRecordId: string,
    match: RuleMatchResult
  ): Promise<DeviceAlert> {
    const result = await this.createAlertWithDeduplication(deviceId, telemetryRecordId, match);
    return this.prisma.deviceAlert.findUniqueOrThrow({
      where: { id: result.alertId },
    });
  }

  async createAlertWithDeduplication(
    deviceId: string,
    telemetryRecordId: string,
    match: RuleMatchResult,
    deduplicationWindowSeconds?: number
  ): Promise<AlertCreationResult> {
    const deduplicationCheck = await this.checkDeduplication(
      deviceId,
      match.ruleId,
      deduplicationWindowSeconds
    );

    if (deduplicationCheck.shouldDeduplicate && deduplicationCheck.existingAlertId) {
      const existingAlert = await this.prisma.deviceAlert.update({
        where: { id: deduplicationCheck.existingAlertId },
        data: {
          lastOccurredAt: new Date(),
          occurrenceCount: { increment: 1 },
        },
      });

      return {
        alertId: existingAlert.id,
        isNew: false,
        resultType: deduplicationCheck.resultType,
        occurrenceCount: existingAlert.occurrenceCount,
        message: deduplicationCheck.message || '命中去重规则',
      };
    }

    const now = new Date();
    const newAlert = await this.prisma.deviceAlert.create({
      data: {
        deviceId,
        ruleId: match.ruleId,
        telemetryRecordId,
        message: match.message,
        status: AlertStatus.ACTIVE,
        triggeredAt: now,
        lastOccurredAt: now,
        occurrenceCount: 1,
      },
    });

    return {
      alertId: newAlert.id,
      isNew: true,
      resultType: DeduplicationResultType.NEW_ALERT,
      occurrenceCount: 1,
      message: '创建新告警',
    };
  }

  async createAlerts(
    deviceId: string,
    telemetryRecordId: string,
    matches: RuleMatchResult[]
  ): Promise<DeviceAlert[]> {
    if (matches.length === 0) {
      return [];
    }

    const alerts: DeviceAlert[] = [];

    for (const match of matches) {
      const alert = await this.createAlert(deviceId, telemetryRecordId, match);
      alerts.push(alert);
    }

    return alerts;
  }

  async createAlertsWithDeduplication(
    deviceId: string,
    telemetryRecordId: string,
    matches: RuleMatchResult[],
    deduplicationWindowSeconds?: number
  ): Promise<BatchAlertCreationResult> {
    if (matches.length === 0) {
      return {
        success: true,
        totalMatches: 0,
        newAlertsCount: 0,
        deduplicatedCount: 0,
        results: [],
      };
    }

    const results: AlertCreationResult[] = [];
    let newAlertsCount = 0;
    let deduplicatedCount = 0;

    for (const match of matches) {
      const result = await this.createAlertWithDeduplication(
        deviceId,
        telemetryRecordId,
        match,
        deduplicationWindowSeconds
      );
      results.push(result);

      if (result.isNew) {
        newAlertsCount++;
      } else {
        deduplicatedCount++;
      }
    }

    return {
      success: true,
      totalMatches: matches.length,
      newAlertsCount,
      deduplicatedCount,
      results,
    };
  }

  async resolveAlert(
    alertId: string,
    options?: {
      resolvedBy?: string;
      resolutionNote?: string;
    }
  ): Promise<DeviceAlert> {
    const data: {
      status: string;
      resolvedAt: Date;
      resolvedBy?: string;
      resolutionNote?: string;
    } = {
      status: AlertStatus.RESOLVED,
      resolvedAt: new Date(),
    };

    if (options?.resolvedBy) {
      data.resolvedBy = options.resolvedBy;
    }
    if (options?.resolutionNote) {
      data.resolutionNote = options.resolutionNote;
    }

    return this.prisma.deviceAlert.update({
      where: { id: alertId },
      data,
    });
  }

  async getAlertsByDeviceId(
    deviceId: string,
    status?: AlertStatus
  ): Promise<DeviceAlert[]> {
    const where: { deviceId: string; status?: string } = { deviceId };
    if (status) {
      where.status = status;
    }

    return this.prisma.deviceAlert.findMany({
      where,
      orderBy: { triggeredAt: 'desc' },
      include: {
        rule: true,
        telemetryRecord: true,
      },
    });
  }

  async getActiveAlerts(deviceId?: string): Promise<DeviceAlert[]> {
    const where: { status: string; deviceId?: string } = {
      status: AlertStatus.ACTIVE,
    };
    if (deviceId) {
      where.deviceId = deviceId;
    }

    return this.prisma.deviceAlert.findMany({
      where,
      orderBy: { triggeredAt: 'desc' },
      include: {
        device: true,
        rule: true,
      },
    });
  }

  async getAlertById(alertId: string): Promise<DeviceAlert | null> {
    return this.prisma.deviceAlert.findUnique({
      where: { id: alertId },
      include: {
        device: true,
        rule: true,
        telemetryRecord: true,
      },
    });
  }

  async getAlerts(params: AlertQueryParams): Promise<DeviceAlert[]> {
    const where: {
      status?: string;
      deviceId?: string;
      ruleId?: string;
      triggeredAt?: {
        gte?: Date;
        lte?: Date;
      };
      resolvedAt?: {
        gte?: Date;
        lte?: Date;
      };
    } = {};

    if (params.status) {
      where.status = params.status;
    }
    if (params.deviceId) {
      where.deviceId = params.deviceId;
    }
    if (params.ruleId) {
      where.ruleId = params.ruleId;
    }

    if (params.triggeredAfter || params.triggeredBefore) {
      where.triggeredAt = {};
      if (params.triggeredAfter) {
        where.triggeredAt.gte = params.triggeredAfter;
      }
      if (params.triggeredBefore) {
        where.triggeredAt.lte = params.triggeredBefore;
      }
    }

    if (params.resolvedAfter || params.resolvedBefore) {
      where.resolvedAt = {};
      if (params.resolvedAfter) {
        where.resolvedAt.gte = params.resolvedAfter;
      }
      if (params.resolvedBefore) {
        where.resolvedAt.lte = params.resolvedBefore;
      }
    }

    return this.prisma.deviceAlert.findMany({
      where,
      orderBy: { triggeredAt: 'desc' },
      include: {
        device: true,
        rule: true,
        telemetryRecord: true,
      },
    });
  }

  async resolveAlerts(
    alertIds: string[],
    options?: {
      resolvedBy?: string;
      resolutionNote?: string;
    }
  ): Promise<BatchResolveAlertsResult> {
    const resolvedIds: string[] = [];
    const failedIds: string[] = [];
    const now = new Date();

    const data: {
      status: string;
      resolvedAt: Date;
      resolvedBy?: string;
      resolutionNote?: string;
    } = {
      status: AlertStatus.RESOLVED,
      resolvedAt: now,
    };

    if (options?.resolvedBy) {
      data.resolvedBy = options.resolvedBy;
    }
    if (options?.resolutionNote) {
      data.resolutionNote = options.resolutionNote;
    }

    for (const alertId of alertIds) {
      try {
        const existingAlert = await this.prisma.deviceAlert.findUnique({
          where: { id: alertId },
        });

        if (!existingAlert) {
          failedIds.push(alertId);
          continue;
        }

        if (existingAlert.status === AlertStatus.RESOLVED) {
          resolvedIds.push(alertId);
          continue;
        }

        await this.prisma.deviceAlert.update({
          where: { id: alertId },
          data,
        });

        resolvedIds.push(alertId);
      } catch (error) {
        failedIds.push(alertId);
      }
    }

    return {
      success: failedIds.length === 0,
      resolvedCount: resolvedIds.length,
      failedCount: failedIds.length,
      resolvedIds,
      failedIds,
    };
  }
}

export const alertService = new AlertService();
