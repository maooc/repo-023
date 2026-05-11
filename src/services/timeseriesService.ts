import { TimeseriesConfig, TelemetryData } from '../types';

export interface TimeseriesQueryOptions {
  startTime?: Date;
  endTime?: Date;
  field?: string;
  limit?: number;
  offset?: number;
  aggregation?: 'mean' | 'sum' | 'min' | 'max' | 'count';
  groupBy?: string;
}

export interface TimeseriesDataPoint {
  timestamp: Date;
  deviceId: string;
  field: string;
  value: number;
  tags?: Record<string, string>;
}

export interface TimeseriesQueryResult {
  deviceId: string;
  field: string;
  points: TimeseriesDataPoint[];
  aggregation?: {
    type: string;
    value: number;
  };
}

export abstract class BaseTimeseriesClient {
  protected config: TimeseriesConfig;
  protected connected: boolean = false;

  constructor(config: TimeseriesConfig) {
    this.config = config;
  }

  abstract connect(): Promise<void>;
  abstract disconnect(): Promise<void>;
  abstract writeTelemetry(deviceId: string, telemetry: TelemetryData, timestamp?: Date): Promise<void>;
  abstract queryTelemetry(deviceId: string, options?: TimeseriesQueryOptions): Promise<TimeseriesQueryResult>;
  abstract writeBatch(deviceId: string, records: Array<TelemetryData & { timestamp?: Date }>): Promise<void>;

  isConnected(): boolean {
    return this.connected;
  }
}

export class InfluxDBClient extends BaseTimeseriesClient {
  private org: string;
  private bucket: string;

  constructor(config: TimeseriesConfig) {
    super(config);
    this.org = config.org || 'default';
    this.bucket = config.bucket || 'iot-telemetry';
  }

  async connect(): Promise<void> {
    console.log(`[InfluxDB] 连接到: ${this.config.url}`);
    console.log(`[InfluxDB] Org: ${this.org}, Bucket: ${this.bucket}`);
    this.connected = true;
    console.log('[InfluxDB] 连接成功');
  }

  async disconnect(): Promise<void> {
    console.log('[InfluxDB] 断开连接...');
    this.connected = false;
    console.log('[InfluxDB] 已断开连接');
  }

  async writeTelemetry(deviceId: string, telemetry: TelemetryData, timestamp?: Date): Promise<void> {
    if (!this.connected) {
      throw new Error('InfluxDB 客户端未连接');
    }

    const ts = timestamp || new Date();
    console.log(`[InfluxDB] 写入遥测数据: ${deviceId}`, {
      timestamp: ts,
      temperature: telemetry.temperature,
      humidity: telemetry.humidity,
      battery: telemetry.battery,
    });
  }

  async queryTelemetry(deviceId: string, options?: TimeseriesQueryOptions): Promise<TimeseriesQueryResult> {
    if (!this.connected) {
      throw new Error('InfluxDB 客户端未连接');
    }

    console.log(`[InfluxDB] 查询遥测数据: ${deviceId}`, options);

    return {
      deviceId,
      field: options?.field || 'temperature',
      points: [],
    };
  }

  async writeBatch(deviceId: string, records: Array<TelemetryData & { timestamp?: Date }>): Promise<void> {
    if (!this.connected) {
      throw new Error('InfluxDB 客户端未连接');
    }

    console.log(`[InfluxDB] 批量写入遥测数据: ${deviceId}, 共 ${records.length} 条`);

    for (const record of records) {
      await this.writeTelemetry(deviceId, record, record.timestamp);
    }
  }
}

export class TimescaleDBClient extends BaseTimeseriesClient {
  constructor(config: TimeseriesConfig) {
    super(config);
  }

  async connect(): Promise<void> {
    console.log(`[TimescaleDB] 连接到: ${this.config.url}`);
    this.connected = true;
    console.log('[TimescaleDB] 连接成功');
  }

  async disconnect(): Promise<void> {
    console.log('[TimescaleDB] 断开连接...');
    this.connected = false;
    console.log('[TimescaleDB] 已断开连接');
  }

  async writeTelemetry(deviceId: string, telemetry: TelemetryData, timestamp?: Date): Promise<void> {
    if (!this.connected) {
      throw new Error('TimescaleDB 客户端未连接');
    }

    const ts = timestamp || new Date();
    console.log(`[TimescaleDB] 写入遥测数据: ${deviceId}`, {
      timestamp: ts,
      temperature: telemetry.temperature,
      humidity: telemetry.humidity,
      battery: telemetry.battery,
    });
  }

