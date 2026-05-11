import { describe, beforeEach, afterEach, it, expect } from 'vitest';
import fastify, { FastifyInstance } from 'fastify';
import { RuleField, RuleOperator, AlertStatus, DeduplicationResultType } from '../types';
import { telemetryRoutes } from './telemetry';
import { ruleRoutes } from './rules';
import { deviceRoutes } from './devices';
import { clearDatabase, createTestDevice, createTestRule, createTelemetryRecord, createTestAlert } from '../test/helpers';
import { prisma } from '../test/helpers';

describe('Telemetry Routes - 去重功能', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    await clearDatabase();
    app = fastify({ logger: false });
    app.register(deviceRoutes, { prefix: '/api/devices' });
    app.register(ruleRoutes, { prefix: '/api/rules' });
    app.register(telemetryRoutes, { prefix: '/api/telemetry' });
  });

  afterEach(async () => {
    await app.close();
  });

  describe('POST /api/telemetry - 遥测上报去重', () => {
    it('当没有活动告警时，应该创建新告警并返回 NEW_ALERT', async () => {
      const device = await createTestDevice({ deviceCode: 'ROUTE-DEDUP-001' });

      await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'ROUTE-DEDUP-001',
          temperature: 45,
        }),
      });

      expect(response.statusCode).toBe(201);
      const result = JSON.parse(response.body);

      expect(result.success).toBe(true);
      expect(result.ruleMatches).toHaveLength(1);
      expect(result.alertsCount).toBe(1);
      expect(result.newAlertsCount).toBe(1);
      expect(result.deduplicatedCount).toBe(0);
      expect(result.alertResults).toHaveLength(1);
      expect(result.alertResults[0].isNew).toBe(true);
      expect(result.alertResults[0].resultType).toBe(DeduplicationResultType.NEW_ALERT);
      expect(result.alertResults[0].occurrenceCount).toBe(1);
    });

    it('当存在活动告警时，应该命中去重并返回 DEDUPLICATED_ACTIVE', async () => {
      const device = await createTestDevice({ deviceCode: 'ROUTE-DEDUP-002' });

      const rule = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });

      await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'ROUTE-DEDUP-002',
          temperature: 45,
        }),
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'ROUTE-DEDUP-002',
          temperature: 46,
        }),
      });

      expect(response.statusCode).toBe(201);
      const result = JSON.parse(response.body);

      expect(result.success).toBe(true);
      expect(result.ruleMatches).toHaveLength(1);
      expect(result.alertsCount).toBe(0);
      expect(result.newAlertsCount).toBe(0);
      expect(result.deduplicatedCount).toBe(1);
      expect(result.alertResults).toHaveLength(1);
      expect(result.alertResults[0].isNew).toBe(false);
      expect(result.alertResults[0].resultType).toBe(DeduplicationResultType.DEDUPLICATED_ACTIVE);
      expect(result.alertResults[0].occurrenceCount).toBe(2);
    });

    it('当时间窗口内存在已解决告警时，应该命中去重并返回 DEDUPLICATED_WINDOW', async () => {
      const device = await createTestDevice({ deviceCode: 'ROUTE-DEDUP-003' });

      const rule = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });

      const telemetry1 = await createTelemetryRecord(device.id, { temperature: 45 });

      await createTestAlert(device.id, rule.id, telemetry1.id, {
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date(),
        lastOccurredAt: new Date(Date.now() - 60 * 1000),
        occurrenceCount: 1,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'ROUTE-DEDUP-003',
          temperature: 46,
        }),
      });

      expect(response.statusCode).toBe(201);
      const result = JSON.parse(response.body);

      expect(result.success).toBe(true);
      expect(result.ruleMatches).toHaveLength(1);
      expect(result.alertsCount).toBe(0);
      expect(result.newAlertsCount).toBe(0);
      expect(result.deduplicatedCount).toBe(1);
      expect(result.alertResults).toHaveLength(1);
      expect(result.alertResults[0].isNew).toBe(false);
      expect(result.alertResults[0].resultType).toBe(DeduplicationResultType.DEDUPLICATED_WINDOW);
      expect(result.alertResults[0].occurrenceCount).toBe(2);
    });

    it('当已解决告警超出时间窗口时，应该创建新告警', async () => {
      const device = await createTestDevice({ deviceCode: 'ROUTE-DEDUP-004' });

      const rule = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 60,
      });

      const telemetry1 = await createTelemetryRecord(device.id, { temperature: 45 });

      await createTestAlert(device.id, rule.id, telemetry1.id, {
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date(),
        lastOccurredAt: new Date(Date.now() - 120 * 1000),
        occurrenceCount: 1,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'ROUTE-DEDUP-004',
          temperature: 46,
        }),
      });

      expect(response.statusCode).toBe(201);
      const result = JSON.parse(response.body);

      expect(result.success).toBe(true);
      expect(result.ruleMatches).toHaveLength(1);
      expect(result.alertsCount).toBe(1);
      expect(result.newAlertsCount).toBe(1);
      expect(result.deduplicatedCount).toBe(0);
      expect(result.alertResults).toHaveLength(1);
      expect(result.alertResults[0].isNew).toBe(true);
      expect(result.alertResults[0].resultType).toBe(DeduplicationResultType.NEW_ALERT);
    });

    it('当去重窗口为 0 时，应该忽略已解决告警并创建新告警', async () => {
      const device = await createTestDevice({ deviceCode: 'ROUTE-DEDUP-005' });

      await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 0,
      });

      const response1 = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'ROUTE-DEDUP-005',
          temperature: 45,
        }),
      });

      const result1 = JSON.parse(response1.body);
      const alertId = result1.alertResults[0].alertId;

      const activeAlerts = await prisma.deviceAlert.findMany({
        where: { deviceId: device.id, status: AlertStatus.ACTIVE },
      });
      await prisma.deviceAlert.update({
        where: { id: activeAlerts[0].id },
        data: { status: AlertStatus.RESOLVED, resolvedAt: new Date() },
      });

      const response2 = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'ROUTE-DEDUP-005',
          temperature: 46,
        }),
      });

      expect(response2.statusCode).toBe(201);
      const result2 = JSON.parse(response2.body);

      expect(result2.newAlertsCount).toBe(1);
      expect(result2.deduplicatedCount).toBe(0);
      expect(result2.alertResults[0].isNew).toBe(true);
    });

    it('当多个规则命中时，应该正确处理每个规则的去重', async () => {
      const device = await createTestDevice({ deviceCode: 'ROUTE-DEDUP-006' });

      const rule1 = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });

      await createTestRule(device.id, {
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

      const response = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'ROUTE-DEDUP-006',
          temperature: 46,
          battery: 10,
        }),
      });

      expect(response.statusCode).toBe(201);
      const result = JSON.parse(response.body);

      expect(result.ruleMatches).toHaveLength(2);
      expect(result.newAlertsCount).toBe(1);
      expect(result.deduplicatedCount).toBe(1);
      expect(result.alertResults).toHaveLength(2);

      const deduplicatedResult = result.alertResults.find((r: { isNew: boolean }) => !r.isNew);
      const newResult = result.alertResults.find((r: { isNew: boolean }) => r.isNew);

      expect(deduplicatedResult).toBeDefined();
      expect(deduplicatedResult.resultType).toBe(DeduplicationResultType.DEDUPLICATED_ACTIVE);
      expect(newResult).toBeDefined();
      expect(newResult.resultType).toBe(DeduplicationResultType.NEW_ALERT);
    });

    it('alertsCount 应该与 newAlertsCount 保持一致（兼容旧接口）', async () => {
      const device = await createTestDevice({ deviceCode: 'ROUTE-DEDUP-007' });

      await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });

      const response1 = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'ROUTE-DEDUP-007',
          temperature: 45,
        }),
      });

      const result1 = JSON.parse(response1.body);
      expect(result1.alertsCount).toBe(result1.newAlertsCount);
      expect(result1.alertsCount).toBe(1);

      const response2 = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode: 'ROUTE-DEDUP-007',
          temperature: 46,
        }),
      });

      const result2 = JSON.parse(response2.body);
      expect(result2.alertsCount).toBe(result2.newAlertsCount);
      expect(result2.alertsCount).toBe(0);
    });
  });
});
