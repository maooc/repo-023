import { describe, beforeEach, afterEach, it, expect } from 'vitest';
import fastify, { FastifyInstance } from 'fastify';
import { RuleField, RuleOperator } from '../types';
import { ruleRoutes } from './rules';
import { deviceRoutes } from './devices';
import { clearDatabase, createTestDevice, createTestRule } from '../test/helpers';

describe('Rule Routes - 去重时间窗口配置', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    await clearDatabase();
    app = fastify({ logger: false });
    app.register(deviceRoutes, { prefix: '/api/devices' });
    app.register(ruleRoutes, { prefix: '/api/rules' });
  });

  afterEach(async () => {
    await app.close();
  });

  describe('POST /api/rules/device/:deviceId - 创建规则', () => {
    it('应该成功创建规则并返回默认的 deduplicationWindowSeconds', async () => {
      const device = await createTestDevice();

      const response = await app.inject({
        method: 'POST',
        url: `/api/rules/device/${device.id}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '高温报警',
          field: RuleField.TEMPERATURE,
          operator: RuleOperator.GREATER_THAN,
          threshold: 40,
        }),
      });

      expect(response.statusCode).toBe(201);
      const rule = JSON.parse(response.body);
      expect(rule.deduplicationWindowSeconds).toBe(300);
    });

    it('应该成功创建规则并使用自定义的 deduplicationWindowSeconds', async () => {
      const device = await createTestDevice();

      const response = await app.inject({
        method: 'POST',
        url: `/api/rules/device/${device.id}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '高温报警',
          field: RuleField.TEMPERATURE,
          operator: RuleOperator.GREATER_THAN,
          threshold: 40,
          deduplicationWindowSeconds: 600,
        }),
      });

      expect(response.statusCode).toBe(201);
      const rule = JSON.parse(response.body);
      expect(rule.deduplicationWindowSeconds).toBe(600);
    });

    it('应该允许设置 deduplicationWindowSeconds 为 0（禁用时间窗口去重）', async () => {
      const device = await createTestDevice();

      const response = await app.inject({
        method: 'POST',
        url: `/api/rules/device/${device.id}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '高温报警',
          field: RuleField.TEMPERATURE,
          operator: RuleOperator.GREATER_THAN,
          threshold: 40,
          deduplicationWindowSeconds: 0,
        }),
      });

      expect(response.statusCode).toBe(201);
      const rule = JSON.parse(response.body);
      expect(rule.deduplicationWindowSeconds).toBe(0);
    });

    it('应该返回 400 当 deduplicationWindowSeconds 是负数', async () => {
      const device = await createTestDevice();

      const response = await app.inject({
        method: 'POST',
        url: `/api/rules/device/${device.id}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '高温报警',
          field: RuleField.TEMPERATURE,
          operator: RuleOperator.GREATER_THAN,
          threshold: 40,
          deduplicationWindowSeconds: -1,
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 400 当 deduplicationWindowSeconds 不是整数', async () => {
      const device = await createTestDevice();

      const response = await app.inject({
        method: 'POST',
        url: `/api/rules/device/${device.id}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '高温报警',
          field: RuleField.TEMPERATURE,
          operator: RuleOperator.GREATER_THAN,
          threshold: 40,
          deduplicationWindowSeconds: 100.5,
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });
  });

  describe('PUT /api/rules/:ruleId - 更新规则', () => {
    it('应该成功更新 deduplicationWindowSeconds', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });

      const response = await app.inject({
        method: 'PUT',
        url: `/api/rules/${rule.id}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deduplicationWindowSeconds: 600,
        }),
      });

      expect(response.statusCode).toBe(200);
      const updatedRule = JSON.parse(response.body);
      expect(updatedRule.deduplicationWindowSeconds).toBe(600);
    });

    it('应该成功将 deduplicationWindowSeconds 设置为 null', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });

      const response = await app.inject({
        method: 'PUT',
        url: `/api/rules/${rule.id}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deduplicationWindowSeconds: null,
        }),
      });

      expect(response.statusCode).toBe(200);
      const updatedRule = JSON.parse(response.body);
      expect(updatedRule.deduplicationWindowSeconds).toBeNull();
    });

    it('应该允许同时更新多个字段', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        enabled: true,
        deduplicationWindowSeconds: 300,
      });

      const response = await app.inject({
        method: 'PUT',
        url: `/api/rules/${rule.id}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          threshold: 50,
          enabled: false,
          deduplicationWindowSeconds: 600,
        }),
      });

      expect(response.statusCode).toBe(200);
      const updatedRule = JSON.parse(response.body);
      expect(updatedRule.threshold).toBe(50);
      expect(updatedRule.enabled).toBe(false);
      expect(updatedRule.deduplicationWindowSeconds).toBe(600);
    });

    it('应该返回 400 当 deduplicationWindowSeconds 是负数', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        deduplicationWindowSeconds: 300,
      });

      const response = await app.inject({
        method: 'PUT',
        url: `/api/rules/${rule.id}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deduplicationWindowSeconds: -100,
        }),
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('验证失败');
    });

    it('应该返回 404 当规则不存在', async () => {
      const nonExistentId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'PUT',
        url: `/api/rules/${nonExistentId}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deduplicationWindowSeconds: 600,
        }),
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('规则不存在');
    });
  });

  describe('GET /api/rules/device/:deviceId - 获取规则列表', () => {
    it('应该返回包含 deduplicationWindowSeconds 的规则列表', async () => {
      const device = await createTestDevice();

      await createTestRule(device.id, {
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
        deduplicationWindowSeconds: 600,
      });

      const response = await app.inject({
        method: 'GET',
        url: `/api/rules/device/${device.id}`,
      });

      expect(response.statusCode).toBe(200);
      const rules = JSON.parse(response.body);
      expect(rules).toHaveLength(2);

      const temperatureRule = rules.find((r: { name: string }) => r.name === '高温报警');
      const batteryRule = rules.find((r: { name: string }) => r.name === '低电量报警');

      expect(temperatureRule.deduplicationWindowSeconds).toBe(300);
      expect(batteryRule.deduplicationWindowSeconds).toBe(600);
    });
  });
});
