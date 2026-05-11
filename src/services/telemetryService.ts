import { TelemetryRecord, PrismaClient } from '@prisma/client';
import prisma from '../lib/prisma';
import {
  TelemetryData,
  RuleMatchResult,
  DeviceStatus,
  TelemetryBatchRecord,
  BatchTelemetryResult,
  BatchTelemetryResultItem,
  BatchAlertCreationResult,
  AlertCreationResult,
} from '../types';
import { deviceService } from './deviceService';
import { ruleEngineService } from './ruleEngineService';
import { alertService } from './alertService';

export interface TelemetryProcessingResult {
  telemetryRecord: TelemetryRecord;
  ruleMatches: RuleMatchResult[];
  alertsCount: number;
  alertResults?: AlertCreationResult[];
  newAlertsCount: number;
  deduplicatedCount: number;
}

export class TelemetryService {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = prisma;
  }

  async processTelemetry(
    deviceCode: string,
    telemetry: TelemetryData
  ): Promise<TelemetryProcessingResult> {
    const device = await deviceService.findByDeviceCode(deviceCode);

    if (!device) {
      throw new Error(`设备 ${deviceCode} 不存在`);
    }

    if (device.status === DeviceStatus.DISABLED) {
      throw new Error(`设备 ${deviceCode} 已被禁用，无法上报数据`);
    }

    const reportedAt = telemetry.reportedAt || new Date();

    const telemetryRecord = await this.createTelemetryRecord(
      device.id,
      telemetry,
      reportedAt
    );

    await deviceService.updateLastReportedAt(device.id, reportedAt);

    const ruleMatches = await ruleEngineService.evaluateTelemetry(
      device.id,
      telemetry
    );

    let batchResult: BatchAlertCreationResult = {
      success: true,
      totalMatches: 0,
      newAlertsCount: 0,
      deduplicatedCount: 0,
      results: [],
    };

    if (ruleMatches.length > 0) {
      const rules = await this.prisma.deviceRule.findMany({
        where: {
          id: { in: ruleMatches.map((m) => m.ruleId) },
        },
      });

      const ruleWindowMap = new Map<string, number | undefined>();
      for (const rule of rules) {
        ruleWindowMap.set(rule.id, rule.deduplicationWindowSeconds ?? undefined);
      }

      const results: AlertCreationResult[] = [];
      let newAlertsCount = 0;
      let deduplicatedCount = 0;

      for (const match of ruleMatches) {
        const windowSeconds = ruleWindowMap.get(match.ruleId);
        const result = await alertService.createAlertWithDeduplication(
          device.id,
          telemetryRecord.id,
          match,
          windowSeconds
        );
        results.push(result);

        if (result.isNew) {
          newAlertsCount++;
        } else {
          deduplicatedCount++;
        }
      }

      batchResult = {
        success: true,
        totalMatches: ruleMatches.length,
        newAlertsCount,
        deduplicatedCount,
        results,
      };
    }

    return {
      telemetryRecord,
      ruleMatches,
      alertsCount: batchResult.newAlertsCount,
      alertResults: batchResult.results,
      newAlertsCount: batchResult.newAlertsCount,
      deduplicatedCount: batchResult.deduplicatedCount,
    };
  }

  private stringifyJson(obj: Record<string, unknown> | undefined): string {
    if (!obj) return '{}';
    try {
      return JSON.stringify(obj);
    } catch {
      return '{}';
    }
  }

  async createTelemetryRecord(
    deviceId: string,
    telemetry: TelemetryData,
    reportedAt: Date
  ): Promise<TelemetryRecord> {
    return this.prisma.telemetryRecord.create({
      data: {
        deviceId,
        temperature: telemetry.temperature,
        humidity: telemetry.humidity,
        battery: telemetry.battery,
        customAttributes: this.stringifyJson(telemetry.customAttributes),
        reportedAt,
      },
    });
  }

  async getTelemetryHistory(
    deviceId: string,
    options?: {
      limit?: number;
      offset?: number;
      startTime?: Date;
      endTime?: Date;
    }
  ): Promise<TelemetryRecord[]> {
    const where: {
      deviceId: string;
      reportedAt?: {
        gte?: Date;
        lte?: Date;
      };
    } = { deviceId };

    if (options?.startTime || options?.endTime) {
      where.reportedAt = {};
      if (options.startTime) {
        where.reportedAt.gte = options.startTime;
      }
      if (options.endTime) {
        where.reportedAt.lte = options.endTime;
      }
    }

    return this.prisma.telemetryRecord.findMany({
      where,
      orderBy: { reportedAt: 'desc' },
      take: options?.limit || 100,
      skip: options?.offset || 0,
    });
  }

  async getLatestTelemetry(deviceId: string): Promise<TelemetryRecord | null> {
    const records = await this.prisma.telemetryRecord.findMany({
      where: { deviceId },
      orderBy: { reportedAt: 'desc' },
      take: 1,
    });

    return records[0] || null;
  }

  async processBatchTelemetry(
    deviceCode: string,
    records: TelemetryBatchRecord[]
  ): Promise<BatchTelemetryResult> {
    const device = await deviceService.findByDeviceCode(deviceCode);

    if (!device) {
      throw new Error(`设备 ${deviceCode} 不存在`);
    }

    if (device.status === DeviceStatus.DISABLED) {
      throw new Error(`设备 ${deviceCode} 已被禁用，无法上报数据`);
    }

    const results: BatchTelemetryResultItem[] = [];
    let successCount = 0;
    let failCount = 0;

    for (const record of records) {
      try {
        const telemetryData: TelemetryData = {
          temperature: record.temperature,
          humidity: record.humidity,
          battery: record.battery,
          customAttributes: record.customAttributes,
          reportedAt: record.reportedAt
            ? typeof record.reportedAt === 'string'
              ? new Date(record.reportedAt)
              : record.reportedAt
            : undefined,
        };

        const result = await this.processTelemetry(deviceCode, telemetryData);

        results.push({
          temperature: record.temperature,
          humidity: record.humidity,
          battery: record.battery,
          success: true,
          ruleMatches: result.ruleMatches,
          alertsCount: result.alertsCount,
        });

        successCount++;
      } catch (error) {
        results.push({
          temperature: record.temperature,
          humidity: record.humidity,
          battery: record.battery,
          success: false,
          error: error instanceof Error ? error.message : '未知错误',
          ruleMatches: [],
          alertsCount: 0,
        });

        failCount++;
      }
    }

    return {
      success: failCount === 0,
      total: records.length,
      successCount,
      failCount,
      results,
    };
  }
}

export const telemetryService = new TelemetryService();
