# 物联网设备遥测接入 API (BE-023)

一个基于 Node.js + TypeScript + Fastify + Prisma + SQLite 的物联网设备遥测后端系统。

## 功能特性

- 设备管理：设备注册、启用、禁用
- 遥测数据上报：支持温度、湿度、电量和自定义属性
- 异常规则配置：支持温度大于/小于阈值、电量低于阈值等规则
- 告警生成：当上报数据命中规则时自动生成告警
- 查询功能：设备最近状态查询、历史遥测数据查询

## 技术栈

- **后端框架**: Fastify
- **语言**: TypeScript
- **ORM**: Prisma
- **数据库**: SQLite
- **测试框架**: Vitest
- **数据验证**: Zod

## 项目结构

```
├── prisma/
│   ├── migrations/          # 数据库迁移文件
│   └── schema.prisma        # 数据库模型定义
├── src/
│   ├── lib/
│   │   └── prisma.ts        # Prisma 客户端初始化
│   ├── mqtt/                 # MQTT 接入预留模块
│   │   └── index.ts
│   ├── routes/
│   │   ├── alerts.ts         # 告警路由
│   │   ├── devices.ts        # 设备路由
│   │   ├── rules.ts          # 规则路由
│   │   └── telemetry.ts      # 遥测路由
│   ├── services/
│   │   ├── alertService.ts   # 告警管理服务
│   │   ├── deviceService.ts  # 设备管理服务
│   │   ├── notificationService.ts # 告警通知预留服务
│   │   ├── ruleEngineService.ts # 规则引擎服务
│   │   ├── telemetryService.ts # 遥测处理服务
│   │   └── timeseriesService.ts # 时序存储预留服务
│   ├── test/
│   │   └── helpers.ts        # 测试辅助函数
│   ├── types/
│   │   └── index.ts          # 类型定义和枚举
│   └── index.ts              # 应用入口
├── .env                       # 环境变量
├── Dockerfile                 # 单容器启动配置
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## 快速开始

### 1. Dockerfile 单容器启动

```bash
# 构建镜像
docker build -t iot-telemetry-alert-system .

# 启动服务
docker run -d -p 18023:3000 --name docker-question-023 iot-telemetry-alert-system
```

镜像使用 SQLite，容器启动时会自动执行 `prisma db push` 同步表结构，然后启动 Fastify 服务，不需要外部数据库、MQTT 或时序数据库服务。

### 2. 本地安装依赖

```bash
npm install
```

### 3. 配置环境变量

创建 `.env` 文件（已预设）：

```env
# 基础配置
DATABASE_URL="file:./dev.db"
PORT=3000

# MQTT 服务 (可选)
ENABLE_MQTT=false
MQTT_BROKER_URL=mqtt://localhost:1883
MQTT_CLIENT_ID=iot-telemetry-api
MQTT_USERNAME=
MQTT_PASSWORD=
MQTT_TOPICS=devices/+/telemetry

# 时序存储服务 (可选)
ENABLE_TIMESERIES=false
TIMESERIES_TYPE=influxdb
TIMESERIES_URL=http://localhost:8086
TIMESERIES_ORG=my-org
TIMESERIES_BUCKET=iot-telemetry
TIMESERIES_TOKEN=my-influxdb-token

