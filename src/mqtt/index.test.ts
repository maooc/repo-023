import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { MQTTClient, createMQTTClient, parseMQTTTopics, startMQTTService, stopMQTTService, getMQTTStatus } from './index';
import { telemetryService } from '../services/telemetryService';
import { 
  MQTTConfig, 
  MQTTFullConfig, 
  DeviceCodeSource, 
  MQTTErrorType,
  TelemetryData
} from '../types';

vi.mock('../services/telemetryService', () => ({
  telemetryService: {
    processTelemetry: vi.fn(),
  },
}));

describe('parseMQTTTopics', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('正常配置场景', () => {
    it('应该解析正确的 MQTT_TOPICS', () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry,sensors/#';
      
      const result = parseMQTTTopics();
      
      expect(result.topics).toEqual(['devices/+/telemetry', 'sensors/#']);
      expect(result.errors).toHaveLength(0);
    });

    it('应该默认使用 PAYLOAD 模式', () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';
      
      const result = parseMQTTTopics();
      
      expect(result.deviceCodeSource).toBe(DeviceCodeSource.PAYLOAD);
      expect(result.deviceCodeField).toBe('deviceCode');
    });

    it('应该支持 TOPIC 模式', () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'TOPIC';
      process.env.MQTT_TOPIC_PATTERN = 'devices/+/telemetry';
      
      const result = parseMQTTTopics();
      
      expect(result.deviceCodeSource).toBe(DeviceCodeSource.TOPIC);
      expect(result.topicPattern).toBe('devices/+/telemetry');
    });

    it('应该支持自定义设备码字段', () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';
      process.env.MQTT_DEVICE_CODE_FIELD = 'sensorId';
      
      const result = parseMQTTTopics();
      
      expect(result.deviceCodeField).toBe('sensorId');
    });

    it('应该支持配置 allowBatchMessages', () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';
      process.env.MQTT_ALLOW_BATCH_MESSAGES = 'false';
      
      const result = parseMQTTTopics();
      
      expect(result.allowBatchMessages).toBe(false);
    });

    it('应该支持配置 validateMessageFormat', () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';
      process.env.MQTT_VALIDATE_MESSAGE_FORMAT = 'false';
      
      const result = parseMQTTTopics();
      
      expect(result.validateMessageFormat).toBe(false);
    });

    it('应该不区分大小写解析 MQTT_DEVICE_CODE_SOURCE', () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'topic';
      process.env.MQTT_TOPIC_PATTERN = 'devices/+/telemetry';
      
      const result = parseMQTTTopics();
      
      expect(result.deviceCodeSource).toBe(DeviceCodeSource.TOPIC);
    });
  });

  describe('MQTT_TOPICS 为空或未设置', () => {
    it('应该检测 MQTT_TOPICS 未设置', () => {
      delete process.env.MQTT_TOPICS;
      
      const result = parseMQTTTopics();
      
      expect(result.topics).toHaveLength(0);
      expect(result.errors).toContain('MQTT_TOPICS 环境变量为空或未设置');
    });

    it('应该检测 MQTT_TOPICS 为空字符串', () => {
      process.env.MQTT_TOPICS = '';
      
      const result = parseMQTTTopics();
      
      expect(result.topics).toHaveLength(0);
      expect(result.errors).toContain('MQTT_TOPICS 环境变量为空或未设置');
    });

    it('应该检测 MQTT_TOPICS 只有空格', () => {
      process.env.MQTT_TOPICS = '   ';
      
      const result = parseMQTTTopics();
      
      expect(result.topics).toHaveLength(0);
      expect(result.errors).toContain('MQTT_TOPICS 环境变量为空或未设置');
    });

    it('应该检测 MQTT_TOPICS 解析后为空', () => {
      process.env.MQTT_TOPICS = ',,,';
      
      const result = parseMQTTTopics();
      
      expect(result.topics).toHaveLength(0);
      expect(result.errors).toContain('MQTT_TOPICS 解析后为空列表');
    });
  });

  describe('MQTT_TOPICS 格式异常', () => {
    it('应该检测无效的主题格式 - 包含 //', () => {
      process.env.MQTT_TOPICS = 'devices//telemetry';
      
      const result = parseMQTTTopics();
      
      expect(result.errors.some(e => e.includes('无效的 MQTT 主题格式'))).toBe(true);
    });

    it('应该检测无效的主题格式 - # 不在最后', () => {
      process.env.MQTT_TOPICS = 'devices/#/telemetry';
      
      const result = parseMQTTTopics();
      
      expect(result.errors.some(e => e.includes('无效的 MQTT 主题格式'))).toBe(true);
    });

    it('应该检测无效的主题格式 - + 在 # 之后', () => {
      process.env.MQTT_TOPICS = 'devices/#/+';
      
      const result = parseMQTTTopics();
      
      expect(result.errors.some(e => e.includes('无效的 MQTT 主题格式'))).toBe(true);
    });

    it('应该忽略主题前后的空格', () => {
      process.env.MQTT_TOPICS = '  devices/+/telemetry  ,  sensors/#  ';
      
      const result = parseMQTTTopics();
      
      expect(result.topics).toEqual(['devices/+/telemetry', 'sensors/#']);
      expect(result.errors).toHaveLength(0);
    });

    it('应该部分有效的主题 - 混合有效和无效', () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry,invalid//topic,sensors/#';
      
      const result = parseMQTTTopics();
      
      expect(result.topics).toEqual(['devices/+/telemetry', 'sensors/#']);
      expect(result.errors.some(e => e.includes('无效的 MQTT 主题格式'))).toBe(true);
    });
  });

  describe('TOPIC 模式特殊处理', () => {
    it('应该在 TOPIC 模式下使用第一个主题作为 topicPattern', () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry,sensors/#';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'TOPIC';
      
      const result = parseMQTTTopics();
      
      expect(result.topicPattern).toBe('devices/+/telemetry');
    });

    it('应该检测 TOPIC 模式下缺少有效的 MQTT_TOPICS 和 MQTT_TOPIC_PATTERN', () => {
      process.env.MQTT_TOPICS = '';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'TOPIC';
      
      const result = parseMQTTTopics();
      
      expect(result.errors).toContain('当 deviceCodeSource 为 TOPIC 时，必须提供有效的 MQTT_TOPIC_PATTERN 或有效的 MQTT_TOPICS');
    });

    it('应该使用显式设置的 MQTT_TOPIC_PATTERN', () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry,sensors/#';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'TOPIC';
      process.env.MQTT_TOPIC_PATTERN = 'sensors/+';
      
      const result = parseMQTTTopics();
      
      expect(result.topicPattern).toBe('sensors/+');
    });

    it('应该检测无效的 MQTT_TOPIC_PATTERN 格式', () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'TOPIC';
      process.env.MQTT_TOPIC_PATTERN = 'invalid//pattern';
      
      const result = parseMQTTTopics();
      
      expect(result.errors.some(e => e.includes('无效的 MQTT_TOPIC_PATTERN 格式'))).toBe(true);
    });
  });

  describe('无效的 MQTT_DEVICE_CODE_SOURCE', () => {
    it('应该检测无效的 MQTT_DEVICE_CODE_SOURCE 值', () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'INVALID';
      
      const result = parseMQTTTopics();
      
      expect(result.deviceCodeSource).toBe(DeviceCodeSource.PAYLOAD);
      expect(result.errors.some(e => e.includes('无效的 MQTT_DEVICE_CODE_SOURCE 值'))).toBe(true);
    });
  });
});

