import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { AlertStatus, AlertQueryParams } from '../types';
import { alertService } from '../services/alertService';

const deviceIdSchema = z.object({
  deviceId: z.string().uuid('无效的设备ID'),
}).strict();

const alertIdSchema = z.object({
  alertId: z.string().uuid('无效的告警ID'),
}).strict();

const resolveAlertSchema = z.object({
  resolvedBy: z.string().optional(),
  resolutionNote: z.string().optional(),
}).strict();

const alertQuerySchema = z.object({
  status: z.enum([AlertStatus.ACTIVE, AlertStatus.RESOLVED]).optional(),
  deviceId: z.string().uuid('无效的设备ID').optional(),
  ruleId: z.string().uuid('无效的规则ID').optional(),
  triggeredAfter: z.coerce.date().optional(),
  triggeredBefore: z.coerce.date().optional(),
  resolvedAfter: z.coerce.date().optional(),
  resolvedBefore: z.coerce.date().optional(),
}).strict();

const batchResolveAlertsSchema = z.object({
  alertIds: z.array(z.string().uuid('无效的告警ID')).min(1, '至少需要一个告警ID'),
  resolvedBy: z.string().optional(),
  resolutionNote: z.string().optional(),
}).strict();

export async function alertRoutes(fastify: FastifyInstance) {
  fastify.get(
    '/',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const query = alertQuerySchema.parse(request.query);
        
        const params: AlertQueryParams = {};
        if (query.status !== undefined) {
          params.status = query.status;
        } else {
          params.status = AlertStatus.ACTIVE;
        }
        if (query.deviceId) params.deviceId = query.deviceId;
        if (query.ruleId) params.ruleId = query.ruleId;
        if (query.triggeredAfter) params.triggeredAfter = query.triggeredAfter;
        if (query.triggeredBefore) params.triggeredBefore = query.triggeredBefore;
        if (query.resolvedAfter) params.resolvedAfter = query.resolvedAfter;
        if (query.resolvedBefore) params.resolvedBefore = query.resolvedBefore;

        const alerts = await alertService.getAlerts(params);
        return reply.send(alerts);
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
    '/device/:deviceId',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = deviceIdSchema.parse(request.params);
        const query = alertQuerySchema.parse(request.query);

        const alerts = await alertService.getAlertsByDeviceId(
          params.deviceId,
          query.status
        );

        return reply.send(alerts);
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
    '/:alertId',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = alertIdSchema.parse(request.params);

        const alert = await alertService.getAlertById(params.alertId);
        if (!alert) {
          return reply.status(404).send({ error: '告警不存在' });
        }

        return reply.send(alert);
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

  fastify.post(
    '/:alertId/resolve',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = alertIdSchema.parse(request.params);
        
        let bodyData: { resolvedBy?: string; resolutionNote?: string } = {};
        
        if (request.body !== undefined && request.body !== null) {
          const bodyResult = resolveAlertSchema.safeParse(request.body);
          
          if (!bodyResult.success) {
            const hasUnrecognizedKeys = bodyResult.error.errors.some(
              e => e.code === 'unrecognized_keys'
            );
            
            if (hasUnrecognizedKeys) {
              return reply.status(400).send({
                error: '验证失败',
                details: bodyResult.error.errors,
              });
            }
            
            const isInvalidTypeError = bodyResult.error.errors.some(
              e => e.code === 'invalid_type' && e.path.length === 0
            );
            
            if (isInvalidTypeError && (request.body === undefined || request.body === null)) {
              bodyData = {};
            } else {
              return reply.status(400).send({
                error: '验证失败',
                details: bodyResult.error.errors,
              });
            }
          } else {
            bodyData = bodyResult.data;
          }
        }

        const alert = await alertService.getAlertById(params.alertId);
        if (!alert) {
          return reply.status(404).send({ error: '告警不存在' });
        }

        const resolvedAlert = await alertService.resolveAlert(
          params.alertId,
          {
            resolvedBy: bodyData.resolvedBy,
            resolutionNote: bodyData.resolutionNote,
          }
        );
        return reply.send(resolvedAlert);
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

  fastify.post(
    '/batch-resolve',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const body = batchResolveAlertsSchema.parse(request.body);

        const result = await alertService.resolveAlerts(
          body.alertIds,
          {
            resolvedBy: body.resolvedBy,
            resolutionNote: body.resolutionNote,
          }
        );

        if (result.failedCount > 0) {
          return reply.status(207).send(result);
        }

        return reply.send(result);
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