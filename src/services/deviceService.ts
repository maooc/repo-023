import { Device, PrismaClient } from '@prisma/client';
import prisma from '../lib/prisma';
import { CreateDeviceRequest, DeviceWithLastTelemetry, DeviceStatus } from '../types';

export class DeviceService {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = prisma;
  }

  async create(request: CreateDeviceRequest): Promise<Device> {
    const existingDevice = await this.prisma.device.findUnique({
      where: { deviceCode: request.deviceCode },
    });

    if (existingDevice) {
      throw new Error(`设备编号 ${request.deviceCode} 已存在`);
    }

    return this.prisma.device.create({
      data: {
        deviceCode: request.deviceCode,
        name: request.name,
        type: request.type,
        status: DeviceStatus.ACTIVE,
      },
    });
  }

  async findByDeviceCode(deviceCode: string): Promise<Device | null> {
    return this.prisma.device.findUnique({
      where: { deviceCode },
    });
  }

  async findById(id: string): Promise<Device | null> {
    return this.prisma.device.findUnique({
      where: { id },
    });
  }

  async updateLastReportedAt(deviceId: string, reportedAt: Date): Promise<Device> {
    return this.prisma.device.update({
      where: { id: deviceId },
      data: { lastReportedAt: reportedAt },
    });
  }

  async disable(deviceId: string): Promise<Device> {
    return this.prisma.device.update({
      where: { id: deviceId },
      data: { status: DeviceStatus.DISABLED },
    });
  }

  async enable(deviceId: string): Promise<Device> {
    return this.prisma.device.update({
      where: { id: deviceId },
      data: { status: DeviceStatus.ACTIVE },
    });
  }

  private parseJson(str: string | null): Record<string, unknown> | null {
    if (!str) return null;
    try {
      return JSON.parse(str);
    } catch {
      return null;
    }
  }

  async getDeviceWithLastTelemetry(deviceId: string): Promise<DeviceWithLastTelemetry | null> {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      include: {
        telemetryRecords: {
          orderBy: { reportedAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!device) {
      return null;
    }

    const lastTelemetry = device.telemetryRecords[0] || null;

    return {
      id: device.id,
      deviceCode: device.deviceCode,
      name: device.name,
      type: device.type,
      status: device.status as DeviceStatus,
      lastReportedAt: device.lastReportedAt,
      lastTelemetry: lastTelemetry ? {
        temperature: lastTelemetry.temperature,
        humidity: lastTelemetry.humidity,
        battery: lastTelemetry.battery,
        customAttributes: this.parseJson(lastTelemetry.customAttributes),
        reportedAt: lastTelemetry.reportedAt,
      } : null,
    };
  }

  async list(): Promise<Device[]> {
    return this.prisma.device.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }
}

export const deviceService = new DeviceService();