describe('MQTTClient', () => {
  describe('配置验证', () => {
    it('应该验证有效的订阅配置', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      const result = client.validateSubscriptionConfig();
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('应该检测空的主题列表', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: [],
      };
      const client = new MQTTClient(config);
      const result = client.validateSubscriptionConfig();
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('订阅主题列表为空');
    });

    it('应该检测无效的 MQTT 主题格式', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['invalid//#topic'],
      };
      const client = new MQTTClient(config);
      const result = client.validateSubscriptionConfig();
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('无效的 MQTT 主题格式'))).toBe(true);
    });

    it('应该验证 TOPIC 模式下的配置', () => {
      const fullConfig: MQTTFullConfig = {
        connection: {
          brokerUrl: 'mqtt://localhost:1883',
        },
        subscription: {
          topics: ['devices/+/telemetry'],
        },
        message: {
          deviceCodeSource: DeviceCodeSource.TOPIC,
          topicPattern: 'devices/+/telemetry',
          allowBatchMessages: true,
          validateMessageFormat: true,
        },
      };
      const client = new MQTTClient(fullConfig);
      const result = client.validateSubscriptionConfig();
      expect(result.valid).toBe(true);
    });

    it('应该检测 TOPIC 模式下缺少 topicPattern', () => {
      const fullConfig: MQTTFullConfig = {
        connection: {
          brokerUrl: 'mqtt://localhost:1883',
        },
        subscription: {
          topics: ['devices/+/telemetry'],
        },
        message: {
          deviceCodeSource: DeviceCodeSource.TOPIC,
          allowBatchMessages: true,
          validateMessageFormat: true,
        },
      };
      const client = new MQTTClient(fullConfig);
      const result = client.validateSubscriptionConfig();
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('当 deviceCodeSource 为 TOPIC 时，必须提供 topicPattern');
    });
  });

  describe('设备码解析', () => {
    describe('从 Topic 解析', () => {
      it('应该从主题中正确解析设备码', () => {
        const fullConfig: MQTTFullConfig = {
          connection: {
            brokerUrl: 'mqtt://localhost:1883',
          },
          subscription: {
            topics: ['devices/+/telemetry'],
          },
          message: {
            deviceCodeSource: DeviceCodeSource.TOPIC,
            topicPattern: 'devices/+/telemetry',
            allowBatchMessages: true,
            validateMessageFormat: true,
          },
        };
        const client = new MQTTClient(fullConfig);
        const deviceCode = client.parseDeviceCodeFromTopic('devices/TEMP-SENSOR-001/telemetry');
        expect(deviceCode).toBe('TEMP-SENSOR-001');
      });

      it('应该处理不匹配的主题', () => {
        const fullConfig: MQTTFullConfig = {
          connection: {
            brokerUrl: 'mqtt://localhost:1883',
          },
          subscription: {
            topics: ['devices/+/telemetry'],
          },
          message: {
            deviceCodeSource: DeviceCodeSource.TOPIC,
            topicPattern: 'devices/+/telemetry',
            allowBatchMessages: true,
            validateMessageFormat: true,
          },
        };
        const client = new MQTTClient(fullConfig);
        const deviceCode = client.parseDeviceCodeFromTopic('other/topic');
        expect(deviceCode).toBeNull();
      });
    });

    describe('从 Payload 解析', () => {
      it('应该从 payload 中正确解析设备码', () => {
        const fullConfig: MQTTFullConfig = {
          connection: {
            brokerUrl: 'mqtt://localhost:1883',
          },
          subscription: {
            topics: ['devices/+/telemetry'],
          },
          message: {
            deviceCodeSource: DeviceCodeSource.PAYLOAD,
            deviceCodeField: 'deviceCode',
            allowBatchMessages: true,
            validateMessageFormat: true,
          },
        };
        const client = new MQTTClient(fullConfig);
        const deviceCode = client.parseDeviceCodeFromPayload({
          deviceCode: 'TEMP-SENSOR-001',
          temperature: 25.5,
        });
        expect(deviceCode).toBe('TEMP-SENSOR-001');
      });

      it('应该处理自定义的设备码字段名', () => {
        const fullConfig: MQTTFullConfig = {
          connection: {
            brokerUrl: 'mqtt://localhost:1883',
          },
          subscription: {
            topics: ['devices/+/telemetry'],
          },
          message: {
            deviceCodeSource: DeviceCodeSource.PAYLOAD,
            deviceCodeField: 'sensorId',
            allowBatchMessages: true,
            validateMessageFormat: true,
          },
        };
        const client = new MQTTClient(fullConfig);
        const deviceCode = client.parseDeviceCodeFromPayload({
          sensorId: 'TEMP-SENSOR-001',
          temperature: 25.5,
        });
        expect(deviceCode).toBe('TEMP-SENSOR-001');
      });

      it('应该返回 null 当设备码不存在时', () => {
        const fullConfig: MQTTFullConfig = {
          connection: {
            brokerUrl: 'mqtt://localhost:1883',
          },
          subscription: {
            topics: ['devices/+/telemetry'],
          },
          message: {
            deviceCodeSource: DeviceCodeSource.PAYLOAD,
            deviceCodeField: 'deviceCode',
            allowBatchMessages: true,
            validateMessageFormat: true,
          },
        };
        const client = new MQTTClient(fullConfig);
        const deviceCode = client.parseDeviceCodeFromPayload({
          temperature: 25.5,
        });
        expect(deviceCode).toBeNull();
      });
    });
  });

  describe('消息格式验证', () => {
    it('应该验证有效的遥测消息', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      
      const result = client.validateTelemetryMessage({
        temperature: 25.5,
        humidity: 60,
        battery: 85,
        customAttributes: { location: 'room-1' },
        reportedAt: '2026-04-29T10:00:00.000Z',
      });
      
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('应该验证只有一个字段的消息', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      
      const result = client.validateTelemetryMessage({
        temperature: 25.5,
      });
      
      expect(result.valid).toBe(true);
    });

    it('应该检测缺少遥测字段的消息', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      
      const result = client.validateTelemetryMessage({
        deviceCode: 'TEMP-SENSOR-001',
      });
      
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('必须至少包含一个遥测字段'))).toBe(true);
    });

    it('应该检测无效的字段类型', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      
      const result = client.validateTelemetryMessage({
        temperature: 'not-a-number',
        humidity: 60,
      });
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('temperature 必须是数字类型');
    });

    it('应该检测无效的日期格式', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      
      const result = client.validateTelemetryMessage({
        temperature: 25.5,
        reportedAt: 'invalid-date',
      });
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('reportedAt 不是有效的日期格式');
    });
  });

  describe('消息解析', () => {
    it('应该解析单条消息', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      
      const result = client.parseMQTTMessage({
        deviceCode: 'TEMP-SENSOR-001',
        temperature: 25.5,
      });
      
      expect(result).not.toBeNull();
      expect(result?.type).toBe('single');
      expect(result?.deviceCode).toBe('TEMP-SENSOR-001');
      expect(result?.messages).toHaveLength(1);
    });

    it('应该解析数组格式的批量消息', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      
      const result = client.parseMQTTMessage([
        { deviceCode: 'TEMP-SENSOR-001', temperature: 25.5 },
        { deviceCode: 'TEMP-SENSOR-001', temperature: 26.2 },
      ]);
      
      expect(result).not.toBeNull();
      expect(result?.type).toBe('array');
      expect(result?.messages).toHaveLength(2);
    });

    it('应该解析 records 字段格式的批量消息', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      
      const result = client.parseMQTTMessage({
        deviceCode: 'TEMP-SENSOR-001',
        records: [
          { temperature: 25.5, reportedAt: '2026-04-29T10:00:00.000Z' },
          { temperature: 26.2, reportedAt: '2026-04-29T10:05:00.000Z' },
        ],
      });
      
      expect(result).not.toBeNull();
      expect(result?.type).toBe('batch');
      expect(result?.deviceCode).toBe('TEMP-SENSOR-001');
      expect(result?.messages).toHaveLength(2);
    });

    it('应该返回 null 对于 null 或 undefined', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      
      expect(client.parseMQTTMessage(null)).toBeNull();
      expect(client.parseMQTTMessage(undefined)).toBeNull();
    });
  });

  describe('服务状态跟踪', () => {
    it('应该初始化正确的状态', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      const status = client.getStatus();
      
      expect(status.connected).toBe(false);
      expect(status.subscriptions).toHaveLength(0);
      expect(status.messagesReceived).toBe(0);
      expect(status.messagesProcessed).toBe(0);
      expect(status.messagesFailed).toBe(0);
    });

    it('应该在连接后更新状态', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      await client.connect();
      
      const status = client.getStatus();
      expect(status.connected).toBe(true);
      expect(status.subscriptions).toContain('devices/+/telemetry');
      expect(status.connectionTime).toBeDefined();
    });

    it('应该在断开连接后更新状态', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      await client.connect();
      await client.disconnect();
      
      const status = client.getStatus();
      expect(status.connected).toBe(false);
    });
  });

  describe('createMQTTClient 工厂函数', () => {
    it('应该创建 MQTTClient 实例', () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = createMQTTClient(config);
      expect(client).toBeInstanceOf(MQTTClient);
    });
  });

  describe('连接和订阅', () => {
    it('应该成功连接并订阅主题', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        clientId: 'test-client',
        topics: ['devices/+/telemetry', 'sensors/#'],
      };
      const client = new MQTTClient(config);
      
      let connectCalled = false;
      client.on('connect', () => {
        connectCalled = true;
      });
      
      await client.connect();
      
      expect(connectCalled).toBe(true);
      expect(client.isConnected()).toBe(true);
      expect(client.getSubscriptions()).toContain('devices/+/telemetry');
      expect(client.getSubscriptions()).toContain('sensors/#');
    });

    it('应该处理配置验证失败', async () => {
      const fullConfig: MQTTFullConfig = {
        connection: {
          brokerUrl: 'mqtt://localhost:1883',
        },
        subscription: {
          topics: [],
        },
        message: {
          deviceCodeSource: DeviceCodeSource.PAYLOAD,
          deviceCodeField: 'deviceCode',
          allowBatchMessages: true,
          validateMessageFormat: true,
        },
      };
      const client = new MQTTClient(fullConfig);
      
      await expect(client.connect()).rejects.toThrow('MQTT 配置验证失败');
    });

    it('应该取消订阅主题', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      await client.connect();
      
      expect(client.getSubscriptions()).toContain('devices/+/telemetry');
      
      await client.unsubscribe('devices/+/telemetry');
      expect(client.getSubscriptions()).not.toContain('devices/+/telemetry');
    });

    it('应该触发断开连接事件', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      
      let disconnectCalled = false;
      client.on('disconnect', () => {
        disconnectCalled = true;
      });
      
      await client.connect();
      await client.disconnect();
      
      expect(disconnectCalled).toBe(true);
      expect(client.isConnected()).toBe(false);
    });
  });

  describe('发布消息', () => {
    it('应该发布消息并触发事件', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      
      let receivedTopic: string | undefined;
      let receivedMessage: unknown;
      client.on('message', (topic, message) => {
        receivedTopic = topic;
        receivedMessage = message;
      });
      
      await client.connect();
      
      const testMessage = { temperature: 25.5 };
      await client.publish('devices/TEMP-SENSOR-001/telemetry', testMessage);
      
      expect(receivedTopic).toBe('devices/TEMP-SENSOR-001/telemetry');
      expect(receivedMessage).toEqual(testMessage);
    });

    it('应该在未连接时抛出错误', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };
      const client = new MQTTClient(config);
      
      await expect(
        client.publish('devices/TEMP-SENSOR-001/telemetry', {})
      ).rejects.toThrow('MQTT 客户端未连接');
    });
  });
});