# 通知服务 (可选)
NOTIFICATION_WEBHOOK_URL=
```

**环境变量说明：**

| 变量名 | 类型 | 默认值 | 描述 |
|--------|------|--------|------|
| `DATABASE_URL` | String | - | 数据库连接字符串 |
| `PORT` | Number | 3000 | HTTP 服务端口 |
| `ENABLE_MQTT` | Boolean | false | 是否启用 MQTT 服务 |
| `MQTT_BROKER_URL` | String | mqtt://localhost:1883 | MQTT Broker 地址 |
| `MQTT_CLIENT_ID` | String | iot-telemetry-api | MQTT 客户端 ID |
| `MQTT_USERNAME` | String | - | MQTT 用户名（可选） |
| `MQTT_PASSWORD` | String | - | MQTT 密码（可选） |
| `MQTT_TOPICS` | String | devices/+/telemetry | 订阅的主题，多个用逗号分隔 |
| `MQTT_DEVICE_CODE_SOURCE` | String | PAYLOAD | 设备码来源 (TOPIC/PAYLOAD) |
| `MQTT_TOPIC_PATTERN` | String | - | 当 deviceCodeSource 为 TOPIC 时的主题模式（如 devices/+/telemetry） |
| `MQTT_DEVICE_CODE_FIELD` | String | deviceCode | 当 deviceCodeSource 为 PAYLOAD 时的字段名 |
| `MQTT_ALLOW_BATCH_MESSAGES` | Boolean | true | 是否允许批量消息 |
| `MQTT_VALIDATE_MESSAGE_FORMAT` | Boolean | true | 是否验证消息格式 |
| `ENABLE_TIMESERIES` | Boolean | false | 是否启用时序存储服务 |
| `TIMESERIES_TYPE` | String | influxdb | 时序数据库类型 (influxdb/timescaledb/prometheus) |
| `TIMESERIES_URL` | String | http://localhost:8086 | 时序数据库地址 |
| `TIMESERIES_ORG` | String | - | InfluxDB 组织名 |
| `TIMESERIES_BUCKET` | String | - | InfluxDB Bucket 名 |
| `TIMESERIES_TOKEN` | String | - | InfluxDB Token |
| `NOTIFICATION_WEBHOOK_URL` | String | - | 告警通知 Webhook 地址 |

### 4. 初始化数据库

```bash
# 生成 Prisma 客户端
npx prisma generate

# 运行数据库迁移
npx prisma migrate dev
```

### 5. 启动服务

#### 开发模式（带热重载）

```bash
npm run dev
```

#### 生产模式

```bash
npm run build
npm start
```

服务启动后访问：`http://127.0.0.1:18023`

### 5. 运行测试

```bash
# 运行所有测试
npm test

# 运行测试并监听文件变化
npm run test:watch

# 运行测试并生成覆盖率报告
npm run test:coverage
```

## API 端点

### 健康检查

| 端点 | 方法 | 描述 |
|------|------|------|
| `/health` | GET | 服务健康检查 |

### 设备管理

| 端点 | 方法 | 描述 |
|------|------|------|
| `/api/devices` | POST | 注册新设备 |
| `/api/devices` | GET | 获取设备列表 |
| `/api/devices/:id` | GET | 获取设备详情 |
| `/api/devices/code/:deviceCode` | GET | 通过设备编号获取设备 |
| `/api/devices/:id/status` | GET | 获取设备状态（含最近遥测） |
| `/api/devices/:id/disable` | POST | 禁用设备 |
| `/api/devices/:id/enable` | POST | 启用设备 |

### 遥测数据

| 端点 | 方法 | 描述 |
|------|------|------|
| `/api/telemetry` | POST | 上报单条遥测数据 |
| `/api/telemetry/batch` | POST | 批量上报遥测数据 |
| `/api/telemetry/device/:deviceId` | GET | 获取设备遥测历史 |
| `/api/telemetry/device/:deviceId/latest` | GET | 获取设备最新遥测 |

### 规则管理

| 端点 | 方法 | 描述 |
|------|------|------|
| `/api/rules/device/:deviceId` | POST | 为设备创建规则 |
| `/api/rules/device/:deviceId` | GET | 获取设备规则列表 |
| `/api/rules/:ruleId` | PUT | 更新规则 |
| `/api/rules/:ruleId` | DELETE | 删除规则 |

### 告警管理

| 端点 | 方法 | 描述 |
|------|------|------|
| `/api/alerts` | GET | 获取所有活动告警 |
| `/api/alerts/device/:deviceId` | GET | 获取设备告警列表 |
| `/api/alerts/:alertId` | GET | 获取告警详情 |
| `/api/alerts/:alertId/resolve` | POST | 标记告警为已解决 |

