import { describe, beforeEach, afterEach, it, expect } from 'vitest';
import { DeviceStatus } from '../types';
import { clearDatabase, createTestDevice, createTelemetryRecord } from '../test/helpers';
import { deviceService } from './deviceService';

describe('DeviceService', () => {
  beforeEach(async () => {
    await clearDatabase();
  });

  describe('create', () => {
    it('应该成功创建设备', async () => {
      const device = await deviceService.create({
        deviceCode: 'NEW-DEV-001',
        name: '新设备',
        type: 'temperature_sensor',
      });

      expect(device).toBeDefined();
      expect(device.deviceCode).toBe('NEW-DEV-001');
      expect(device.name).toBe('新设备');
      expect(device.type).toBe('temperature_sensor');
      expect(device.status).toBe(DeviceStatus.ACTIVE);
      expect(device.lastReportedAt).toBeNull();
    });

    it('当设备编号已存在时应该抛出错误', async () => {
      await deviceService.create({
        deviceCode: 'DUPLICATE-001',
        name: '第一个设备',
        type: 'sensor',
      });

      await expect(
        deviceService.create({
          deviceCode: 'DUPLICATE-001',
          name: '第二个设备',
          type: 'sensor',
        })
      ).rejects.toThrow('设备编号 DUPLICATE-001 已存在');
    });
  });

  describe('findByDeviceCode', () => {
    it('应该通过设备编号找到设备', async () => {
      await createTestDevice({ deviceCode: 'FIND-001' });

      const device = await deviceService.findByDeviceCode('FIND-001');
      expect(device).toBeDefined();
      expect(device?.deviceCode).toBe('FIND-001');
    });

    it('当设备不存在时应该返回 null', async () => {
      const device = await deviceService.findByDeviceCode('NON-EXISTENT');
      expect(device).toBeNull();
    });
  });

  describe('findById', () => {
    it('应该通过 ID 找到设备', async () => {
      const created = await createTestDevice();
      const device = await deviceService.findById(created.id);
      expect(device).toBeDefined();
      expect(device?.id).toBe(created.id);
    });

    it('当 ID 不存在时应该返回 null', async () => {
      const device = await deviceService.findById('00000000-0000-0000-0000-000000000000');
      expect(device).toBeNull();
    });
  });

  describe('updateLastReportedAt', () => {
    it('应该更新设备的最后上报时间', async () => {
      const device = await createTestDevice();
      const reportTime = new Date('2024-01-15T10:30:00Z');

      const updated = await deviceService.updateLastReportedAt(device.id, reportTime);
      expect(updated.lastReportedAt).toBeDefined();
      expect(updated.lastReportedAt?.toISOString()).toBe(reportTime.toISOString());
    });
  });

  describe('disable', () => {
    it('应该禁用设备', async () => {
      const device = await createTestDevice({ status: DeviceStatus.ACTIVE });
      expect(device.status).toBe(DeviceStatus.ACTIVE);

      const disabled = await deviceService.disable(device.id);
      expect(disabled.status).toBe(DeviceStatus.DISABLED);
    });
  });

  describe('enable', () => {
    it('应该启用设备', async () => {
      const device = await createTestDevice({ status: DeviceStatus.DISABLED });
      expect(device.status).toBe(DeviceStatus.DISABLED);

      const enabled = await deviceService.enable(device.id);
      expect(enabled.status).toBe(DeviceStatus.ACTIVE);
    });
  });

  describe('getDeviceWithLastTelemetry', () => {
    it('应该获取设备状态及最近遥测数据', async () => {
      const device = await createTestDevice();
      const now = new Date();

      await createTelemetryRecord(device.id, {
        temperature: 22.5,
        humidity: 55,
        battery: 80,
        reportedAt: now,
      });

      const deviceStatus = await deviceService.getDeviceWithLastTelemetry(device.id);
      
      expect(deviceStatus).toBeDefined();
      expect(deviceStatus?.id).toBe(device.id);
      expect(deviceStatus?.lastTelemetry).toBeDefined();
      expect(deviceStatus?.lastTelemetry?.temperature).toBe(22.5);
      expect(deviceStatus?.lastTelemetry?.humidity).toBe(55);
      expect(deviceStatus?.lastTelemetry?.battery).toBe(80);
    });

    it('当设备不存在时应该返回 null', async () => {
      const deviceStatus = await deviceService.getDeviceWithLastTelemetry('00000000-0000-0000-0000-000000000000');
      expect(deviceStatus).toBeNull();
    });

    it('当没有遥测数据时 lastTelemetry 应该为 null', async () => {
      const device = await createTestDevice();
      const deviceStatus = await deviceService.getDeviceWithLastTelemetry(device.id);
      
      expect(deviceStatus).toBeDefined();
      expect(deviceStatus?.lastTelemetry).toBeNull();
    });
  });

  describe('list', () => {
    it('应该列出所有设备', async () => {
      await createTestDevice({ deviceCode: 'LIST-001' });
      await createTestDevice({ deviceCode: 'LIST-002' });
      await createTestDevice({ deviceCode: 'LIST-003' });

      const devices = await deviceService.list();
      expect(devices).toHaveLength(3);
      
      const codes = devices.map(d => d.deviceCode);
      expect(codes).toContain('LIST-001');
      expect(codes).toContain('LIST-002');
      expect(codes).toContain('LIST-003');
    });

    it('当没有设备时应该返回空数组', async () => {
      const devices = await deviceService.list();
      expect(devices).toHaveLength(0);
    });
  });
});