describe('handleTelemetryMessage - 真实入口测试', () => {
  beforeEach(() => {
    vi.mocked(telemetryService).processTelemetry.mockReset();
  });

  describe('TOPIC 模式 - 从 Topic 解析 deviceCode', () => {
    it('应该从 Topic 解析 deviceCode 并处理消息', async () => {
      const fullConfig: MQTTFullConfig = {
        connection: {
          brokerUrl: 'mqtt://localhost:1883',
        },
        subscription: {
          topics: ['devices/+/telemetry'],
        },
        message: {
          deviceCodeSource: DeviceCodeSource.TOPIC,
          topicPattern: 'devices/+/telemetry',
          allowBatchMessages: true,
          validateMessageFormat: true,
        },
      };
      
      vi.mocked(telemetryService).processTelemetry.mockResolvedValue({
        telemetryRecord: { id: 'test-id' },
        ruleMatches: [],
        alertsCount: 0,
      });

      const client = new MQTTClient(fullConfig);
      await client.connect();

      const statusBefore = client.getStatus();
      expect(statusBefore.messagesReceived).toBe(0);

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify({
          temperature: 25.5,
          humidity: 60,
        })
      );

      const statusAfter = client.getStatus();
      expect(statusAfter.messagesReceived).toBe(1);

      await vi.waitFor(() => {
        expect(vi.mocked(telemetryService).processTelemetry).toHaveBeenCalledWith(
          'TEMP-SENSOR-001',
          expect.objectContaining({
            temperature: 25.5,
            humidity: 60,
          })
        );
      });
    });

    it('应该在 Topic 无法解析 deviceCode 时记录错误', async () => {
      const fullConfig: MQTTFullConfig = {
        connection: {
          brokerUrl: 'mqtt://localhost:1883',
        },
        subscription: {
          topics: ['devices/+/telemetry'],
        },
        message: {
          deviceCodeSource: DeviceCodeSource.TOPIC,
          topicPattern: 'devices/+/telemetry',
          allowBatchMessages: true,
          validateMessageFormat: true,
        },
      };

      const client = new MQTTClient(fullConfig);
      await client.connect();

      client.handleTelemetryMessage(
        'invalid-topic',
        JSON.stringify({
          temperature: 25.5,
        })
      );

      const status = client.getStatus();
      expect(status.messagesReceived).toBe(1);
      expect(status.messagesFailed).toBe(1);

      const lastError = client.getLastError();
      expect(lastError).not.toBeNull();
      expect(lastError?.type).toBe(MQTTErrorType.MESSAGE_FORMAT_ERROR);
      expect(lastError?.message).toContain('无法从 topic 解析 deviceCode');
    });

    it('应该支持多级通配符 #', async () => {
      const fullConfig: MQTTFullConfig = {
        connection: {
          brokerUrl: 'mqtt://localhost:1883',
        },
        subscription: {
          topics: ['devices/#'],
        },
        message: {
          deviceCodeSource: DeviceCodeSource.TOPIC,
          topicPattern: 'devices/#',
          allowBatchMessages: true,
          validateMessageFormat: true,
        },
      };

      vi.mocked(telemetryService).processTelemetry.mockResolvedValue({
        telemetryRecord: { id: 'test-id' },
        ruleMatches: [],
        alertsCount: 0,
      });

      const client = new MQTTClient(fullConfig);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify({
          temperature: 25.5,
        })
      );

      await vi.waitFor(() => {
        expect(vi.mocked(telemetryService).processTelemetry).toHaveBeenCalledWith(
          'TEMP-SENSOR-001/telemetry',
          expect.anything()
        );
      });
    });
  });

  describe('PAYLOAD 模式 - 从 Payload 读取 deviceCode', () => {
    it('应该从 Payload 读取 deviceCode 并处理消息', async () => {
      const fullConfig: MQTTFullConfig = {
        connection: {
          brokerUrl: 'mqtt://localhost:1883',
        },
        subscription: {
          topics: ['devices/+/telemetry'],
        },
        message: {
          deviceCodeSource: DeviceCodeSource.PAYLOAD,
          deviceCodeField: 'deviceCode',
          allowBatchMessages: true,
          validateMessageFormat: true,
        },
      };

      vi.mocked(telemetryService).processTelemetry.mockResolvedValue({
        telemetryRecord: { id: 'test-id' },
        ruleMatches: [],
        alertsCount: 0,
      });

      const client = new MQTTClient(fullConfig);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify({
          deviceCode: 'TEMP-SENSOR-001',
          temperature: 25.5,
          humidity: 60,
        })
      );

      await vi.waitFor(() => {
        expect(vi.mocked(telemetryService).processTelemetry).toHaveBeenCalledWith(
          'TEMP-SENSOR-001',
          expect.objectContaining({
            temperature: 25.5,
            humidity: 60,
          })
        );
      });
    });

    it('应该支持自定义 deviceCode 字段名', async () => {
      const fullConfig: MQTTFullConfig = {
        connection: {
          brokerUrl: 'mqtt://localhost:1883',
        },
        subscription: {
          topics: ['devices/+/telemetry'],
        },
        message: {
          deviceCodeSource: DeviceCodeSource.PAYLOAD,
          deviceCodeField: 'sensorId',
          allowBatchMessages: true,
          validateMessageFormat: true,
        },
      };

      vi.mocked(telemetryService).processTelemetry.mockResolvedValue({
        telemetryRecord: { id: 'test-id' },
        ruleMatches: [],
        alertsCount: 0,
      });

      const client = new MQTTClient(fullConfig);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify({
          sensorId: 'TEMP-SENSOR-001',
          temperature: 25.5,
        })
      );

      await vi.waitFor(() => {
        expect(vi.mocked(telemetryService).processTelemetry).toHaveBeenCalledWith(
          'TEMP-SENSOR-001',
          expect.anything()
        );
      });
    });

    it('应该在 Payload 缺少 deviceCode 时记录错误', async () => {
      const fullConfig: MQTTFullConfig = {
        connection: {
          brokerUrl: 'mqtt://localhost:1883',
        },
        subscription: {
          topics: ['devices/+/telemetry'],
        },
        message: {
          deviceCodeSource: DeviceCodeSource.PAYLOAD,
          deviceCodeField: 'deviceCode',
          allowBatchMessages: true,
          validateMessageFormat: true,
        },
      };

      const client = new MQTTClient(fullConfig);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify({
          temperature: 25.5,
        })
      );

      const status = client.getStatus();
      expect(status.messagesReceived).toBe(1);
      expect(status.messagesFailed).toBe(1);

      const lastError = client.getLastError();
      expect(lastError).not.toBeNull();
      expect(lastError?.type).toBe(MQTTErrorType.MESSAGE_FORMAT_ERROR);
      expect(lastError?.message).toContain('消息缺少 deviceCode');
    });
  });

  describe('无效消息处理', () => {
    it('应该在 JSON 解析失败时记录错误', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };

      const client = new MQTTClient(config);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        'invalid json {{{'
      );

      const status = client.getStatus();
      expect(status.messagesReceived).toBe(1);
      expect(status.messagesFailed).toBe(1);

      const lastError = client.getLastError();
      expect(lastError).not.toBeNull();
      expect(lastError?.type).toBe(MQTTErrorType.MESSAGE_FORMAT_ERROR);
      expect(lastError?.message).toContain('消息不是有效的 JSON');
    });

    it('应该在消息格式验证失败时记录错误', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };

      const client = new MQTTClient(config);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify({
          deviceCode: 'TEMP-SENSOR-001',
          temperature: 'not-a-number',
        })
      );

      const status = client.getStatus();
      expect(status.messagesReceived).toBe(1);
      expect(status.messagesFailed).toBe(1);

      const lastError = client.getLastError();
      expect(lastError).not.toBeNull();
      expect(lastError?.type).toBe(MQTTErrorType.MESSAGE_FORMAT_ERROR);
      expect(lastError?.message).toContain('消息格式验证失败');
    });

    it('应该在消息缺少遥测字段时记录错误', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };

      const client = new MQTTClient(config);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify({
          deviceCode: 'TEMP-SENSOR-001',
        })
      );

      const status = client.getStatus();
      expect(status.messagesReceived).toBe(1);
      expect(status.messagesFailed).toBe(1);
    });

    it('应该在 reportedAt 为非法时间字符串时记录错误', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };

      const client = new MQTTClient(config);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify({
          deviceCode: 'TEMP-SENSOR-001',
          temperature: 25.5,
          reportedAt: 'not-a-valid-date',
        })
      );

      const status = client.getStatus();
      expect(status.messagesReceived).toBe(1);
      expect(status.messagesFailed).toBe(1);

      const lastError = client.getLastError();
      expect(lastError).not.toBeNull();
      expect(lastError?.type).toBe(MQTTErrorType.MESSAGE_FORMAT_ERROR);
      expect(lastError?.message).toContain('消息格式验证失败');
    });

    it('应该可以禁用消息格式验证', async () => {
      const fullConfig: MQTTFullConfig = {
        connection: {
          brokerUrl: 'mqtt://localhost:1883',
        },
        subscription: {
          topics: ['devices/+/telemetry'],
        },
        message: {
          deviceCodeSource: DeviceCodeSource.PAYLOAD,
          deviceCodeField: 'deviceCode',
          allowBatchMessages: true,
          validateMessageFormat: false,
        },
      };

      vi.mocked(telemetryService).processTelemetry.mockResolvedValue({
        telemetryRecord: { id: 'test-id' },
        ruleMatches: [],
        alertsCount: 0,
      });

      const client = new MQTTClient(fullConfig);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify({
          deviceCode: 'TEMP-SENSOR-001',
          temperature: 'not-a-number',
        })
      );

      const status = client.getStatus();
      expect(status.messagesReceived).toBe(1);

      await vi.waitFor(() => {
        expect(vi.mocked(telemetryService).processTelemetry).toHaveBeenCalled();
      });
    });
  });

  describe('设备不存在或被禁用', () => {
    it('应该在设备不存在时记录 DEVICE_NOT_FOUND_ERROR', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };

      vi.mocked(telemetryService).processTelemetry.mockRejectedValue(
        new Error('设备 NONEXISTENT-DEVICE 不存在')
      );

      const client = new MQTTClient(config);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/NONEXISTENT-DEVICE/telemetry',
        JSON.stringify({
          deviceCode: 'NONEXISTENT-DEVICE',
          temperature: 25.5,
        })
      );

      await vi.waitFor(() => {
        const status = client.getStatus();
        expect(status.messagesFailed).toBeGreaterThan(0);
      });

      const lastError = client.getLastError();
      expect(lastError).not.toBeNull();
      expect(lastError?.type).toBe(MQTTErrorType.DEVICE_NOT_FOUND_ERROR);
    });

    it('应该在设备被禁用时记录 DEVICE_DISABLED_ERROR', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };

      vi.mocked(telemetryService).processTelemetry.mockRejectedValue(
        new Error('设备 DISABLED-DEVICE 已被禁用，无法上报数据')
      );

      const client = new MQTTClient(config);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/DISABLED-DEVICE/telemetry',
        JSON.stringify({
          deviceCode: 'DISABLED-DEVICE',
          temperature: 25.5,
        })
      );

      await vi.waitFor(() => {
        const status = client.getStatus();
        expect(status.messagesFailed).toBeGreaterThan(0);
      });

      const lastError = client.getLastError();
      expect(lastError).not.toBeNull();
      expect(lastError?.type).toBe(MQTTErrorType.DEVICE_DISABLED_ERROR);
    });
  });

  describe('批量消息处理 - 数组格式', () => {
    it('应该处理数组格式的批量消息', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };

      vi.mocked(telemetryService).processTelemetry
        .mockResolvedValueOnce({
          telemetryRecord: { id: 'test-id-1' },
          ruleMatches: [],
          alertsCount: 0,
        })
        .mockResolvedValueOnce({
          telemetryRecord: { id: 'test-id-2' },
          ruleMatches: [],
          alertsCount: 0,
        });

      const client = new MQTTClient(config);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify([
          {
            deviceCode: 'TEMP-SENSOR-001',
            temperature: 25.5,
            reportedAt: '2026-04-29T10:00:00.000Z',
          },
          {
            deviceCode: 'TEMP-SENSOR-001',
            temperature: 26.2,
            reportedAt: '2026-04-29T10:05:00.000Z',
          },
        ])
      );

      await vi.waitFor(() => {
        expect(vi.mocked(telemetryService).processTelemetry).toHaveBeenCalledTimes(2);
      });

      const status = client.getStatus();
      expect(status.messagesReceived).toBe(1);
    });

    it('应该处理数组里部分失败的情况', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };

      vi.mocked(telemetryService).processTelemetry
        .mockResolvedValueOnce({
          telemetryRecord: { id: 'test-id-1' },
          ruleMatches: [],
          alertsCount: 0,
        })
        .mockRejectedValueOnce(
          new Error('设备 TEMP-SENSOR-001 不存在')
        );

      const client = new MQTTClient(config);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify([
          {
            deviceCode: 'TEMP-SENSOR-001',
            temperature: 25.5,
          },
          {
            deviceCode: 'TEMP-SENSOR-001',
            temperature: 26.2,
          },
        ])
      );

      await vi.waitFor(() => {
        expect(vi.mocked(telemetryService).processTelemetry).toHaveBeenCalledTimes(2);
      });

      const status = client.getStatus();
      expect(status.messagesReceived).toBe(1);
    });

    it('应该处理数组里部分消息格式无效的情况', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };

      vi.mocked(telemetryService).processTelemetry.mockResolvedValue({
        telemetryRecord: { id: 'test-id' },
        ruleMatches: [],
        alertsCount: 0,
      });

      const client = new MQTTClient(config);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify([
          {
            deviceCode: 'TEMP-SENSOR-001',
            temperature: 25.5,
          },
          {
            temperature: 'invalid',
          },
          {
            deviceCode: 'TEMP-SENSOR-001',
            humidity: 60,
          },
        ])
      );

      await vi.waitFor(() => {
        expect(vi.mocked(telemetryService).processTelemetry).toHaveBeenCalledTimes(2);
      });

      const status = client.getStatus();
      expect(status.messagesReceived).toBe(1);
      expect(status.messagesFailed).toBeGreaterThan(0);
    });
  });

  describe('批量消息处理 - records 字段格式', () => {
    it('应该处理 records 字段格式的批量消息', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };

      vi.mocked(telemetryService).processTelemetry
        .mockResolvedValueOnce({
          telemetryRecord: { id: 'test-id-1' },
          ruleMatches: [],
          alertsCount: 0,
        })
        .mockResolvedValueOnce({
          telemetryRecord: { id: 'test-id-2' },
          ruleMatches: [],
          alertsCount: 0,
        });

      const client = new MQTTClient(config);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify({
          deviceCode: 'TEMP-SENSOR-001',
          records: [
            {
              temperature: 25.5,
              reportedAt: '2026-04-29T10:00:00.000Z',
            },
            {
              temperature: 26.2,
              reportedAt: '2026-04-29T10:05:00.000Z',
            },
          ],
        })
      );

      await vi.waitFor(() => {
        expect(vi.mocked(telemetryService).processTelemetry).toHaveBeenCalledTimes(2);
      });

      const calls = vi.mocked(telemetryService).processTelemetry.mock.calls;
      expect(calls[0][0]).toBe('TEMP-SENSOR-001');
      expect(calls[1][0]).toBe('TEMP-SENSOR-001');
    });

    it('应该在 TOPIC 模式下使用 Topic 中的 deviceCode 而不是批量消息中的', async () => {
      const fullConfig: MQTTFullConfig = {
        connection: {
          brokerUrl: 'mqtt://localhost:1883',
        },
        subscription: {
          topics: ['devices/+/telemetry'],
        },
        message: {
          deviceCodeSource: DeviceCodeSource.TOPIC,
          topicPattern: 'devices/+/telemetry',
          allowBatchMessages: true,
          validateMessageFormat: true,
        },
      };

      vi.mocked(telemetryService).processTelemetry.mockResolvedValue({
        telemetryRecord: { id: 'test-id' },
        ruleMatches: [],
        alertsCount: 0,
      });

      const client = new MQTTClient(fullConfig);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify({
          deviceCode: 'IGNORED-CODE',
          records: [
            {
              temperature: 25.5,
            },
          ],
        })
      );

      await vi.waitFor(() => {
        expect(vi.mocked(telemetryService).processTelemetry).toHaveBeenCalled();
      });

      const calls = vi.mocked(telemetryService).processTelemetry.mock.calls;
      expect(calls[0][0]).toBe('TEMP-SENSOR-001');
    });
  });

  describe('混合模式 - 全局 deviceCode + 单条消息', () => {
    it('应该在批量消息中使用全局 deviceCode', async () => {
      const config: MQTTConfig = {
        brokerUrl: 'mqtt://localhost:1883',
        topics: ['devices/+/telemetry'],
      };

      vi.mocked(telemetryService).processTelemetry.mockResolvedValue({
        telemetryRecord: { id: 'test-id' },
        ruleMatches: [],
        alertsCount: 0,
      });

      const client = new MQTTClient(config);
      await client.connect();

      client.handleTelemetryMessage(
        'devices/TEMP-SENSOR-001/telemetry',
        JSON.stringify([
          {
            temperature: 25.5,
          },
        ])
      );

      const status = client.getStatus();
      expect(status.messagesFailed).toBe(1);
    });
  });
});