## API 示例请求

### 1. 注册设备

**请求:**
```bash
curl -X POST http://127.0.0.1:18023/api/devices \
  -H "Content-Type: application/json" \
  -d '{
    "deviceCode": "TEMP-SENSOR-001",
    "name": "温度传感器一号",
    "type": "temperature_sensor"
  }'
```

**响应:**
```json
{
  "id": "uuid",
  "deviceCode": "TEMP-SENSOR-001",
  "name": "温度传感器一号",
  "type": "temperature_sensor",
  "status": "ACTIVE",
  "lastReportedAt": null,
  "createdAt": "2026-04-29T00:00:00.000Z",
  "updatedAt": "2026-04-29T00:00:00.000Z"
}
```

### 2. 创建设备规则

**请求:**
```bash
curl -X POST http://127.0.0.1:18023/api/rules/device/{deviceId} \
  -H "Content-Type: application/json" \
  -d '{
    "name": "温度过高告警",
    "field": "TEMPERATURE",
    "operator": "GREATER_THAN",
    "threshold": 40,
    "enabled": true
  }'
```

**响应:**
```json
{
  "id": "uuid",
  "deviceId": "device-uuid",
  "name": "温度过高告警",
  "field": "TEMPERATURE",
  "operator": "GREATER_THAN",
  "threshold": 40,
  "enabled": true,
  "createdAt": "2026-04-29T00:00:00.000Z",
  "updatedAt": "2026-04-29T00:00:00.000Z"
}
```

### 3. 上报单条遥测数据

**请求:**
```bash
curl -X POST http://127.0.0.1:18023/api/telemetry \
  -H "Content-Type: application/json" \
  -d '{
    "deviceCode": "TEMP-SENSOR-001",
    "temperature": 45.2,
    "humidity": 55,
    "battery": 75,
    "customAttributes": {
      "location": "room-1",
      "floor": 3
    }
  }'
```

**响应 (规则命中时):**
```json
{
  "success": true,
  "telemetry": {
    "id": "uuid",
    "deviceId": "device-uuid",
    "temperature": 45.2,
    "humidity": 55,
    "battery": 75,
    "customAttributes": "{\"location\":\"room-1\",\"floor\":3}",
    "reportedAt": "2026-04-29T00:00:00.000Z",
    "createdAt": "2026-04-29T00:00:00.000Z"
  },
  "ruleMatches": [
    {
      "ruleId": "rule-uuid",
      "ruleName": "温度过高告警",
      "field": "TEMPERATURE",
      "operator": "GREATER_THAN",
      "threshold": 40,
      "actualValue": 45.2,
      "message": "温度 异常: 45.2 大于 40"
    }
  ],
  "alertsCount": 1
}
```

### 4. 批量上报遥测数据

**请求:**
```bash
curl -X POST http://127.0.0.1:18023/api/telemetry/batch \
  -H "Content-Type: application/json" \
  -d '{
    "deviceCode": "TEMP-SENSOR-001",
    "records": [
      {
        "temperature": 25.5,
        "humidity": 60,
        "battery": 85,
        "reportedAt": "2026-04-29T10:00:00.000Z"
      },
      {
        "temperature": 26.2,
        "humidity": 58,
        "battery": 84,
        "reportedAt": "2026-04-29T10:05:00.000Z"
      },
      {
        "temperature": 45.0,
        "humidity": 55,
        "battery": 83,
        "reportedAt": "2026-04-29T10:10:00.000Z"
      }
    ]
  }'
```

