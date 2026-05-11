import { 
  MQTTConfig, 
  MQTTFullConfig, 
  MQTTMessage, 
  TelemetryMessage, 
  BatchTelemetryMessage, 
  DeviceCodeSource, 
  MQTTErrorType, 
  MQTTServiceStatus, 
  MQTTServiceError,
  TelemetryData,
  MQTTTopicConfig
} from '../types';
import { telemetryService } from '../services/telemetryService';

export type MQTTMessageHandler = (topic: string, message: unknown) => void;

export interface MQTTClientEvents {
  connect: () => void;
  disconnect: () => void;
  error: (error: Error) => void;
  message: (topic: string, message: unknown) => void;
}

export class MQTTClient {
  private config: MQTTFullConfig;
  private connected: boolean = false;
  private eventHandlers: Partial<MQTTClientEvents> = {};
  private subscriptions: Set<string> = new Set();
  private status: MQTTServiceStatus;
  private lastError: MQTTServiceError | null = null;

  constructor(config: MQTTConfig | MQTTFullConfig) {
    this.config = this.normalizeConfig(config);
    this.status = {
      connected: false,
      subscriptions: [],
      messagesReceived: 0,
      messagesProcessed: 0,
      messagesFailed: 0,
    };
  }

  normalizeConfig(config: MQTTConfig | MQTTFullConfig): MQTTFullConfig {
    if ('connection' in config && 'subscription' in config && 'message' in config) {
      return config as MQTTFullConfig;
    }

    const simpleConfig = config as MQTTConfig;
    return {
      connection: {
        brokerUrl: simpleConfig.brokerUrl,
        clientId: simpleConfig.clientId || `iot-telemetry-api-${Date.now()}`,
        username: simpleConfig.username,
        password: simpleConfig.password,
        clean: true,
        keepalive: 60,
        reconnectPeriod: 1000,
        connectTimeout: 30000,
      },
      subscription: {
        topics: simpleConfig.topics || ['devices/+/telemetry'],
        qos: 0,
      },
      message: {
        deviceCodeSource: DeviceCodeSource.PAYLOAD,
        deviceCodeField: 'deviceCode',
        allowBatchMessages: true,
        validateMessageFormat: true,
      },
    };
  }

