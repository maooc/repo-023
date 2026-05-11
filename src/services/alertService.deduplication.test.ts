import { describe, beforeEach, it, expect } from 'vitest';
import {
  AlertStatus,
  DeduplicationResultType,
  RuleField,
  RuleOperator,
} from '../types';
import {
  clearDatabase,
  createTestDevice,
  createTestRule,
  createTelemetryRecord,
  createTestAlert,
  prisma,
} from '../test/helpers';
import { alertService } from './alertService';

describe('AlertService - 去重功能', () => {
  beforeEach(async () => {
    await clearDatabase();
  });

  describe('checkDeduplication', () => {
    it('当没有活动告警且时间窗口内没有已解决告警时，应该返回不进行去重', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id, {
        deduplicationWindowSeconds: 300,
      });

      const result = await alertService.checkDeduplication(
        device.id,
        rule.id,
        300
      );

      expect(result.shouldDeduplicate).toBe(false);
      expect(result.resultType).toBe(DeduplicationResultType.NEW_ALERT);
    });

    it('当存在活动告警时，应该返回进行去重（DEDUPLICATED_ACTIVE）', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id, {
        deduplicationWindowSeconds: 300,
      });
      const telemetry = await createTelemetryRecord(device.id, { temperature: 45 });

      await createTestAlert(device.id, rule.id, telemetry.id, {
        status: AlertStatus.ACTIVE,
      });

      const result = await alertService.checkDeduplication(
        device.id,
        rule.id,
        300
      );

      expect(result.shouldDeduplicate).toBe(true);
      expect(result.resultType).toBe(DeduplicationResultType.DEDUPLICATED_ACTIVE);
      expect(result.existingAlertId).toBeDefined();
    });

    it('当时间窗口内存在已解决告警时，应该返回进行去重（DEDUPLICATED_WINDOW）', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id, {
        deduplicationWindowSeconds: 300,
      });
      const telemetry = await createTelemetryRecord(device.id, { temperature: 45 });

      await createTestAlert(device.id, rule.id, telemetry.id, {
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date(),
        lastOccurredAt: new Date(Date.now() - 60 * 1000),
      });

      const result = await alertService.checkDeduplication(
        device.id,
        rule.id,
        300
      );

      expect(result.shouldDeduplicate).toBe(true);
      expect(result.resultType).toBe(DeduplicationResultType.DEDUPLICATED_WINDOW);
      expect(result.existingAlertId).toBeDefined();
    });

    it('当已解决告警超出时间窗口时，应该返回不进行去重', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id, {
        deduplicationWindowSeconds: 60,
      });
      const telemetry = await createTelemetryRecord(device.id, { temperature: 45 });

      await createTestAlert(device.id, rule.id, telemetry.id, {
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date(),
        lastOccurredAt: new Date(Date.now() - 120 * 1000),
      });

      const result = await alertService.checkDeduplication(
        device.id,
        rule.id,
        60
      );

      expect(result.shouldDeduplicate).toBe(false);
      expect(result.resultType).toBe(DeduplicationResultType.NEW_ALERT);
    });

    it('当去重时间窗口为 0 时，应该忽略已解决的告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id, {
        deduplicationWindowSeconds: 0,
      });
      const telemetry = await createTelemetryRecord(device.id, { temperature: 45 });

      await createTestAlert(device.id, rule.id, telemetry.id, {
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date(),
        lastOccurredAt: new Date(Date.now() - 10 * 1000),
      });

      const result = await alertService.checkDeduplication(
        device.id,
        rule.id,
        0
      );

      expect(result.shouldDeduplicate).toBe(false);
      expect(result.resultType).toBe(DeduplicationResultType.NEW_ALERT);
    });
  });

  describe('createAlertWithDeduplication', () => {
    it('当没有命中去重时，应该创建新告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });
      const telemetry = await createTelemetryRecord(device.id, { temperature: 45 });

      const match = {
        ruleId: rule.id,
        ruleName: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        actualValue: 45,
        message: '温度 异常: 45 大于 40',
      };

      const result = await alertService.createAlertWithDeduplication(
        device.id,
        telemetry.id,
        match,
        300
      );

      expect(result.isNew).toBe(true);
      expect(result.resultType).toBe(DeduplicationResultType.NEW_ALERT);
      expect(result.occurrenceCount).toBe(1);

      const alert = await alertService.getAlertById(result.alertId);
      expect(alert).toBeDefined();
      expect(alert?.status).toBe(AlertStatus.ACTIVE);
      expect(alert?.occurrenceCount).toBe(1);
    });

    it('当存在活动告警时，应该更新现有告警的 occurrenceCount 和 lastOccurredAt', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });
      const telemetry1 = await createTelemetryRecord(device.id, { temperature: 45 });

      const existingAlert = await createTestAlert(device.id, rule.id, telemetry1.id, {
        status: AlertStatus.ACTIVE,
        occurrenceCount: 1,
      });

      const telemetry2 = await createTelemetryRecord(device.id, { temperature: 46 });
      const match = {
        ruleId: rule.id,
        ruleName: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        actualValue: 46,
        message: '温度 异常: 46 大于 40',
      };

      const result = await alertService.createAlertWithDeduplication(
        device.id,
        telemetry2.id,
        match,
        300
      );

      expect(result.isNew).toBe(false);
      expect(result.resultType).toBe(DeduplicationResultType.DEDUPLICATED_ACTIVE);
      expect(result.alertId).toBe(existingAlert.id);
      expect(result.occurrenceCount).toBe(2);

      const updatedAlert = await alertService.getAlertById(result.alertId);
      expect(updatedAlert?.occurrenceCount).toBe(2);
      expect(updatedAlert?.lastOccurredAt.getTime()).toBeGreaterThan(
        existingAlert.lastOccurredAt.getTime()
      );
    });

    it('当时间窗口内存在已解决告警时，应该更新现有告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });
      const telemetry1 = await createTelemetryRecord(device.id, { temperature: 45 });

      const existingAlert = await createTestAlert(device.id, rule.id, telemetry1.id, {
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date(),
        lastOccurredAt: new Date(Date.now() - 60 * 1000),
        occurrenceCount: 3,
      });

      const telemetry2 = await createTelemetryRecord(device.id, { temperature: 46 });
      const match = {
        ruleId: rule.id,
        ruleName: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        actualValue: 46,
        message: '温度 异常: 46 大于 40',
      };

      const result = await alertService.createAlertWithDeduplication(
        device.id,
        telemetry2.id,
        match,
        300
      );

      expect(result.isNew).toBe(false);
      expect(result.resultType).toBe(DeduplicationResultType.DEDUPLICATED_WINDOW);
      expect(result.alertId).toBe(existingAlert.id);
      expect(result.occurrenceCount).toBe(4);
    });
  });

  describe('createAlertsWithDeduplication', () => {
    it('当多个规则命中时，应该正确处理每个规则的去重', async () => {
      const device = await createTestDevice();

      const rule1 = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });

      const rule2 = await createTestRule(device.id, {
        name: '低电量报警',
        field: RuleField.BATTERY,
        operator: RuleOperator.LESS_THAN,
        threshold: 20,
        deduplicationWindowSeconds: 300,
      });

      const telemetry = await createTelemetryRecord(device.id, {
        temperature: 45,
        battery: 15,
      });

      const matches = [
        {
          ruleId: rule1.id,
          ruleName: '高温报警',
          field: RuleField.TEMPERATURE,
          operator: RuleOperator.GREATER_THAN,
          threshold: 40,
          actualValue: 45,
          message: '温度 异常: 45 大于 40',
        },
        {
          ruleId: rule2.id,
          ruleName: '低电量报警',
          field: RuleField.BATTERY,
          operator: RuleOperator.LESS_THAN,
          threshold: 20,
          actualValue: 15,
          message: '电量 异常: 15 小于 20',
        },
      ];

      const result = await alertService.createAlertsWithDeduplication(
        device.id,
        telemetry.id,
        matches,
        300
      );

      expect(result.success).toBe(true);
      expect(result.totalMatches).toBe(2);
      expect(result.newAlertsCount).toBe(2);
      expect(result.deduplicatedCount).toBe(0);
      expect(result.results).toHaveLength(2);
    });

    it('当部分规则命中去重时，应该正确统计', async () => {
      const device = await createTestDevice();

      const rule1 = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });

      const rule2 = await createTestRule(device.id, {
        name: '低电量报警',
        field: RuleField.BATTERY,
        operator: RuleOperator.LESS_THAN,
        threshold: 20,
        deduplicationWindowSeconds: 300,
      });

      const telemetry1 = await createTelemetryRecord(device.id, {
        temperature: 45,
        battery: 15,
      });

      await createTestAlert(device.id, rule1.id, telemetry1.id, {
        status: AlertStatus.ACTIVE,
      });

      const telemetry2 = await createTelemetryRecord(device.id, {
        temperature: 46,
        battery: 10,
      });

      const matches = [
        {
          ruleId: rule1.id,
          ruleName: '高温报警',
          field: RuleField.TEMPERATURE,
          operator: RuleOperator.GREATER_THAN,
          threshold: 40,
          actualValue: 46,
          message: '温度 异常: 46 大于 40',
        },
        {
          ruleId: rule2.id,
          ruleName: '低电量报警',
          field: RuleField.BATTERY,
          operator: RuleOperator.LESS_THAN,
          threshold: 20,
          actualValue: 10,
          message: '电量 异常: 10 小于 20',
        },
      ];

      const result = await alertService.createAlertsWithDeduplication(
        device.id,
        telemetry2.id,
        matches,
        300
      );

      expect(result.success).toBe(true);
      expect(result.totalMatches).toBe(2);
      expect(result.newAlertsCount).toBe(1);
      expect(result.deduplicatedCount).toBe(1);
      expect(result.results).toHaveLength(2);

      const rule1Result = result.results.find((r) =>
        result.results.some((res) => res.resultType === DeduplicationResultType.DEDUPLICATED_ACTIVE)
      );
      expect(rule1Result).toBeDefined();
    });
  });
});