**响应:**
```json
{
  "success": true,
  "total": 3,
  "successCount": 3,
  "failCount": 0,
  "results": [
    {
      "temperature": 25.5,
      "success": true,
      "ruleMatches": [],
      "alertsCount": 0
    },
    {
      "temperature": 26.2,
      "success": true,
      "ruleMatches": [],
      "alertsCount": 0
    },
    {
      "temperature": 45.0,
      "success": true,
      "ruleMatches": [
        {
          "ruleId": "rule-uuid",
          "ruleName": "温度过高告警",
          "field": "TEMPERATURE",
          "operator": "GREATER_THAN",
          "threshold": 40,
          "actualValue": 45,
          "message": "温度 异常: 45 大于 40"
        }
      ],
      "alertsCount": 1
    }
  ]
}
```

### 5. 禁用设备

**请求:**
```bash
curl -X POST http://127.0.0.1:18023/api/devices/{deviceId}/disable
```

**响应:**
```json
{
  "id": "device-uuid",
  "deviceCode": "TEMP-SENSOR-001",
  "name": "温度传感器一号",
  "type": "temperature_sensor",
  "status": "DISABLED",
  "lastReportedAt": "2026-04-29T00:00:00.000Z",
  "createdAt": "2026-04-29T00:00:00.000Z",
  "updatedAt": "2026-04-29T00:01:00.000Z"
}
```

### 6. 禁用设备后上报（会被拦截）

**请求:**
```bash
curl -X POST http://127.0.0.1:18023/api/telemetry \
  -H "Content-Type: application/json" \
  -d '{
    "deviceCode": "TEMP-SENSOR-001",
    "temperature": 25.0,
    "humidity": 50,
    "battery": 80
  }'
```

**响应:**
```json
{
  "error": "设备 TEMP-SENSOR-001 已被禁用，无法上报数据"
}
```

### 7. 获取设备状态（含最近遥测）

**请求:**
```bash
curl http://127.0.0.1:18023/api/devices/{deviceId}/status
```

**响应:**
```json
{
  "id": "device-uuid",
  "deviceCode": "TEMP-SENSOR-001",
  "name": "温度传感器一号",
  "type": "temperature_sensor",
  "status": "ACTIVE",
  "lastReportedAt": "2026-04-29T00:00:00.000Z",
  "lastTelemetry": {
    "temperature": 45.2,
    "humidity": 55,
    "battery": 75,
    "customAttributes": {
      "location": "room-1",
      "floor": 3
    },
    "reportedAt": "2026-04-29T00:00:00.000Z"
  }
}
```

### 8. 获取设备告警列表

**请求:**
```bash
curl http://127.0.0.1:18023/api/alerts/device/{deviceId}
```

**响应:**
```json
[
  {
    "id": "alert-uuid",
    "deviceId": "device-uuid",
    "ruleId": "rule-uuid",
    "telemetryRecordId": "telemetry-uuid",
    "message": "温度 异常: 45.2 大于 40",
    "status": "ACTIVE",
    "triggeredAt": "2026-04-29T00:00:00.000Z",
    "resolvedAt": null,
    "createdAt": "2026-04-29T00:00:00.000Z",
    "rule": {
      "id": "rule-uuid",
      "deviceId": "device-uuid",
      "name": "温度过高告警",
      "field": "TEMPERATURE",
      "operator": "GREATER_THAN",
      "threshold": 40,
      "enabled": true,
      "createdAt": "2026-04-29T00:00:00.000Z",
      "updatedAt": "2026-04-29T00:00:00.000Z"
    },
    "telemetryRecord": {
      "id": "telemetry-uuid",
      "deviceId": "device-uuid",
      "temperature": 45.2,
      "humidity": 55,
      "battery": 75,
      "customAttributes": "{\"location\":\"room-1\",\"floor\":3}",
      "reportedAt": "2026-04-29T00:00:00.000Z",
      "createdAt": "2026-04-29T00:00:00.000Z"
    }
  }
]
```

### 9. 解决告警

**请求:**
```bash
curl -X POST http://127.0.0.1:18023/api/alerts/{alertId}/resolve \
  -H "Content-Type: application/json" \
  -d '{
    "resolvedBy": "admin",
    "resolutionNote": "已排查并修复温度异常问题"
  }'
```

