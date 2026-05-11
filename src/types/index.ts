export enum DeviceStatus {
  ACTIVE = 'ACTIVE',
  DISABLED = 'DISABLED',
}

export enum MQTTErrorType {
  CONNECTION_ERROR = 'CONNECTION_ERROR',
  SUBSCRIPTION_ERROR = 'SUBSCRIPTION_ERROR',
  MESSAGE_FORMAT_ERROR = 'MESSAGE_FORMAT_ERROR',
  DEVICE_NOT_FOUND_ERROR = 'DEVICE_NOT_FOUND_ERROR',
  DEVICE_DISABLED_ERROR = 'DEVICE_DISABLED_ERROR',
  PROCESSING_ERROR = 'PROCESSING_ERROR',
  CONFIG_ERROR = 'CONFIG_ERROR',
}

export enum DeviceCodeSource {
  TOPIC = 'TOPIC',
  PAYLOAD = 'PAYLOAD',
}

export interface MQTTTopicConfig {
  pattern: string;
  deviceCodeGroupIndex?: number;
  deviceCodeRegex?: string;
}

export interface MQTTConnectionConfig {
  brokerUrl: string;
  clientId?: string;
  username?: string;
  password?: string;
  clean?: boolean;
  keepalive?: number;
  reconnectPeriod?: number;
  connectTimeout?: number;
}

export interface MQTTSubscriptionConfig {
  topics: string[] | MQTTTopicConfig[];
  qos?: 0 | 1 | 2;
}

export interface MQTTMessageConfig {
  deviceCodeSource: DeviceCodeSource;
  topicPattern?: string;
  deviceCodeField?: string;
  allowBatchMessages: boolean;
  validateMessageFormat: boolean;
}

export interface MQTTFullConfig {
  connection: MQTTConnectionConfig;
  subscription: MQTTSubscriptionConfig;
  message: MQTTMessageConfig;
}

export interface MQTTConfig {
  brokerUrl: string;
  clientId?: string;
  username?: string;
  password?: string;
  topics?: string[];
  fullConfig?: MQTTFullConfig;
}

export interface MQTTServiceStatus {
  connected: boolean;
  connectionTime?: Date;
  lastError?: MQTTServiceError;
  subscriptions: string[];
  messagesReceived: number;
  messagesProcessed: number;
  messagesFailed: number;
}

export interface MQTTServiceError {
  type: MQTTErrorType;
  message: string;
  timestamp: Date;
  details?: Record<string, unknown>;
}

export interface TelemetryMessage {
  deviceCode?: string;
  temperature?: number;
  humidity?: number;
  battery?: number;
  customAttributes?: Record<string, unknown>;
  reportedAt?: Date | string;
}

export interface BatchTelemetryMessage {
  deviceCode?: string;
  records: TelemetryMessage[];
}

export type MQTTMessage = TelemetryMessage | TelemetryMessage[] | BatchTelemetryMessage;

export enum RuleField {
  TEMPERATURE = 'TEMPERATURE',
  HUMIDITY = 'HUMIDITY',
  BATTERY = 'BATTERY',
}

export enum RuleOperator {
  GREATER_THAN = 'GREATER_THAN',
  LESS_THAN = 'LESS_THAN',
  GREATER_THAN_OR_EQUAL = 'GREATER_THAN_OR_EQUAL',
  LESS_THAN_OR_EQUAL = 'LESS_THAN_OR_EQUAL',
  EQUAL = 'EQUAL',
  NOT_EQUAL = 'NOT_EQUAL',
}

export enum AlertStatus {
  ACTIVE = 'ACTIVE',
  RESOLVED = 'RESOLVED',
}

export interface CreateDeviceRequest {
  deviceCode: string;
  name: string;
  type: string;
}

export interface TelemetryData {
  temperature?: number;
  humidity?: number;
  battery?: number;
  customAttributes?: Record<string, unknown>;
  reportedAt?: Date;
}

export interface CreateRuleRequest {
  name: string;
  field: RuleField;
  operator: RuleOperator;
  threshold: number;
  deduplicationWindowSeconds?: number;
}

export interface DeviceWithLastTelemetry {
  id: string;
  deviceCode: string;
  name: string;
  type: string;
  status: DeviceStatus;
  lastReportedAt: Date | null;
  lastTelemetry?: {
    temperature: number | null;
    humidity: number | null;
    battery: number | null;
    customAttributes: Record<string, unknown> | null;
    reportedAt: Date;
  } | null;
}

export interface RuleMatchResult {
  ruleId: string;
  ruleName: string;
  field: RuleField;
  operator: RuleOperator;
  threshold: number;
  actualValue: number;
  message: string;
}

export interface TelemetryBatchRecord {
  temperature?: number;
  humidity?: number;
  battery?: number;
  customAttributes?: Record<string, unknown>;
  reportedAt?: Date | string;
}

export interface BatchTelemetryRequest {
  deviceCode: string;
  records: TelemetryBatchRecord[];
}

export interface BatchTelemetryResultItem {
  temperature?: number;
  humidity?: number;
  battery?: number;
  success: boolean;
  error?: string;
  ruleMatches: RuleMatchResult[];
  alertsCount: number;
}

export interface BatchTelemetryResult {
  success: boolean;
  total: number;
  successCount: number;
  failCount: number;
  results: BatchTelemetryResultItem[];
}

export type NotificationChannel = 'webhook' | 'email' | 'sms' | 'dingtalk' | 'wechat' | 'feishu';

export interface NotificationChannelConfig {
  type: NotificationChannel;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface TimeseriesConfig {
  type: 'influxdb' | 'timescaledb' | 'prometheus';
  url: string;
  org?: string;
  bucket?: string;
  token?: string;
  username?: string;
  password?: string;
}

export interface MQTTConfig {
  brokerUrl: string;
  clientId?: string;
  username?: string;
  password?: string;
  topics?: string[];
}

export interface AlertQueryParams {
  status?: AlertStatus;
  deviceId?: string;
  ruleId?: string;
  triggeredAfter?: Date;
  triggeredBefore?: Date;
  resolvedAfter?: Date;
  resolvedBefore?: Date;
}

export interface BatchResolveAlertsRequest {
  alertIds: string[];
  resolvedBy?: string;
  resolutionNote?: string;
}

export interface BatchResolveAlertsResult {
  success: boolean;
  resolvedCount: number;
  failedCount: number;
  resolvedIds: string[];
  failedIds: string[];
}

export enum DeduplicationResultType {
  NEW_ALERT = 'NEW_ALERT',
  DEDUPLICATED_ACTIVE = 'DEDUPLICATED_ACTIVE',
  DEDUPLICATED_WINDOW = 'DEDUPLICATED_WINDOW',
}

export interface DeduplicationCheckResult {
  shouldDeduplicate: boolean;
  resultType: DeduplicationResultType;
  existingAlertId?: string;
  message?: string;
}

export interface AlertCreationResult {
  alertId: string;
  isNew: boolean;
  resultType: DeduplicationResultType;
  occurrenceCount: number;
  message: string;
}

export interface BatchAlertCreationResult {
  success: boolean;
  totalMatches: number;
  newAlertsCount: number;
  deduplicatedCount: number;
  results: AlertCreationResult[];
}