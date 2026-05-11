import { describe, beforeEach, afterEach, it, expect } from 'vitest';
import { DeviceStatus, RuleField, RuleOperator, AlertStatus } from '../types';
import { clearDatabase, createTestDevice, createTestRule, prisma } from '../test/helpers';
import { telemetryService } from './telemetryService';
import { deviceService } from './deviceService';
import { alertService } from './alertService';

describe('TelemetryService', () => {
  beforeEach(async () => {
    await clearDatabase();
  });

  describe('processTelemetry', () => {
    it('应该成功上报遥测数据并更新设备最后上报时间', async () => {
      const device = await createTestDevice();
      const beforeReportTime = new Date();

      const result = await telemetryService.processTelemetry(device.deviceCode, {
        temperature: 25.5,
        humidity: 60,
        battery: 85,
        customAttributes: { location: 'room-1' },
      });

      expect(result.telemetryRecord).toBeDefined();
      expect(result.telemetryRecord.temperature).toBe(25.5);
      expect(result.telemetryRecord.humidity).toBe(60);
      expect(result.telemetryRecord.battery).toBe(85);
      expect(result.telemetryRecord.customAttributes).toBe(JSON.stringify({ location: 'room-1' }));
      expect(result.ruleMatches).toHaveLength(0);
      expect(result.alertsCount).toBe(0);

      const updatedDevice = await deviceService.findById(device.id);
      expect(updatedDevice?.lastReportedAt).toBeDefined();
      expect(updatedDevice?.lastReportedAt?.getTime()).toBeGreaterThanOrEqual(beforeReportTime.getTime());
    });

    it('当设备不存在时应该抛出错误', async () => {
      await expect(
        telemetryService.processTelemetry('NON-EXISTENT', { temperature: 25 })
      ).rejects.toThrow('设备 NON-EXISTENT 不存在');
    });

    it('当设备被禁用时应该抛出错误', async () => {
      const device = await createTestDevice({ 
        deviceCode: 'DISABLED-001',
        status: DeviceStatus.DISABLED 
      });

      await expect(
        telemetryService.processTelemetry('DISABLED-001', { temperature: 25 })
      ).rejects.toThrow('设备 DISABLED-001 已被禁用，无法上报数据');
    });

    it('当遥测数据命中规则时应该生成告警', async () => {
      const device = await createTestDevice({ deviceCode: 'ALERT-001' });
      
      await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        enabled: true,
      });

      const result = await telemetryService.processTelemetry('ALERT-001', {
        temperature: 45.5,
        humidity: 50,
      });

      expect(result.ruleMatches).toHaveLength(1);
      expect(result.ruleMatches[0].ruleName).toBe('高温报警');
      expect(result.ruleMatches[0].actualValue).toBe(45.5);
      expect(result.alertsCount).toBe(1);

      const alerts = await alertService.getAlertsByDeviceId(device.id, AlertStatus.ACTIVE);
      expect(alerts).toHaveLength(1);
      expect(alerts[0].message).toContain('温度 异常');
      expect(alerts[0].message).toContain('45.5 大于 40');
    });

    it('当遥测数据命中多个规则时应该生成多个告警', async () => {
      const device = await createTestDevice({ deviceCode: 'MULTI-ALERT-001' });
      
      await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        enabled: true,
      });

      await createTestRule(device.id, {
        name: '低电量报警',
        field: RuleField.BATTERY,
        operator: RuleOperator.LESS_THAN,
        threshold: 20,
        enabled: true,
      });

      const result = await telemetryService.processTelemetry('MULTI-ALERT-001', {
        temperature: 45,
        battery: 15,
      });

      expect(result.ruleMatches).toHaveLength(2);
      expect(result.alertsCount).toBe(2);

      const alertNames = result.ruleMatches.map(r => r.ruleName);
      expect(alertNames).toContain('高温报警');
      expect(alertNames).toContain('低电量报警');
    });

    it('当规则被禁用时不应该触发告警', async () => {
      const device = await createTestDevice({ deviceCode: 'DISABLED-RULE-001' });
      
      await createTestRule(device.id, {
        name: '高温报警',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN,
        threshold: 40,
        enabled: false,
      });

      const result = await telemetryService.processTelemetry('DISABLED-RULE-001', {
        temperature: 45,
      });

      expect(result.ruleMatches).toHaveLength(0);
      expect(result.alertsCount).toBe(0);
    });

    it('支持所有比较操作符 - 大于等于', async () => {
      const device = await createTestDevice();

      await createTestRule(device.id, {
        name: '温度大于等于',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.GREATER_THAN_OR_EQUAL,
        threshold: 30,
        enabled: true,
      });

      const result = await telemetryService.processTelemetry(device.deviceCode, {
        temperature: 30,
      });
      expect(result.ruleMatches).toHaveLength(1);
    });

    it('支持所有比较操作符 - 小于等于', async () => {
      const device = await createTestDevice();
      
      await createTestRule(device.id, {
        name: '温度小于等于',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.LESS_THAN_OR_EQUAL,
        threshold: 20,
        enabled: true,
      });

      const result = await telemetryService.processTelemetry(device.deviceCode, {
        temperature: 20,
      });
      expect(result.ruleMatches).toHaveLength(1);
    });

    it('支持所有比较操作符 - 等于', async () => {
      const device = await createTestDevice();
      
      await createTestRule(device.id, {
        name: '温度等于',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.EQUAL,
        threshold: 25,
        enabled: true,
      });

      const result = await telemetryService.processTelemetry(device.deviceCode, {
        temperature: 25,
      });
      expect(result.ruleMatches).toHaveLength(1);
    });

    it('支持所有比较操作符 - 不等于', async () => {
      const device = await createTestDevice();
      
      await createTestRule(device.id, {
        name: '温度不等于',
        field: RuleField.TEMPERATURE,
        operator: RuleOperator.NOT_EQUAL,
        threshold: 25,
        enabled: true,
      });

      const result = await telemetryService.processTelemetry(device.deviceCode, {
        temperature: 30,
      });
      expect(result.ruleMatches).toHaveLength(1);
    });
  });

  describe('getTelemetryHistory', () => {
    it('应该正确获取遥测历史记录', async () => {
      const device = await createTestDevice();

      for (let i = 0; i < 5; i++) {
        await telemetryService.processTelemetry(device.deviceCode, {
          temperature: 20 + i,
        });
      }

      const history = await telemetryService.getTelemetryHistory(device.id, { limit: 10 });
      expect(history).toHaveLength(5);
      expect(history[0].temperature).toBe(24);
      expect(history[4].temperature).toBe(20);
    });

    it('应该支持分页和时间范围过滤', async () => {
      const device = await createTestDevice();
      const now = new Date();

      for (let i = 0; i < 10; i++) {
        const reportTime = new Date(now.getTime() - (10 - i) * 60000);
        await prisma.telemetryRecord.create({
          data: {
            deviceId: device.id,
            temperature: 20 + i,
            reportedAt: reportTime,
          },
        });
      }

      const page1 = await telemetryService.getTelemetryHistory(device.id, { limit: 3, offset: 0 });
      expect(page1).toHaveLength(3);
      expect(page1[0].temperature).toBe(29);

      const page2 = await telemetryService.getTelemetryHistory(device.id, { limit: 3, offset: 3 });
      expect(page2).toHaveLength(3);
      expect(page2[0].temperature).toBe(26);
    });
  });

  describe('getLatestTelemetry', () => {
    it('应该获取最新的遥测数据', async () => {
      const device = await createTestDevice({ deviceCode: 'LATEST-001' });

      await telemetryService.processTelemetry('LATEST-001', { temperature: 20 });
      await telemetryService.processTelemetry('LATEST-001', { temperature: 25 });
      await telemetryService.processTelemetry('LATEST-001', { temperature: 30 });

      const latest = await telemetryService.getLatestTelemetry(device.id);
      expect(latest).toBeDefined();
      expect(latest?.temperature).toBe(30);
    });

    it('当没有遥测数据时应该返回 null', async () => {
      const device = await createTestDevice({ deviceCode: 'NO-DATA-001' });
      const latest = await telemetryService.getLatestTelemetry(device.id);
      expect(latest).toBeNull();
    });
  });
});