**响应:**
```json
{
  "id": "alert-uuid",
  "deviceId": "device-uuid",
  "ruleId": "rule-uuid",
  "telemetryRecordId": "telemetry-uuid",
  "message": "温度 异常: 45.2 大于 40",
  "status": "RESOLVED",
  "triggeredAt": "2026-04-29T00:00:00.000Z",
  "resolvedAt": "2026-04-29T00:02:00.000Z",
  "createdAt": "2026-04-29T00:00:00.000Z"
}
```

## 数据模型

### Device (设备表)

| 字段 | 类型 | 描述 |
|------|------|------|
| id | String | 主键 UUID |
| deviceCode | String | 设备编号（唯一） |
| name | String | 设备名称 |
| type | String | 设备类型 |
| status | String | 状态 (ACTIVE/DISABLED) |
| lastReportedAt | DateTime | 最后上报时间 |
| createdAt | DateTime | 创建时间 |
| updatedAt | DateTime | 更新时间 |

### TelemetryRecord (遥测记录表)

| 字段 | 类型 | 描述 |
|------|------|------|
| id | String | 主键 UUID |
| deviceId | String | 设备外键 |
| temperature | Float | 温度 |
| humidity | Float | 湿度 |
| battery | Float | 电量 |
| customAttributes | String | 自定义属性 (JSON 字符串) |
| reportedAt | DateTime | 上报时间 |
| createdAt | DateTime | 创建时间 |

### DeviceRule (规则表)

| 字段 | 类型 | 描述 |
|------|------|------|
| id | String | 主键 UUID |
| deviceId | String | 设备外键 |
| name | String | 规则名称 |
| field | String | 规则字段 |
| operator | String | 比较操作符 |
| threshold | Float | 阈值 |
| enabled | Boolean | 是否启用 |
| createdAt | DateTime | 创建时间 |
| updatedAt | DateTime | 更新时间 |

### DeviceAlert (告警表)

| 字段 | 类型 | 描述 |
|------|------|------|
| id | String | 主键 UUID |
| deviceId | String | 设备外键 |
| ruleId | String | 规则外键 |
| telemetryRecordId | String | 遥测记录外键 |
| message | String | 告警消息 |
| status | String | 状态 (ACTIVE/RESOLVED) |
| triggeredAt | DateTime | 触发时间 |
| resolvedAt | DateTime | 解决时间 |
| createdAt | DateTime | 创建时间 |

## 枚举定义

### DeviceStatus (设备状态)

```typescript
enum DeviceStatus {
  ACTIVE = 'ACTIVE',      // 启用
  DISABLED = 'DISABLED',  // 禁用
}
```

### RuleField (规则字段)

```typescript
enum RuleField {
  TEMPERATURE = 'TEMPERATURE',  // 温度
  HUMIDITY = 'HUMIDITY',        // 湿度
  BATTERY = 'BATTERY',          // 电量
}
```

### RuleOperator (比较操作符)

```typescript
enum RuleOperator {
  GREATER_THAN = 'GREATER_THAN',              // 大于
  GREATER_THAN_OR_EQUAL = 'GREATER_THAN_OR_EQUAL', // 大于等于
  LESS_THAN = 'LESS_THAN',                     // 小于
  LESS_THAN_OR_EQUAL = 'LESS_THAN_OR_EQUAL',  // 小于等于
  EQUAL = 'EQUAL',                             // 等于
  NOT_EQUAL = 'NOT_EQUAL',                     // 不等于
}
```

### AlertStatus (告警状态)

```typescript
enum AlertStatus {
  ACTIVE = 'ACTIVE',      // 活动告警
  RESOLVED = 'RESOLVED',  // 已解决
}
```

## 预留模块说明

### 1. MQTT 接入模块 (`src/mqtt/`)

生产级别的 MQTT 遥测接入模块，支持多种消息格式和灵活的配置。

