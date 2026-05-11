import { describe, beforeEach, afterEach, it, expect } from 'vitest';
import fastify, { FastifyInstance } from 'fastify';
import { AlertStatus } from '../types';
import { alertRoutes } from './alerts';
import { clearDatabase, createTestDevice, createTestRule, createTelemetryRecord, createTestAlert } from '../test/helpers';

describe('Alert Routes', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    await clearDatabase();
    app = fastify({ logger: false });
    app.register(alertRoutes, { prefix: '/api/alerts' });
  });

  afterEach(async () => {
    await app.close();
  });

  describe('GET /api/alerts', () => {
    it('应该返回 400 当查询参数包含未知字段', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts?unknownParam=value',
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
      expect(body.details).toBeDefined();
      expect(body.details.some((d: { code: string }) => d.code === 'unrecognized_keys')).toBe(true);
    });

    it('应该返回 400 当 status 参数不是有效值', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts?status=INVALID',
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当 deviceId 参数不是有效的 UUID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts?deviceId=invalid-uuid',
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当 ruleId 参数不是有效的 UUID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts?ruleId=invalid-uuid',
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当 triggeredAfter 参数不是有效的日期', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts?triggeredAfter=invalid-date',
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该默认只返回活动告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '活动告警',
        status: AlertStatus.ACTIVE,
      });
      await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '已解决告警',
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date(),
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/alerts',
      });

      expect(response.statusCode).toBe(200);
      const alerts = JSON.parse(response.body);
      expect(alerts).toHaveLength(1);
      expect(alerts[0].status).toBe(AlertStatus.ACTIVE);
    });

    it('应该允许显式查询所有状态的告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '活动告警',
        status: AlertStatus.ACTIVE,
      });
      await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '已解决告警',
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date(),
      });

      const activeResponse = await app.inject({
        method: 'GET',
        url: '/api/alerts?status=ACTIVE',
      });
      expect(activeResponse.statusCode).toBe(200);
      const activeAlerts = JSON.parse(activeResponse.body);
      expect(activeAlerts).toHaveLength(1);
      expect(activeAlerts[0].status).toBe(AlertStatus.ACTIVE);

      const resolvedResponse = await app.inject({
        method: 'GET',
        url: '/api/alerts?status=RESOLVED',
      });
      expect(resolvedResponse.statusCode).toBe(200);
      const resolvedAlerts = JSON.parse(resolvedResponse.body);
      expect(resolvedAlerts).toHaveLength(1);
      expect(resolvedAlerts[0].status).toBe(AlertStatus.RESOLVED);
    });
  });

  describe('POST /api/alerts/:alertId/resolve', () => {
    it('应该返回 400 当 alertId 不是有效的 UUID', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/alerts/invalid-uuid/resolve',
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当请求体包含未知字段', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      const response = await app.inject({
        method: 'POST',
        url: `/api/alerts/${alert.id}/resolve`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resolvedBy: '测试用户',
          unknownField: '不应该存在的字段',
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
      expect(body.details).toBeDefined();
      expect(body.details.some((d: { code: string }) => d.code === 'unrecognized_keys')).toBe(true);
    });

    it('应该返回 404 当告警不存在', async () => {
      const nonExistentId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'POST',
        url: `/api/alerts/${nonExistentId}/resolve`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resolvedBy: '测试用户',
        }),
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('告警不存在');
    });

    it('应该成功解决告警（不传请求体）', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      const response = await app.inject({
        method: 'POST',
        url: `/api/alerts/${alert.id}/resolve`,
      });

      expect(response.statusCode).toBe(200);
      const resolvedAlert = JSON.parse(response.body);
      expect(resolvedAlert.status).toBe(AlertStatus.RESOLVED);
      expect(resolvedAlert.resolvedAt).toBeDefined();
    });

    it('应该成功解决告警（空请求体 {}）', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      const response = await app.inject({
        method: 'POST',
        url: `/api/alerts/${alert.id}/resolve`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      expect(response.statusCode).toBe(200);
      const resolvedAlert = JSON.parse(response.body);
      expect(resolvedAlert.status).toBe(AlertStatus.RESOLVED);
      expect(resolvedAlert.resolvedAt).toBeDefined();
    });

    it('应该成功解决告警（带 resolvedBy 和 resolutionNote）', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });
      const alert = await createTestAlert(device.id, rule.id, telemetry.id, {
        message: '测试告警',
        status: AlertStatus.ACTIVE,
      });

      const response = await app.inject({
        method: 'POST',
        url: `/api/alerts/${alert.id}/resolve`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resolvedBy: '测试用户',
          resolutionNote: '已处理完成',
        }),
      });

      expect(response.statusCode).toBe(200);
      const resolvedAlert = JSON.parse(response.body);
      expect(resolvedAlert.status).toBe(AlertStatus.RESOLVED);
      expect(resolvedAlert.resolvedBy).toBe('测试用户');
      expect(resolvedAlert.resolutionNote).toBe('已处理完成');
    });
  });

  describe('POST /api/alerts/batch-resolve', () => {
    it('应该返回 400 当请求体包含未知字段', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/alerts/batch-resolve',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertIds: ['00000000-0000-0000-0000-000000000000'],
          unknownField: '不应该存在的字段',
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
      expect(body.details.some((d: { code: string }) => d.code === 'unrecognized_keys')).toBe(true);
    });

    it('应该返回 400 当 alertIds 不是数组', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/alerts/batch-resolve',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertIds: 'not-an-array',
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当 alertIds 为空数组', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/alerts/batch-resolve',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertIds: [],
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当 alertIds 包含无效的 UUID', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/alerts/batch-resolve',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertIds: ['invalid-uuid', '00000000-0000-0000-0000-000000000000'],
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });
  });
});