  async queryTelemetry(deviceId: string, options?: TimeseriesQueryOptions): Promise<TimeseriesQueryResult> {
    if (!this.connected) {
      throw new Error('TimescaleDB 客户端未连接');
    }

    console.log(`[TimescaleDB] 查询遥测数据: ${deviceId}`, options);

    return {
      deviceId,
      field: options?.field || 'temperature',
      points: [],
    };
  }

  async writeBatch(deviceId: string, records: Array<TelemetryData & { timestamp?: Date }>): Promise<void> {
    if (!this.connected) {
      throw new Error('TimescaleDB 客户端未连接');
    }

    console.log(`[TimescaleDB] 批量写入遥测数据: ${deviceId}, 共 ${records.length} 条`);

    for (const record of records) {
      await this.writeTelemetry(deviceId, record, record.timestamp);
    }
  }
}

export class PrometheusClient extends BaseTimeseriesClient {
  constructor(config: TimeseriesConfig) {
    super(config);
  }

  async connect(): Promise<void> {
    console.log(`[Prometheus] 连接到: ${this.config.url}`);
    this.connected = true;
    console.log('[Prometheus] 连接成功');
  }

  async disconnect(): Promise<void> {
    console.log('[Prometheus] 断开连接...');
    this.connected = false;
    console.log('[Prometheus] 已断开连接');
  }

  async writeTelemetry(deviceId: string, telemetry: TelemetryData, timestamp?: Date): Promise<void> {
    if (!this.connected) {
      throw new Error('Prometheus 客户端未连接');
    }

    const ts = timestamp || new Date();
    console.log(`[Prometheus] 写入遥测数据: ${deviceId}`, {
      timestamp: ts,
      temperature: telemetry.temperature,
      humidity: telemetry.humidity,
      battery: telemetry.battery,
    });
  }

  async queryTelemetry(deviceId: string, options?: TimeseriesQueryOptions): Promise<TimeseriesQueryResult> {
    if (!this.connected) {
      throw new Error('Prometheus 客户端未连接');
    }

    console.log(`[Prometheus] 查询遥测数据: ${deviceId}`, options);

    return {
      deviceId,
      field: options?.field || 'temperature',
      points: [],
    };
  }

  async writeBatch(deviceId: string, records: Array<TelemetryData & { timestamp?: Date }>): Promise<void> {
    if (!this.connected) {
      throw new Error('Prometheus 客户端未连接');
    }

    console.log(`[Prometheus] 批量写入遥测数据: ${deviceId}, 共 ${records.length} 条`);

    for (const record of records) {
      await this.writeTelemetry(deviceId, record, record.timestamp);
    }
  }
}

export type TimeseriesClient = InfluxDBClient | TimescaleDBClient | PrometheusClient;

export function createTimeseriesClient(config: TimeseriesConfig): TimeseriesClient {
  switch (config.type) {
    case 'influxdb':
      return new InfluxDBClient(config);
    case 'timescaledb':
      return new TimescaleDBClient(config);
    case 'prometheus':
      return new PrometheusClient(config);
    default:
      throw new Error(`不支持的时序数据库类型: ${config.type}`);
  }
}

let timeseriesClient: TimeseriesClient | null = null;

export async function startTimeseriesService(config?: TimeseriesConfig): Promise<TimeseriesClient> {
  if (timeseriesClient) {
    return timeseriesClient;
  }

  const type = (process.env.TIMESERIES_TYPE as 'influxdb' | 'timescaledb' | 'prometheus') || 'influxdb';

  const defaultConfig: TimeseriesConfig = config || {
    type,
    url: process.env.TIMESERIES_URL || 'http://localhost:8086',
    org: process.env.TIMESERIES_ORG,
    bucket: process.env.TIMESERIES_BUCKET,
    token: process.env.TIMESERIES_TOKEN,
    username: process.env.TIMESERIES_USERNAME,
    password: process.env.TIMESERIES_PASSWORD,
  };

  timeseriesClient = createTimeseriesClient(defaultConfig);
  await timeseriesClient.connect();

  console.log(`[TimeseriesService] 时序存储服务已启动 (${type})`);
  return timeseriesClient;
}

export async function stopTimeseriesService(): Promise<void> {
  if (timeseriesClient) {
    await timeseriesClient.disconnect();
    timeseriesClient = null;
  }
}

export function getTimeseriesClient(): TimeseriesClient | null {
  return timeseriesClient;
}