**核心功能:**
- **双模式设备码解析**: 支持从 Topic 中解析设备码或从 Payload 中读取设备码
- **消息格式校验**: 严格的消息格式验证，确保数据质量
- **批量消息处理**: 支持数组格式和 `records` 字段格式的批量消息
- **错误分类日志**: 8 种错误类型分类，便于问题定位
- **启动配置校验**: 启动时验证订阅配置，提前发现问题
- **服务状态监控**: 完整的服务状态跟踪，包括消息统计
- **优雅失败处理**: MQTT 服务启动失败不会影响 HTTP 服务

**配置模式:**

#### 模式 1: 从 Payload 读取设备码（默认）

```env
ENABLE_MQTT=true
MQTT_BROKER_URL=mqtt://localhost:1883
MQTT_TOPICS=devices/+/telemetry
MQTT_DEVICE_CODE_SOURCE=PAYLOAD
MQTT_DEVICE_CODE_FIELD=deviceCode
```

**消息格式:**
```json
{
  "deviceCode": "TEMP-SENSOR-001",
  "temperature": 25.5,
  "humidity": 60,
  "battery": 85
}
```

#### 模式 2: 从 Topic 解析设备码

```env
ENABLE_MQTT=true
MQTT_BROKER_URL=mqtt://localhost:1883
MQTT_TOPICS=devices/+/telemetry
MQTT_DEVICE_CODE_SOURCE=TOPIC
MQTT_TOPIC_PATTERN=devices/+/telemetry
```

**Topic 格式:** `devices/{deviceCode}/telemetry`  
示例: `devices/TEMP-SENSOR-001/telemetry`

**消息格式（无需 deviceCode 字段）:**
```json
{
  "temperature": 25.5,
  "humidity": 60,
  "battery": 85
}
```

#### 批量消息支持

当 `MQTT_ALLOW_BATCH_MESSAGES=true` 时，支持以下批量格式：

**格式 1: 数组格式**
```json
[
  {
    "deviceCode": "TEMP-SENSOR-001",
    "temperature": 25.5,
    "humidity": 60
  },
  {
    "deviceCode": "TEMP-SENSOR-001",
    "temperature": 26.2,
    "humidity": 58
  }
]
```

**格式 2: records 字段格式**
```json
{
  "deviceCode": "TEMP-SENSOR-001",
  "records": [
    {
      "temperature": 25.5,
      "humidity": 60,
      "reportedAt": "2026-04-29T10:00:00.000Z"
    },
    {
      "temperature": 26.2,
      "humidity": 58,
      "reportedAt": "2026-04-29T10:05:00.000Z"
    }
  ]
}
```

**API 端点:**

| 端点 | 方法 | 描述 |
|------|------|------|
| `/health` | GET | 健康检查，包含 MQTT 服务状态 |
| `/mqtt/status` | GET | MQTT 服务详细状态（需 ENABLE_MQTT=true） |

**错误类型说明:**

| 错误类型 | 描述 | 日志级别 |
|----------|------|----------|
| `CONNECTION_ERROR` | MQTT 连接失败 | ERROR |
| `SUBSCRIPTION_ERROR` | 主题订阅失败 | ERROR |
| `MESSAGE_FORMAT_ERROR` | 消息格式错误 | WARN |
| `DEVICE_NOT_FOUND_ERROR` | 设备不存在 | WARN |
| `DEVICE_DISABLED_ERROR` | 设备已被禁用 | WARN |
| `PROCESSING_ERROR` | 消息处理失败 | ERROR |
| `CONFIG_ERROR` | 配置错误 | ERROR |

**使用示例:**

