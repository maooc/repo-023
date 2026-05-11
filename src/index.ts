import fastify from 'fastify';
import { deviceRoutes } from './routes/devices';
import { telemetryRoutes } from './routes/telemetry';
import { ruleRoutes } from './routes/rules';
import { alertRoutes } from './routes/alerts';
import { initNotificationService } from './services/notificationService';
import { startMQTTService, stopMQTTService, getMQTTStatus } from './mqtt';
import { startTimeseriesService, stopTimeseriesService } from './services/timeseriesService';

const PORT = parseInt(process.env.PORT || '3000', 10);
const ENABLE_MQTT = process.env.ENABLE_MQTT === 'true';
const ENABLE_TIMESERIES = process.env.ENABLE_TIMESERIES === 'true';

const app = fastify({
  logger: true,
});

app.register(deviceRoutes, { prefix: '/api/devices' });
app.register(telemetryRoutes, { prefix: '/api/telemetry' });
app.register(ruleRoutes, { prefix: '/api/rules' });
app.register(alertRoutes, { prefix: '/api/alerts' });

app.get('/health', async (request, reply) => {
  const mqttStatus = getMQTTStatus();
  const mqttHealth = ENABLE_MQTT 
    ? {
        enabled: true,
        connected: mqttStatus.status?.connected || false,
        initializationError: mqttStatus.initializationError?.message || null,
        lastError: mqttStatus.status?.lastError?.message || null,
        messagesReceived: mqttStatus.status?.messagesReceived || 0,
        messagesProcessed: mqttStatus.status?.messagesProcessed || 0,
        messagesFailed: mqttStatus.status?.messagesFailed || 0,
      }
    : { enabled: false };

  return reply.send({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'iot-telemetry-api',
    services: {
      mqtt: mqttHealth,
      timeseries: { enabled: ENABLE_TIMESERIES },
    },
  });
});

app.get('/mqtt/status', async (request, reply) => {
  if (!ENABLE_MQTT) {
    return reply.status(404).send({
      error: 'MQTT service is not enabled',
      message: 'Set ENABLE_MQTT=true to enable MQTT service',
    });
  }

  const mqttStatus = getMQTTStatus();
  return reply.send({
    connected: mqttStatus.status?.connected || false,
    connectionTime: mqttStatus.status?.connectionTime?.toISOString() || null,
    subscriptions: mqttStatus.status?.subscriptions || [],
    statistics: {
      messagesReceived: mqttStatus.status?.messagesReceived || 0,
      messagesProcessed: mqttStatus.status?.messagesProcessed || 0,
      messagesFailed: mqttStatus.status?.messagesFailed || 0,
    },
    lastError: mqttStatus.status?.lastError 
      ? {
          type: mqttStatus.status.lastError.type,
          message: mqttStatus.status.lastError.message,
          timestamp: mqttStatus.status.lastError.timestamp.toISOString(),
          details: mqttStatus.status.lastError.details,
        }
      : null,
    initializationError: mqttStatus.initializationError
      ? {
          message: mqttStatus.initializationError.message,
          stack: mqttStatus.initializationError.stack,
        }
      : null,
  });
});

async function initOptionalServices(): Promise<void> {
  initNotificationService();

  if (ENABLE_MQTT) {
    console.log('[Startup] 正在启动 MQTT 服务...');
    try {
      await startMQTTService();
      console.log('[Startup] MQTT 服务启动成功');
    } catch (error) {
      console.error('[Startup] MQTT 服务启动失败:', error);
    }
  } else {
    console.log('[Startup] MQTT 服务已禁用 (设置 ENABLE_MQTT=true 启用)');
  }

  if (ENABLE_TIMESERIES) {
    console.log('[Startup] 正在启动时序存储服务...');
    try {
      await startTimeseriesService();
      console.log('[Startup] 时序存储服务启动成功');
    } catch (error) {
      console.error('[Startup] 时序存储服务启动失败:', error);
    }
  } else {
    console.log('[Startup] 时序存储服务已禁用 (设置 ENABLE_TIMESERIES=true 启用)');
  }
}

async function shutdown(): Promise<void> {
  console.log('[Shutdown] 正在关闭服务...');

  if (ENABLE_MQTT) {
    try {
      await stopMQTTService();
      console.log('[Shutdown] MQTT 服务已关闭');
    } catch (error) {
      console.error('[Shutdown] MQTT 服务关闭失败:', error);
    }
  }

  if (ENABLE_TIMESERIES) {
    try {
      await stopTimeseriesService();
      console.log('[Shutdown] 时序存储服务已关闭');
    } catch (error) {
      console.error('[Shutdown] 时序存储服务关闭失败:', error);
    }
  }

  try {
    await app.close();
    console.log('[Shutdown] HTTP 服务已关闭');
  } catch (error) {
    console.error('[Shutdown] HTTP 服务关闭失败:', error);
  }

  process.exit(0);
}

const start = async () => {
  try {
    await initOptionalServices();

    await app.listen({ port: PORT, host: '0.0.0.0' });
    console.log(`🚀 服务器启动在 http://localhost:${PORT}`);
    console.log(`📚 API 端点:`);
    console.log(`   - GET  /health - 健康检查`);
    console.log(`   - POST /api/devices - 注册设备`);
    console.log(`   - GET  /api/devices - 获取设备列表`);
    console.log(`   - GET  /api/devices/:id - 获取设备详情`);
    console.log(`   - GET  /api/devices/code/:deviceCode - 通过编号获取设备`);
    console.log(`   - GET  /api/devices/:id/status - 获取设备状态（含最近遥测）`);
    console.log(`   - POST /api/devices/:id/disable - 禁用设备`);
    console.log(`   - POST /api/devices/:id/enable - 启用设备`);
    console.log(`   - POST /api/telemetry - 上报遥测数据`);
    console.log(`   - POST /api/telemetry/batch - 批量上报遥测数据`);
    console.log(`   - GET  /api/telemetry/device/:deviceId - 获取设备遥测历史`);
    console.log(`   - GET  /api/telemetry/device/:deviceId/latest - 获取设备最新遥测`);
    console.log(`   - POST /api/rules/device/:deviceId - 创建设备规则`);
    console.log(`   - GET  /api/rules/device/:deviceId - 获取设备规则列表`);
    console.log(`   - PUT  /api/rules/:ruleId - 更新规则`);
    console.log(`   - DELETE /api/rules/:ruleId - 删除规则`);
    console.log(`   - GET  /api/alerts - 获取所有活动告警`);
    console.log(`   - GET  /api/alerts/device/:deviceId - 获取设备告警`);
    console.log(`   - GET  /api/alerts/:alertId - 获取告警详情`);
    console.log(`   - POST /api/alerts/:alertId/resolve - 解决告警`);
    console.log(`\n🔧 可选服务状态:`);
    console.log(`   - MQTT 服务: ${ENABLE_MQTT ? '已启用' : '已禁用'}`);
    console.log(`   - 时序存储服务: ${ENABLE_TIMESERIES ? '已启用' : '已禁用'}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

start();