  validateSubscriptionConfig(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    const topics = this.config.subscription.topics;

    if (!topics || topics.length === 0) {
      errors.push('订阅主题列表为空');
    } else {
      for (const topic of topics) {
        const topicStr = typeof topic === 'string' ? topic : (topic as MQTTTopicConfig).pattern;
        if (!topicStr || topicStr.trim() === '') {
          errors.push('存在空的订阅主题');
        } else if (!this.isValidMQTTTopic(topicStr)) {
          errors.push(`无效的 MQTT 主题格式: ${topicStr}`);
        }
      }
    }

    if (this.config.message.deviceCodeSource === DeviceCodeSource.TOPIC) {
      if (!this.config.message.topicPattern) {
        errors.push('当 deviceCodeSource 为 TOPIC 时，必须提供 topicPattern');
      } else {
        const hasDeviceCodePlaceholder = this.config.message.topicPattern.includes('+') || 
                                          this.config.message.topicPattern.includes('#');
        if (!hasDeviceCodePlaceholder) {
          errors.push('topicPattern 必须包含通配符 (+ 或 #) 以匹配 deviceCode');
        }
      }
    }

    if (this.config.message.deviceCodeSource === DeviceCodeSource.PAYLOAD) {
      if (!this.config.message.deviceCodeField) {
        errors.push('当 deviceCodeSource 为 PAYLOAD 时，必须提供 deviceCodeField');
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  private isValidMQTTTopic(topic: string): boolean {
    if (!topic || topic.length === 0) return false;
    if (topic.includes('//')) return false;
    if (topic.startsWith('/') && topic.length > 1) return false;
    if (topic.includes('#') && topic.indexOf('#') !== topic.length - 1) return false;
    return true;
  }

  async connect(): Promise<void> {
    const configValidation = this.validateSubscriptionConfig();
    if (!configValidation.valid) {
      const errorMessage = `MQTT 配置验证失败: ${configValidation.errors.join(', ')}`;
      this.logError(MQTTErrorType.CONFIG_ERROR, errorMessage, { config: this.config });
      throw new Error(errorMessage);
    }

    console.log(`[MQTT] 连接到 Broker: ${this.config.connection.brokerUrl}`);
    console.log(`[MQTT] 客户端ID: ${this.config.connection.clientId}`);

    try {
      this.connected = true;
      this.status.connected = true;
      this.status.connectionTime = new Date();
      this.eventHandlers.connect?.();

      const topics = this.config.subscription.topics;
      for (const topic of topics) {
        const topicStr = typeof topic === 'string' ? topic : (topic as MQTTTopicConfig).pattern;
        await this.subscribe(topicStr);
      }

      console.log('[MQTT] 连接成功');
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : '未知错误';
      this.logError(MQTTErrorType.CONNECTION_ERROR, `MQTT 连接失败: ${errorMsg}`, {
        brokerUrl: this.config.connection.brokerUrl,
      });
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    console.log('[MQTT] 断开连接...');
    this.connected = false;
    this.status.connected = false;
    this.eventHandlers.disconnect?.();
    console.log('[MQTT] 已断开连接');
  }

  async subscribe(topic: string): Promise<void> {
    if (this.subscriptions.has(topic)) {
      console.log(`[MQTT] 已订阅主题: ${topic}`);
      return;
    }

    this.subscriptions.add(topic);
    this.status.subscriptions = Array.from(this.subscriptions);
    console.log(`[MQTT] 订阅主题: ${topic}`);
  }

  async unsubscribe(topic: string): Promise<void> {
    if (this.subscriptions.delete(topic)) {
      this.status.subscriptions = Array.from(this.subscriptions);
      console.log(`[MQTT] 取消订阅主题: ${topic}`);
    }
  }

  async publish(topic: string, message: unknown): Promise<void> {
    if (!this.connected) {
      throw new Error('MQTT 客户端未连接');
    }

    console.log(`[MQTT] 发布消息到 ${topic}:`, message);
    this.eventHandlers.message?.(topic, message);
  }

  on<K extends keyof MQTTClientEvents>(event: K, handler: MQTTClientEvents[K]): void {
    this.eventHandlers[event] = handler;
  }

  isConnected(): boolean {
    return this.connected;
  }

  getSubscriptions(): string[] {
    return Array.from(this.subscriptions);
  }

  getStatus(): MQTTServiceStatus {
    return { ...this.status };
  }

  getLastError(): MQTTServiceError | null {
    return this.lastError;
  }

  private logError(type: MQTTErrorType, message: string, details?: Record<string, unknown>): void {
    const error: MQTTServiceError = {
      type,
      message,
      timestamp: new Date(),
      details,
    };

    this.lastError = error;
    this.status.lastError = error;

    const errorLog = `[MQTT ERROR] [${type}] ${message}`;
    switch (type) {
      case MQTTErrorType.MESSAGE_FORMAT_ERROR:
        console.warn(errorLog, details);
        break;
      case MQTTErrorType.DEVICE_NOT_FOUND_ERROR:
      case MQTTErrorType.DEVICE_DISABLED_ERROR:
        console.warn(errorLog, details);
        break;
      default:
        console.error(errorLog, details);
    }
  }

  parseDeviceCodeFromTopic(topic: string): string | null {
    if (this.config.message.deviceCodeSource !== DeviceCodeSource.TOPIC) {
      return null;
    }

    const pattern = this.config.message.topicPattern;
    if (!pattern) {
      return null;
    }

    const patternParts = pattern.split('/');
    const topicParts = topic.split('/');

    if (patternParts.length !== topicParts.length && !pattern.includes('#')) {
      return null;
    }

    for (let i = 0; i < patternParts.length; i++) {
      if (patternParts[i] === '+') {
        return topicParts[i] || null;
      }
      if (patternParts[i] === '#') {
        return topicParts.slice(i).join('/') || null;
      }
      if (patternParts[i] !== topicParts[i]) {
        return null;
      }
    }

    return null;
  }

  parseDeviceCodeFromPayload(payload: Record<string, unknown>): string | null {
    if (this.config.message.deviceCodeSource !== DeviceCodeSource.PAYLOAD) {
      return null;
    }

    const field = this.config.message.deviceCodeField || 'deviceCode';
    const value = payload[field];

    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim();
    }

    return null;
  }

  validateTelemetryMessage(message: unknown): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (typeof message !== 'object' || message === null) {
      errors.push('消息必须是对象类型');
      return { valid: false, errors };
    }

    const msg = message as Record<string, unknown>;

    const hasNumericField = 
      'temperature' in msg || 
      'humidity' in msg || 
      'battery' in msg ||
      'customAttributes' in msg;

    if (!hasNumericField) {
      errors.push('消息必须至少包含一个遥测字段 (temperature, humidity, battery, customAttributes)');
    }

    if ('temperature' in msg && typeof msg.temperature !== 'number') {
      errors.push('temperature 必须是数字类型');
    }

    if ('humidity' in msg && typeof msg.humidity !== 'number') {
      errors.push('humidity 必须是数字类型');
    }

    if ('battery' in msg && typeof msg.battery !== 'number') {
      errors.push('battery 必须是数字类型');
    }

    if ('customAttributes' in msg && typeof msg.customAttributes !== 'object') {
      errors.push('customAttributes 必须是对象类型');
    }

    if ('reportedAt' in msg) {
      const reportedAt = msg.reportedAt;
      if (typeof reportedAt !== 'string' && !(reportedAt instanceof Date)) {
        errors.push('reportedAt 必须是字符串或 Date 类型');
      } else if (typeof reportedAt === 'string' && isNaN(Date.parse(reportedAt))) {
        errors.push('reportedAt 不是有效的日期格式');
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  parseMQTTMessage(rawMessage: unknown): { 
    type: 'single' | 'batch' | 'array'; 
    deviceCode?: string; 
    messages: TelemetryMessage[];
  } | null {
    if (rawMessage === null || rawMessage === undefined) {
      return null;
    }

    if (Array.isArray(rawMessage)) {
      if (!this.config.message.allowBatchMessages) {
        return null;
      }
      return {
        type: 'array',
        messages: rawMessage as TelemetryMessage[],
      };
    }

    if (typeof rawMessage !== 'object') {
      return null;
    }

    const msg = rawMessage as Record<string, unknown>;

    if ('records' in msg && Array.isArray(msg.records)) {
      if (!this.config.message.allowBatchMessages) {
        return null;
      }
      return {
        type: 'batch',
        deviceCode: typeof msg.deviceCode === 'string' ? msg.deviceCode : undefined,
        messages: msg.records as TelemetryMessage[],
      };
    }

    return {
      type: 'single',
      deviceCode: typeof msg.deviceCode === 'string' ? msg.deviceCode : undefined,
      messages: [msg as TelemetryMessage],
    };
  }

  handleTelemetryMessage(topic: string, payload: unknown): void {
    this.status.messagesReceived++;
    console.log(`[MQTT] 处理遥测消息: ${topic}`);

    try {
      let parsedPayload: unknown;
      
      if (typeof payload === 'string') {
        try {
          parsedPayload = JSON.parse(payload);
        } catch (parseError) {
          this.logError(MQTTErrorType.MESSAGE_FORMAT_ERROR, '消息不是有效的 JSON', {
            topic,
            payload: payload.substring(0, 200),
          });
          this.status.messagesFailed++;
          return;
        }
      } else {
        parsedPayload = payload;
      }

      const parsedMessage = this.parseMQTTMessage(parsedPayload);
      if (!parsedMessage) {
        this.logError(MQTTErrorType.MESSAGE_FORMAT_ERROR, '无法解析消息格式', {
          topic,
          payloadType: typeof parsedPayload,
        });
        this.status.messagesFailed++;
        return;
      }

      let globalDeviceCode: string | null = null;

      if (this.config.message.deviceCodeSource === DeviceCodeSource.TOPIC) {
        globalDeviceCode = this.parseDeviceCodeFromTopic(topic);
        if (!globalDeviceCode) {
          this.logError(MQTTErrorType.MESSAGE_FORMAT_ERROR, '无法从 topic 解析 deviceCode', {
            topic,
            topicPattern: this.config.message.topicPattern,
          });
          this.status.messagesFailed++;
          return;
        }
      } else if (parsedMessage.deviceCode) {
        globalDeviceCode = parsedMessage.deviceCode;
      }

      for (const msg of parsedMessage.messages) {
        try {
          let deviceCode = globalDeviceCode;

          if (!deviceCode && this.config.message.deviceCodeSource === DeviceCodeSource.PAYLOAD) {
            deviceCode = this.parseDeviceCodeFromPayload(msg as Record<string, unknown>);
          }

          if (!deviceCode) {
            this.logError(MQTTErrorType.MESSAGE_FORMAT_ERROR, '消息缺少 deviceCode', {
              topic,
              messageType: parsedMessage.type,
            });
            this.status.messagesFailed++;
            continue;
          }

          if (this.config.message.validateMessageFormat) {
            const validation = this.validateTelemetryMessage(msg);
            if (!validation.valid) {
              this.logError(MQTTErrorType.MESSAGE_FORMAT_ERROR, '消息格式验证失败', {
                topic,
                deviceCode,
                errors: validation.errors,
              });
              this.status.messagesFailed++;
              continue;
            }
          }

          const telemetry: TelemetryData = {
            temperature: msg.temperature,
            humidity: msg.humidity,
            battery: msg.battery,
            customAttributes: msg.customAttributes,
            reportedAt: msg.reportedAt
              ? typeof msg.reportedAt === 'string'
                ? new Date(msg.reportedAt)
                : msg.reportedAt
              : undefined,
          };

          this.processTelemetryAsync(deviceCode, telemetry, topic);
        } catch (msgError) {
          const errorMsg = msgError instanceof Error ? msgError.message : '未知错误';
          this.logError(MQTTErrorType.PROCESSING_ERROR, `处理单条消息失败: ${errorMsg}`, {
            topic,
            message: msg,
          });
          this.status.messagesFailed++;
        }
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : '未知错误';
      this.logError(MQTTErrorType.PROCESSING_ERROR, `消息处理失败: ${errorMsg}`, {
        topic,
      });
      this.status.messagesFailed++;
    }
  }

  private async processTelemetryAsync(
    deviceCode: string, 
    telemetry: TelemetryData, 
    topic: string
  ): Promise<void> {
    try {
      const result = await telemetryService.processTelemetry(deviceCode, telemetry);
      this.status.messagesProcessed++;
      console.log(`[MQTT] 遥测处理成功: ${deviceCode}`, {
        topic,
        ruleMatches: result.ruleMatches.length,
        alertsCount: result.alertsCount,
      });
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : '未知错误';
      
      let errorType = MQTTErrorType.PROCESSING_ERROR;
      if (errorMsg.includes('不存在')) {
        errorType = MQTTErrorType.DEVICE_NOT_FOUND_ERROR;
      } else if (errorMsg.includes('已被禁用')) {
        errorType = MQTTErrorType.DEVICE_DISABLED_ERROR;
      }

      this.logError(errorType, `遥测处理失败: ${errorMsg}`, {
        deviceCode,
        topic,
        telemetry,
      });
      this.status.messagesFailed++;
    }
  }
}

export function createMQTTClient(config: MQTTConfig): MQTTClient {
  return new MQTTClient(config);
}

let mqttClient: MQTTClient | null = null;
let mqttInitializationError: Error | null = null;

export function parseMQTTTopics(): {
  topics: string[];
  deviceCodeSource: DeviceCodeSource;
  topicPattern: string | undefined;
  deviceCodeField: string;
  allowBatchMessages: boolean;
  validateMessageFormat: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  let topics: string[] = [];

  const topicsEnv = process.env.MQTT_TOPICS;
  
  if (!topicsEnv || topicsEnv.trim() === '') {
    errors.push('MQTT_TOPICS 环境变量为空或未设置');
  } else {
    const parsedTopics = topicsEnv.split(',').map(t => t.trim()).filter(t => t !== '');
    
    if (parsedTopics.length === 0) {
      errors.push('MQTT_TOPICS 解析后为空列表');
    } else {
      const validTopics: string[] = [];
      for (const topic of parsedTopics) {
        if (!isValidMQTTTopicFormat(topic)) {
          errors.push(`无效的 MQTT 主题格式: ${topic}`);
        } else {
          validTopics.push(topic);
        }
      }
      topics = validTopics;
    }
  }

  let deviceCodeSource = DeviceCodeSource.PAYLOAD;
  const deviceCodeSourceEnv = process.env.MQTT_DEVICE_CODE_SOURCE?.toUpperCase();
  if (deviceCodeSourceEnv === 'TOPIC') {
    deviceCodeSource = DeviceCodeSource.TOPIC;
  } else if (deviceCodeSourceEnv && deviceCodeSourceEnv !== 'PAYLOAD') {
    errors.push(`无效的 MQTT_DEVICE_CODE_SOURCE 值: ${deviceCodeSourceEnv}，使用默认值 PAYLOAD`);
  }

  let topicPattern: string | undefined;
  const topicPatternEnv = process.env.MQTT_TOPIC_PATTERN;
  if (topicPatternEnv && topicPatternEnv.trim() !== '') {
    topicPattern = topicPatternEnv.trim();
    if (!isValidMQTTTopicFormat(topicPattern)) {
      errors.push(`无效的 MQTT_TOPIC_PATTERN 格式: ${topicPattern}`);
    }
  }

  if (deviceCodeSource === DeviceCodeSource.TOPIC && !topicPattern) {
    if (topics.length > 0) {
      topicPattern = topics[0];
      console.log(`[MQTT Config] 使用第一个主题作为 topicPattern: ${topicPattern}`);
    } else {
      errors.push('当 deviceCodeSource 为 TOPIC 时，必须提供有效的 MQTT_TOPIC_PATTERN 或有效的 MQTT_TOPICS');
    }
  }

  let deviceCodeField = 'deviceCode';
  const deviceCodeFieldEnv = process.env.MQTT_DEVICE_CODE_FIELD;
  if (deviceCodeFieldEnv && deviceCodeFieldEnv.trim() !== '') {
    deviceCodeField = deviceCodeFieldEnv.trim();
  }

  let allowBatchMessages = true;
  const allowBatchMessagesEnv = process.env.MQTT_ALLOW_BATCH_MESSAGES;
  if (allowBatchMessagesEnv !== undefined) {
    allowBatchMessages = allowBatchMessagesEnv.toLowerCase() === 'true';
  }

  let validateMessageFormat = true;
  const validateMessageFormatEnv = process.env.MQTT_VALIDATE_MESSAGE_FORMAT;
  if (validateMessageFormatEnv !== undefined) {
    validateMessageFormat = validateMessageFormatEnv.toLowerCase() === 'true';
  }

  return {
    topics,
    deviceCodeSource,
    topicPattern,
    deviceCodeField,
    allowBatchMessages,
    validateMessageFormat,
    errors,
  };
}

function isValidMQTTTopicFormat(topic: string): boolean {
  if (!topic || topic.length === 0) return false;
  if (topic.includes('//')) return false;
  if (topic.startsWith('/') && topic.length > 1) return false;
  if (topic.includes('#') && topic.indexOf('#') !== topic.length - 1) return false;
  if (topic.includes('+') && topic.includes('#') && topic.indexOf('+') > topic.indexOf('#')) return false;
  return true;
}

export async function startMQTTService(config?: MQTTConfig | MQTTFullConfig): Promise<MQTTClient | null> {
  if (mqttClient) {
    return mqttClient;
  }

  mqttInitializationError = null;

  let mqttConfig: MQTTFullConfig;

  if (config) {
    mqttConfig = new MQTTClient(config).normalizeConfig(config);
  } else {
    const parsedConfig = parseMQTTTopics();

    if (parsedConfig.errors.length > 0) {
      console.warn('[MQTT Config] 配置警告:');
      for (const error of parsedConfig.errors) {
        console.warn(`  - ${error}`);
      }
    }

    const hasValidTopics = parsedConfig.topics.length > 0;
    const hasValidTopicPattern = parsedConfig.topicPattern && isValidMQTTTopicFormat(parsedConfig.topicPattern);

    if (!hasValidTopics) {
      if (parsedConfig.deviceCodeSource === DeviceCodeSource.PAYLOAD) {
        const defaultTopic = 'devices/+/telemetry';
        console.warn(`[MQTT Config] 使用默认主题: ${defaultTopic}`);
        parsedConfig.topics = [defaultTopic];
      } else if (hasValidTopicPattern) {
        console.warn(`[MQTT Config] 使用 MQTT_TOPIC_PATTERN 作为订阅主题: ${parsedConfig.topicPattern}`);
        parsedConfig.topics = [parsedConfig.topicPattern!];
      }
    }

    mqttConfig = {
      connection: {
        brokerUrl: process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883',
        clientId: process.env.MQTT_CLIENT_ID,
        username: process.env.MQTT_USERNAME,
        password: process.env.MQTT_PASSWORD,
        clean: true,
        keepalive: 60,
        reconnectPeriod: 1000,
        connectTimeout: 30000,
      },
      subscription: {
        topics: parsedConfig.topics,
        qos: 0,
      },
      message: {
        deviceCodeSource: parsedConfig.deviceCodeSource,
        topicPattern: parsedConfig.topicPattern,
        deviceCodeField: parsedConfig.deviceCodeField,
        allowBatchMessages: parsedConfig.allowBatchMessages,
        validateMessageFormat: parsedConfig.validateMessageFormat,
      },
    };
  }

  console.log('[MQTT Service] 启动配置:');
  console.log(`  - Broker: ${mqttConfig.connection.brokerUrl}`);
  console.log(`  - 主题: ${mqttConfig.subscription.topics.join(', ')}`);
  console.log(`  - 设备码来源: ${mqttConfig.message.deviceCodeSource}`);
  if (mqttConfig.message.deviceCodeSource === DeviceCodeSource.TOPIC) {
    console.log(`  - 主题模式: ${mqttConfig.message.topicPattern}`);
  } else {
    console.log(`  - 设备码字段: ${mqttConfig.message.deviceCodeField}`);
  }
  console.log(`  - 允许批量消息: ${mqttConfig.message.allowBatchMessages}`);
  console.log(`  - 验证消息格式: ${mqttConfig.message.validateMessageFormat}`);

  try {
    mqttClient = new MQTTClient(mqttConfig);

    mqttClient.on('connect', () => {
      console.log('[MQTT Service] 已连接到 MQTT Broker');
      mqttInitializationError = null;
    });

    mqttClient.on('disconnect', () => {
      console.log('[MQTT Service] 已从 MQTT Broker 断开');
    });

    mqttClient.on('error', (error) => {
      console.error('[MQTT Service] 错误:', error);
      mqttInitializationError = error;
    });

    mqttClient.on('message', (topic, message) => {
      mqttClient?.handleTelemetryMessage(topic, message);
    });

    await mqttClient.connect();
    return mqttClient;
  } catch (error) {
    mqttInitializationError = error instanceof Error ? error : new Error(String(error));
    console.error('[MQTT Service] 启动失败，将继续运行 HTTP 服务:', mqttInitializationError.message);
    return null;
  }
}

export async function stopMQTTService(): Promise<void> {
  if (mqttClient) {
    await mqttClient.disconnect();
    mqttClient = null;
    mqttInitializationError = null;
  }
}

export function getMQTTClient(): MQTTClient | null {
  return mqttClient;
}

export function getMQTTStatus(): { 
  client: MQTTClient | null; 
  initializationError: Error | null;
  status: MQTTServiceStatus | null;
} {
  return {
    client: mqttClient,
    initializationError: mqttInitializationError,
    status: mqttClient?.getStatus() || null,
  };
}