```typescript
import { createMQTTClient, DeviceCodeSource } from './mqtt';

// 创建 MQTT 客户端（简单配置）
const mqttClient = createMQTTClient({
  brokerUrl: 'mqtt://localhost:1883',
  clientId: 'iot-telemetry-api',
  topics: ['devices/+/telemetry'],
});

// 或使用完整配置
const mqttClient = new MQTTClient({
  connection: {
    brokerUrl: 'mqtt://localhost:1883',
    clientId: 'iot-telemetry-api',
    username: 'admin',
    password: 'secret',
    keepalive: 60,
    reconnectPeriod: 1000,
  },
  subscription: {
    topics: ['devices/+/telemetry', 'sensors/#'],
    qos: 1,
  },
  message: {
    deviceCodeSource: DeviceCodeSource.TOPIC,
    topicPattern: 'devices/+/telemetry',
    allowBatchMessages: true,
    validateMessageFormat: true,
  },
});

// 连接并订阅主题
await mqttClient.connect();

// 手动发送测试消息
mqttClient.handleTelemetryMessage(
  'devices/TEMP-SENSOR-001/telemetry',
  JSON.stringify({
    temperature: 25.5,
    humidity: 60,
    battery: 85,
  })
);

// 获取服务状态
const status = mqttClient.getStatus();
console.log('连接状态:', status.connected);
console.log('消息统计:', {
  received: status.messagesReceived,
  processed: status.messagesProcessed,
  failed: status.messagesFailed,
});

// 获取最后错误
const lastError = mqttClient.getLastError();
if (lastError) {
  console.log('最后错误:', lastError.type, lastError.message);
}
```

### 2. 批量上报模块

已集成到遥测服务和路由中。

**API 端点:** `POST /api/telemetry/batch`

**特性:**
- 支持单设备多条遥测记录上报
- 每条记录独立处理规则匹配和告警生成
- 返回详细的处理结果（包含成功/失败状态、规则匹配情况）

### 3. 告警通知模块 (`src/services/notificationService.ts`)

为后续告警通知渠道预留的模块结构。

**支持的通知方式 (预留):**
- 邮件通知
- Webhook 回调
- 短信通知
- 钉钉/企业微信/飞书机器人

**使用方式 (预留):**

```typescript
// 创建通知服务
const notificationService = new NotificationService();

// 注册通知通道
notificationService.registerChannel('webhook', {
  url: 'https://api.example.com/alerts',
  method: 'POST',
});

// 发送告警通知
await notificationService.sendAlertNotification(alert, ['webhook']);
```

### 4. 时序存储模块 (`src/services/timeseriesService.ts`)

为后续高性能时序数据库预留的模块结构。

**支持的时序数据库 (预留):**
- InfluxDB
- TimescaleDB
- Prometheus

**使用方式 (预留):**

```typescript
// 创建时序存储服务
const timeseriesService = new TimeseriesService({
  type: 'influxdb',
  url: 'http://localhost:8086',
  org: 'my-org',
  bucket: 'iot-telemetry',
  token: 'my-token',
});

// 写入遥测数据
await timeseriesService.writeTelemetry(deviceId, telemetry);

// 查询历史数据
const data = await timeseriesService.queryTelemetry(deviceId, {
  startTime: new Date(Date.now() - 24 * 60 * 60 * 1000),
  endTime: new Date(),
  field: 'temperature',
});
```

## 架构设计

### 模块化架构

系统采用分层架构设计，各模块职责清晰：

```
┌─────────────────────────────────────────────────────────────┐
│                         API 层 (Fastify)                      │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐     │
│  │ 设备路由  │ │ 遥测路由  │ │ 规则路由  │ │ 告警路由  │     │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘     │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                        服务层 (Services)                      │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐       │
│  │ DeviceService│ │TelemetryServ │ │RuleEngineServ│       │
│  │  (设备管理)   │ │   ice        │ │   ice        │       │
│  │              │ │  (遥测处理)   │ │  (规则引擎)   │       │
│  └──────────────┘ └──────────────┘ └──────────────┘       │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐       │
│  │ AlertService │ │Notification  │ │TimeseriesSer │       │
│  │  (告警管理)   │ │   Service    │ │   vice       │       │
│  │              │ │  (通知预留)   │ │  (时序预留)   │       │
│  └──────────────┘ └──────────────┘ └──────────────┘       │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                        数据层 (Prisma)                        │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐     │
│  │  Device  │ │Telemetry │ │DeviceRule│ │DeviceAlert│     │
│  │  (设备)   │ │ Record   │ │  (规则)   │ │  (告警)   │     │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘     │
│                        │
│                        ▼
│                  ┌──────────────┐
│                  │   SQLite     │
│                  │  (关系数据库) │
│                  └──────────────┘
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      预留接入层 (Reserved)                    │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐       │
│  │  MQTT 接入   │ │  Webhook 通知 │ │  时序数据库   │       │
│  │  (预留)      │ │  (预留)       │ │  (预留)       │       │
│  └──────────────┘ └──────────────┘ └──────────────┘       │
└─────────────────────────────────────────────────────────────┘
```

