import { describe, beforeEach, afterEach, it, expect } from 'vitest';
import { AlertStatus } from '../types';
import { clearDatabase, createTestDevice, createTestRule, createTelemetryRecord, createTestAlert } from '../test/helpers';
import { alertService } from './alertService';

describe('AlertService', () => {
  beforeEach(async () => {
    await clearDatabase();
  });

  describe('getAlerts', () => {
    it('应该能查询所有告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      await createTestAlert(device.id, rule.id, telemetry.id, { message: '告警1' });
      await createTestAlert(device.id, rule.id, telemetry.id, { message: '告警2' });

      const alerts = await alertService.getAlerts({});
      expect(alerts).toHaveLength(2);
    });

    it('应该能按状态过滤告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      await createTestAlert(device.id, rule.id, telemetry.id, { 
        message: '活动告警', 
        status: AlertStatus.ACTIVE 
      });
      await createTestAlert(device.id, rule.id, telemetry.id, { 
        message: '已解决告警', 
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date()
      });

      const activeAlerts = await alertService.getAlerts({ status: AlertStatus.ACTIVE });
      expect(activeAlerts).toHaveLength(1);
      expect(activeAlerts[0].status).toBe(AlertStatus.ACTIVE);

      const resolvedAlerts = await alertService.getAlerts({ status: AlertStatus.RESOLVED });
      expect(resolvedAlerts).toHaveLength(1);
      expect(resolvedAlerts[0].status).toBe(AlertStatus.RESOLVED);
    });

    it('应该能按设备ID过滤告警', async () => {
      const device1 = await createTestDevice({ deviceCode: 'DEV-001' });
      const device2 = await createTestDevice({ deviceCode: 'DEV-002' });
      const rule1 = await createTestRule(device1.id);
      const rule2 = await createTestRule(device2.id);
      const telemetry1 = await createTelemetryRecord(device1.id, { temperature: 25 });
      const telemetry2 = await createTelemetryRecord(device2.id, { temperature: 30 });

      await createTestAlert(device1.id, rule1.id, telemetry1.id, { message: '设备1告警' });
      await createTestAlert(device2.id, rule2.id, telemetry2.id, { message: '设备2告警' });

      const device1Alerts = await alertService.getAlerts({ deviceId: device1.id });
      expect(device1Alerts).toHaveLength(1);
      expect(device1Alerts[0].deviceId).toBe(device1.id);

      const device2Alerts = await alertService.getAlerts({ deviceId: device2.id });
      expect(device2Alerts).toHaveLength(1);
      expect(device2Alerts[0].deviceId).toBe(device2.id);
    });

    it('应该能按规则ID过滤告警', async () => {
      const device = await createTestDevice();
      const rule1 = await createTestRule(device.id, { name: '规则1', threshold: 40 });
      const rule2 = await createTestRule(device.id, { name: '规则2', threshold: 50 });
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      await createTestAlert(device.id, rule1.id, telemetry.id, { message: '规则1告警' });
      await createTestAlert(device.id, rule2.id, telemetry.id, { message: '规则2告警' });

      const rule1Alerts = await alertService.getAlerts({ ruleId: rule1.id });
      expect(rule1Alerts).toHaveLength(1);
      expect(rule1Alerts[0].ruleId).toBe(rule1.id);

      const rule2Alerts = await alertService.getAlerts({ ruleId: rule2.id });
      expect(rule2Alerts).toHaveLength(1);
      expect(rule2Alerts[0].ruleId).toBe(rule2.id);
    });

    it('应该能按触发时间范围过滤告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      await createTestAlert(device.id, rule.id, telemetry.id, { 
        message: '昨天的告警', 
        triggeredAt: yesterday 
      });
      await createTestAlert(device.id, rule.id, telemetry.id, { 
        message: '今天的告警', 
        triggeredAt: now 
      });

      const recentAlerts = await alertService.getAlerts({ 
        triggeredAfter: new Date(now.getTime() - 12 * 60 * 60 * 1000) 
      });
      expect(recentAlerts).toHaveLength(1);
      expect(recentAlerts[0].message).toBe('今天的告警');

      const oldAlerts = await alertService.getAlerts({ 
        triggeredBefore: new Date(now.getTime() - 12 * 60 * 60 * 1000) 
      });
      expect(oldAlerts).toHaveLength(1);
      expect(oldAlerts[0].message).toBe('昨天的告警');
    });

    it('应该能按解决时间范围过滤告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

      await createTestAlert(device.id, rule.id, telemetry.id, { 
        message: '昨天解决的告警', 
        status: AlertStatus.RESOLVED,
        resolvedAt: yesterday
      });
      await createTestAlert(device.id, rule.id, telemetry.id, { 
        message: '今天解决的告警', 
        status: AlertStatus.RESOLVED,
        resolvedAt: now
      });

      const recentlyResolved = await alertService.getAlerts({ 
        resolvedAfter: new Date(now.getTime() - 12 * 60 * 60 * 1000) 
      });
      expect(recentlyResolved).toHaveLength(1);
      expect(recentlyResolved[0].message).toBe('今天解决的告警');
    });

    it('应该能组合多个过滤条件', async () => {
      const device1 = await createTestDevice({ deviceCode: 'DEV-001' });
      const device2 = await createTestDevice({ deviceCode: 'DEV-002' });
      const rule1 = await createTestRule(device1.id, { name: '规则1', threshold: 40 });
      const rule2 = await createTestRule(device2.id, { name: '规则2', threshold: 50 });
      const telemetry1 = await createTelemetryRecord(device1.id, { temperature: 25 });
      const telemetry2 = await createTelemetryRecord(device2.id, { temperature: 30 });

      await createTestAlert(device1.id, rule1.id, telemetry1.id, { 
        message: '设备1活动告警', 
        status: AlertStatus.ACTIVE 
      });
      await createTestAlert(device1.id, rule1.id, telemetry1.id, { 
        message: '设备1已解决告警', 
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date()
      });
      await createTestAlert(device2.id, rule2.id, telemetry2.id, { 
        message: '设备2活动告警', 
        status: AlertStatus.ACTIVE 
      });

      const filteredAlerts = await alertService.getAlerts({ 
        deviceId: device1.id, 
        status: AlertStatus.ACTIVE 
      });
      expect(filteredAlerts).toHaveLength(1);
      expect(filteredAlerts[0].message).toBe('设备1活动告警');
      expect(filteredAlerts[0].deviceId).toBe(device1.id);
      expect(filteredAlerts[0].status).toBe(AlertStatus.ACTIVE);
    });
  });

  describe('resolveAlerts', () => {
    it('应该能批量解决多个告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      const alert1 = await createTestAlert(device.id, rule.id, telemetry.id, { message: '告警1' });
      const alert2 = await createTestAlert(device.id, rule.id, telemetry.id, { message: '告警2' });
      const alert3 = await createTestAlert(device.id, rule.id, telemetry.id, { message: '告警3' });

      const result = await alertService.resolveAlerts(
        [alert1.id, alert2.id, alert3.id],
        {
          resolvedBy: '测试用户',
          resolutionNote: '批量解决测试'
        }
      );

      expect(result.success).toBe(true);
      expect(result.resolvedCount).toBe(3);
      expect(result.failedCount).toBe(0);
      expect(result.resolvedIds).toContain(alert1.id);
      expect(result.resolvedIds).toContain(alert2.id);
      expect(result.resolvedIds).toContain(alert3.id);

      const resolvedAlert1 = await alertService.getAlertById(alert1.id);
      expect(resolvedAlert1?.status).toBe(AlertStatus.RESOLVED);
      expect(resolvedAlert1?.resolvedBy).toBe('测试用户');
      expect(resolvedAlert1?.resolutionNote).toBe('批量解决测试');
    });

    it('应该能处理部分失败的情况', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      const alert1 = await createTestAlert(device.id, rule.id, telemetry.id, { message: '告警1' });
      const nonExistentId = '00000000-0000-0000-0000-000000000000';

      const result = await alertService.resolveAlerts(
        [alert1.id, nonExistentId],
        {
          resolvedBy: '测试用户'
        }
      );

      expect(result.success).toBe(false);
      expect(result.resolvedCount).toBe(1);
      expect(result.failedCount).toBe(1);
      expect(result.resolvedIds).toContain(alert1.id);
      expect(result.failedIds).toContain(nonExistentId);
    });

    it('应该能跳过已经解决的告警', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      const activeAlert = await createTestAlert(device.id, rule.id, telemetry.id, { 
        message: '活动告警',
        status: AlertStatus.ACTIVE
      });
      const alreadyResolvedAlert = await createTestAlert(device.id, rule.id, telemetry.id, { 
        message: '已解决告警',
        status: AlertStatus.RESOLVED,
        resolvedAt: new Date(),
        resolvedBy: '之前的解决人',
        resolutionNote: '之前的解决备注'
      });

      const result = await alertService.resolveAlerts(
        [activeAlert.id, alreadyResolvedAlert.id],
        {
          resolvedBy: '新的解决人',
          resolutionNote: '新的解决备注'
        }
      );

      expect(result.success).toBe(true);
      expect(result.resolvedCount).toBe(2);

      const resolvedActiveAlert = await alertService.getAlertById(activeAlert.id);
      expect(resolvedActiveAlert?.status).toBe(AlertStatus.RESOLVED);
      expect(resolvedActiveAlert?.resolvedBy).toBe('新的解决人');
      expect(resolvedActiveAlert?.resolutionNote).toBe('新的解决备注');

      const stillResolvedAlert = await alertService.getAlertById(alreadyResolvedAlert.id);
      expect(stillResolvedAlert?.status).toBe(AlertStatus.RESOLVED);
      expect(stillResolvedAlert?.resolvedBy).toBe('之前的解决人');
      expect(stillResolvedAlert?.resolutionNote).toBe('之前的解决备注');
    });

    it('应该能解决空的resolvedBy和resolutionNote', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      const result = await alertService.resolveAlerts([alert.id]);

      expect(result.success).toBe(true);
      expect(result.resolvedCount).toBe(1);

      const resolvedAlert = await alertService.getAlertById(alert.id);
      expect(resolvedAlert?.status).toBe(AlertStatus.RESOLVED);
      expect(resolvedAlert?.resolvedAt).toBeDefined();
      expect(resolvedAlert?.resolvedBy).toBeNull();
      expect(resolvedAlert?.resolutionNote).toBeNull();
    });
  });

  describe('resolveAlert 兼容性测试', () => {
    it('应该保持单条解决接口的兼容性', async () => {
      const device = await createTestDevice();
      const rule = await createTestRule(device.id);
      const telemetry = await createTelemetryRecord(device.id, { temperature: 25 });

      const alert = await createTestAlert(device.id, rule.id, telemetry.id, { message: '测试告警' });

      const resolvedAlert = await alertService.resolveAlert(
        alert.id,
        {
          resolvedBy: '单条解决用户',
          resolutionNote: '单条解决备注'
        }
      );

      expect(resolvedAlert.status).toBe(AlertStatus.RESOLVED);
      expect(resolvedAlert.resolvedBy).toBe('单条解决用户');
      expect(resolvedAlert.resolutionNote).toBe('单条解决备注');
    });
  });
});
