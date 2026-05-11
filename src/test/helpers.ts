import prisma from '../lib/prisma';
import { DeviceStatus, RuleField, RuleOperator, AlertStatus } from '../types';

export async function clearDatabase(): Promise<void> {
  const deviceAlerts = await prisma.deviceAlert.findMany({});
  for (const alert of deviceAlerts) {
    try {
      await prisma.deviceAlert.delete({ where: { id: alert.id } });
    } catch (e) {
      // 忽略已被删除的记录
    }
  }

  const deviceRules = await prisma.deviceRule.findMany({});
  for (const rule of deviceRules) {
    try {
      await prisma.deviceRule.delete({ where: { id: rule.id } });
    } catch (e) {
      // 忽略已被删除的记录
    }
  }

  const telemetryRecords = await prisma.telemetryRecord.findMany({});
  for (const record of telemetryRecords) {
    try {
      await prisma.telemetryRecord.delete({ where: { id: record.id } });
    } catch (e) {
      // 忽略已被删除的记录
    }
  }

  const devices = await prisma.device.findMany({});
  for (const device of devices) {
    try {
      await prisma.device.delete({ where: { id: device.id } });
    } catch (e) {
      // 忽略已被删除的记录
    }
  }
}

let deviceCounter = 0;

export async function createTestDevice(overrides?: Partial<{
  deviceCode: string;
  name: string;
  type: string;
  status: DeviceStatus;
}>): Promise<{ id: string; deviceCode: string; name: string; type: string; status: string }> {
  deviceCounter++;
  const device = await prisma.device.create({
    data: {
      deviceCode: overrides?.deviceCode || `TEST-${Date.now()}-${deviceCounter}`,
      name: overrides?.name || '测试设备',
      type: overrides?.type || 'sensor',
      status: overrides?.status || DeviceStatus.ACTIVE,
    },
  });
  return device;
}

export async function createTestRule(
  deviceId: string,
  overrides?: Partial<{
    name: string;
    field: RuleField;
    operator: RuleOperator;
    threshold: number;
    enabled: boolean;
    deduplicationWindowSeconds: number;
  }>
): Promise<{ id: string; deviceId: string; name: string; field: string; operator: string; threshold: number; enabled: boolean; deduplicationWindowSeconds: number | null }> {
  const rule = await prisma.deviceRule.create({
    data: {
      deviceId,
      name: overrides?.name || '测试规则',
      field: overrides?.field || RuleField.TEMPERATURE,
      operator: overrides?.operator || RuleOperator.GREATER_THAN,
      threshold: overrides?.threshold ?? 40,
      enabled: overrides?.enabled ?? true,
      deduplicationWindowSeconds: overrides?.deduplicationWindowSeconds ?? 300,
    },
  });
  return rule;
}

export async function createTelemetryRecord(
  deviceId: string,
  data: {
    temperature?: number;
    humidity?: number;
    battery?: number;
    customAttributes?: Record<string, unknown>;
    reportedAt?: Date;
  }
): Promise<{ id: string; deviceId: string; temperature: number | null; humidity: number | null; battery: number | null; customAttributes: string | null; reportedAt: Date }> {
  const record = await prisma.telemetryRecord.create({
    data: {
      deviceId,
      temperature: data.temperature ?? null,
      humidity: data.humidity ?? null,
      battery: data.battery ?? null,
      customAttributes: data.customAttributes ? JSON.stringify(data.customAttributes) : '{}',
      reportedAt: data.reportedAt || new Date(),
    },
  });
  return record;
}

export async function createTestAlert(
  deviceId: string,
  ruleId: string,
  telemetryRecordId: string,
  overrides?: Partial<{
    message: string;
    status: AlertStatus;
    triggeredAt: Date;
    lastOccurredAt: Date;
    occurrenceCount: number;
    resolvedAt: Date | null;
    resolvedBy: string | null;
    resolutionNote: string | null;
  }>
): Promise<{
  id: string;
  deviceId: string;
  ruleId: string;
  telemetryRecordId: string;
  message: string;
  status: string;
  triggeredAt: Date;
  lastOccurredAt: Date;
  occurrenceCount: number;
  resolvedAt: Date | null;
  resolvedBy: string | null;
  resolutionNote: string | null;
}> {
  const now = new Date();
  const alert = await prisma.deviceAlert.create({
    data: {
      deviceId,
      ruleId,
      telemetryRecordId,
      message: overrides?.message || '测试告警',
      status: overrides?.status || AlertStatus.ACTIVE,
      triggeredAt: overrides?.triggeredAt || now,
      lastOccurredAt: overrides?.lastOccurredAt || now,
      occurrenceCount: overrides?.occurrenceCount ?? 1,
      resolvedAt: overrides?.resolvedAt || null,
      resolvedBy: overrides?.resolvedBy || null,
      resolutionNote: overrides?.resolutionNote || null,
    },
  });
  return alert;
}

export { prisma };