### 核心服务职责

1. **DeviceService (设备管理服务)**
   - 设备注册、启用、禁用
   - 设备状态查询
   - 更新设备最后上报时间

2. **TelemetryService (遥测处理服务)**
   - 单条/批量遥测数据处理
   - 协调规则匹配和告警生成
   - 遥测历史查询

3. **RuleEngineService (规则引擎服务)**
   - 规则配置管理
   - 遥测数据规则匹配
   - 支持多种比较操作符

4. **AlertService (告警管理服务)**
   - 告警创建和解决
   - 告警查询

5. **NotificationService (通知服务 - 预留)**
   - 多渠道告警通知
   - Webhook 回调

6. **TimeseriesService (时序服务 - 预留)**
   - 高性能时序数据存储
   - 时序数据查询和聚合

## 测试覆盖

项目包含完整的单元测试，覆盖所有核心功能：

```
Test Files  2 passed
     Tests  28 passed
```

### 测试用例列表

**设备服务测试 (14 个):**
- 创建设备（成功场景）
- 创建设备（编号重复失败）
- 通过编号查找设备（存在）
- 通过编号查找设备（不存在）
- 通过 ID 查找设备（存在）
- 通过 ID 查找设备（不存在）
- 更新最后上报时间
- 禁用设备
- 启用设备
- 获取设备状态（有遥测）
- 获取设备状态（无遥测）
- 获取设备状态（设备不存在）
- 获取设备列表（有设备）
- 获取设备列表（无设备）

**遥测服务测试 (14 个):**
- 成功上报遥测数据并更新设备最后上报时间
- 设备不存在时抛出错误
- 设备被禁用时抛出错误
- 遥测数据命中规则时生成告警
- 遥测数据命中多个规则时生成多个告警
- 规则被禁用时不触发告警
- 支持所有比较操作符（大于等于、小于等于、等于、不等于）
- 获取遥测历史记录
- 支持分页和时间范围过滤
- 获取最新遥测（有数据）
- 获取最新遥测（无数据）

## 命令速查

| 命令 | 描述 |
|------|------|
| `npm install` | 安装依赖 |
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 编译 TypeScript |
| `npm start` | 启动生产服务器 |
| `npm test` | 运行所有测试 |
| `npm run test:watch` | 运行测试（监听模式） |
| `npm run test:coverage` | 运行测试并生成覆盖率报告 |
| `npx prisma generate` | 生成 Prisma 客户端 |
| `npx prisma migrate dev` | 运行开发环境迁移 |
| `npx prisma studio` | 启动 Prisma 数据库管理界面 |

## 注意事项

1. **SQLite 兼容性**: 由于 SQLite 不支持枚举和 JSON 类型，本项目使用 String 类型存储枚举值，并在代码层面进行验证。

2. **测试隔离**: 测试使用 `beforeEach` 钩子清理数据库，确保测试之间相互独立。

3. **预留模块**: MQTT 接入、告警通知、时序存储模块当前为预留结构，可根据实际需求进行扩展。

4. **批量上报**: 批量上报接口支持单设备多条记录上报，每条记录独立处理规则匹配和告警生成。

## 许可证

MIT License
