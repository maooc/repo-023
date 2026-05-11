import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { telemetryService } from '../services/telemetryService';
import { deviceService } from '../services/deviceService';
import { TelemetryData, TelemetryBatchRecord } from '../types';

const telemetrySchema = z.object({
  deviceCode: z.string().min(1, '设备编号不能为空'),
  temperature: z.number().optional(),
  humidity: z.number().optional(),
  battery: z.number().optional(),
  customAttributes: z.record(z.unknown()).optional(),
  reportedAt: z.string().datetime().optional(),
});

const telemetryRecordSchema = z.object({
  temperature: z.number().optional(),
  humidity: z.number().optional(),
  battery: z.number().optional(),
  customAttributes: z.record(z.unknown()).optional(),
  reportedAt: z.string().datetime().optional(),
});

const batchTelemetrySchema = z.object({
  deviceCode: z.string().min(1, '设备编号不能为空'),
  records: z.array(telemetryRecordSchema).min(1, '至少需要一条遥测记录').max(1000, '最多支持 1000 条记录'),
});

const telemetryHistorySchema = z.object({
  limit: z.coerce.number().min(1).max(1000).optional().default(100),
  offset: z.coerce.number().min(0).optional().default(0),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
});

const deviceIdSchema = z.object({
  deviceId: z.string().uuid('无效的设备ID'),
});

export async function telemetryRoutes(fastify: FastifyInstance) {
  fastify.post(
    '/',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const body = telemetrySchema.parse(request.body);
        
        const telemetryData: TelemetryData = {
          temperature: body.temperature,
          humidity: body.humidity,
          battery: body.battery,
          customAttributes: body.customAttributes,
          reportedAt: body.reportedAt ? new Date(body.reportedAt) : undefined,
        };

        const result = await telemetryService.processTelemetry(
          body.deviceCode,
          telemetryData
        );

        return reply.status(201).send({
          success: true,
          telemetry: result.telemetryRecord,
          ruleMatches: result.ruleMatches,
          alertsCount: result.alertsCount,
          newAlertsCount: result.newAlertsCount,
          deduplicatedCount: result.deduplicatedCount,
          alertResults: result.alertResults,
        });
      } catch (error) {
        if (error instanceof z.ZodError) {
          return reply.status(400).send({
            error: '验证失败',
            details: error.errors,
          });
        }
        if (error instanceof Error) {
          if (error.message.includes('不存在')) {
            return reply.status(404).send({ error: error.message });
          }
          if (error.message.includes('已被禁用')) {
            return reply.status(403).send({ error: error.message });
          }
          return reply.status(400).send({ error: error.message });
        }
        return reply.status(500).send({ error: '内部服务器错误' });
      }
    }
  );

  fastify.post(
    '/batch',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const body = batchTelemetrySchema.parse(request.body);

        const records: TelemetryBatchRecord[] = body.records.map((r) => ({
          ...r,
          reportedAt: r.reportedAt ? new Date(r.reportedAt) : undefined,
        }));

        const result = await telemetryService.processBatchTelemetry(
          body.deviceCode,
          records
        );

        return reply.status(201).send(result);
      } catch (error) {
        if (error instanceof z.ZodError) {
          return reply.status(400).send({
            error: '验证失败',
            details: error.errors,
          });
        }
        if (error instanceof Error) {
          if (error.message.includes('不存在')) {
            return reply.status(404).send({ error: error.message });
          }
          if (error.message.includes('已被禁用')) {
            return reply.status(403).send({ error: error.message });
          }
          return reply.status(400).send({ error: error.message });
        }
        return reply.status(500).send({ error: '内部服务器错误' });
      }
    }
  );

  fastify.get(
    '/device/:deviceId',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = deviceIdSchema.parse(request.params);
        const query = telemetryHistorySchema.parse(request.query);

        const device = await deviceService.findById(params.deviceId);
        if (!device) {
          return reply.status(404).send({ error: '设备不存在' });
        }

        const history = await telemetryService.getTelemetryHistory(
          params.deviceId,
          {
            limit: query.limit,
            offset: query.offset,
            startTime: query.startTime ? new Date(query.startTime) : undefined,
            endTime: query.endTime ? new Date(query.endTime) : undefined,
          }
        );

        return reply.send(history);
      } catch (error) {
        if (error instanceof z.ZodError) {
          return reply.status(400).send({
            error: '验证失败',
            details: error.errors,
          });
        }
        return reply.status(500).send({ error: '内部服务器错误' });
      }
    }
  );

  fastify.get(
    '/device/:deviceId/latest',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = deviceIdSchema.parse(request.params);

        const device = await deviceService.findById(params.deviceId);
        if (!device) {
          return reply.status(404).send({ error: '设备不存在' });
        }

        const latest = await telemetryService.getLatestTelemetry(params.deviceId);
        
        if (!latest) {
          return reply.status(404).send({ error: '没有遥测数据' });
        }

        return reply.send(latest);
      } catch (error) {
        if (error instanceof z.ZodError) {
          return reply.status(400).send({
            error: '验证失败',
            details: error.errors,
          });
        }
        return reply.status(500).send({ error: '内部服务器错误' });
      }
    }
  );
}