describe('startMQTTService - 真实入口测试', () => {
  const originalEnv = { ...process.env };

  beforeEach(async () => {
    process.env = { ...originalEnv };
    await stopMQTTService();
  });

  afterEach(async () => {
    process.env = originalEnv;
    await stopMQTTService();
  });

  describe('MQTT_TOPICS 为空或未设置', () => {
    it('应该在 MQTT_TOPICS 为空且 PAYLOAD 模式下使用默认主题', async () => {
      process.env.MQTT_TOPICS = '';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'PAYLOAD';

      const client = await startMQTTService();

      expect(client).not.toBeNull();
      expect(client?.isConnected()).toBe(true);
      
      const subscriptions = client?.getSubscriptions();
      expect(subscriptions).toContain('devices/+/telemetry');

      const status = getMQTTStatus();
      expect(status.client).not.toBeNull();
      expect(status.initializationError).toBeNull();
    });

    it('应该在 MQTT_TOPICS 未设置且 PAYLOAD 模式下使用默认主题', async () => {
      delete process.env.MQTT_TOPICS;
      process.env.MQTT_DEVICE_CODE_SOURCE = 'PAYLOAD';

      const client = await startMQTTService();

      expect(client).not.toBeNull();
      expect(client?.isConnected()).toBe(true);
      
      const subscriptions = client?.getSubscriptions();
      expect(subscriptions).toContain('devices/+/telemetry');
    });

    it('应该在 MQTT_TOPICS 为空且 TOPIC 模式下失败', async () => {
      process.env.MQTT_TOPICS = '';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'TOPIC';
      delete process.env.MQTT_TOPIC_PATTERN;

      const client = await startMQTTService();

      const status = getMQTTStatus();
      expect(status.initializationError).not.toBeNull();
    });

    it('应该在 TOPIC 模式下使用 MQTT_TOPIC_PATTERN 即使 MQTT_TOPICS 为空', async () => {
      process.env.MQTT_TOPICS = '';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'TOPIC';
      process.env.MQTT_TOPIC_PATTERN = 'sensors/+/data';

      const client = await startMQTTService();

      expect(client).not.toBeNull();
    });
  });

  describe('MQTT_TOPICS 格式异常', () => {
    it('应该过滤掉无效的主题格式，只保留有效主题', async () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry,invalid//topic,sensors/#';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'PAYLOAD';

      const client = await startMQTTService();

      expect(client).not.toBeNull();
      
      const subscriptions = client?.getSubscriptions();
      expect(subscriptions).toContain('devices/+/telemetry');
      expect(subscriptions).toContain('sensors/#');
    });

    it('应该在所有主题都无效且 PAYLOAD 模式下使用默认主题', async () => {
      process.env.MQTT_TOPICS = 'invalid//topic,another/#/invalid';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'PAYLOAD';

      const client = await startMQTTService();

      expect(client).not.toBeNull();
      
      const subscriptions = client?.getSubscriptions();
      expect(subscriptions).toContain('devices/+/telemetry');
    });

    it('应该在所有主题都无效且 TOPIC 模式下失败', async () => {
      process.env.MQTT_TOPICS = 'invalid//topic,another/#/invalid';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'TOPIC';

      const client = await startMQTTService();

      const status = getMQTTStatus();
      expect(status.initializationError).not.toBeNull();
    });

    it('应该在 TOPIC 模式下使用有效的 MQTT_TOPIC_PATTERN 即使 MQTT_TOPICS 无效', async () => {
      process.env.MQTT_TOPICS = 'invalid//topic';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'TOPIC';
      process.env.MQTT_TOPIC_PATTERN = 'devices/+/telemetry';

      const client = await startMQTTService();

      expect(client).not.toBeNull();
    });
  });

  describe('配置验证和错误信息可定位', () => {
    it('应该在配置验证失败时返回 null 但不抛出异常', async () => {
      process.env.MQTT_TOPICS = '';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'TOPIC';

      const client = await startMQTTService();

      expect(client).toBeNull();
      
      const status = getMQTTStatus();
      expect(status.initializationError).not.toBeNull();
    });

    it('应该通过 getMQTTStatus 获取详细的错误信息', async () => {
      process.env.MQTT_TOPICS = '';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'TOPIC';

      await startMQTTService();

      const status = getMQTTStatus();
      expect(status.initializationError).not.toBeNull();
      expect(status.initializationError?.message).toContain('MQTT 配置验证失败');
    });

    it('应该在成功启动后返回正确的状态', async () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'PAYLOAD';

      const client = await startMQTTService();

      expect(client).not.toBeNull();
      
      const status = getMQTTStatus();
      expect(status.client).not.toBeNull();
      expect(status.initializationError).toBeNull();
      expect(status.status?.connected).toBe(true);
      expect(status.status?.subscriptions).toContain('devices/+/telemetry');
    });
  });

  describe('双模式 deviceCode 来源配置', () => {
    it('应该正确配置 TOPIC 模式', async () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'TOPIC';
      process.env.MQTT_TOPIC_PATTERN = 'devices/+/telemetry';

      const client = await startMQTTService();

      expect(client).not.toBeNull();
      
      const status = getMQTTStatus();
      expect(status.client).not.toBeNull();
    });

    it('应该正确配置 PAYLOAD 模式', async () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';
      process.env.MQTT_DEVICE_CODE_SOURCE = 'PAYLOAD';
      process.env.MQTT_DEVICE_CODE_FIELD = 'sensorId';

      const client = await startMQTTService();

      expect(client).not.toBeNull();
    });

    it('应该默认使用 PAYLOAD 模式', async () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';
      delete process.env.MQTT_DEVICE_CODE_SOURCE;

      const client = await startMQTTService();

      expect(client).not.toBeNull();
    });
  });

  describe('服务优雅关闭', () => {
    it('应该能够停止 MQTT 服务', async () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';

      await startMQTTService();

      let status = getMQTTStatus();
      expect(status.client).not.toBeNull();

      await stopMQTTService();

      status = getMQTTStatus();
      expect(status.client).toBeNull();
    });

    it('应该在停止后可以重新启动', async () => {
      process.env.MQTT_TOPICS = 'devices/+/telemetry';

      let client = await startMQTTService();
      expect(client).not.toBeNull();

      await stopMQTTService();

      client = await startMQTTService();
      expect(client).not.toBeNull();
    });
  });
});
