import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { RuleField, RuleOperator, CreateRuleRequest } from '../types';
import { ruleEngineService } from '../services/ruleEngineService';
import { deviceService } from '../services/deviceService';

const createRuleSchema = z.object({
  name: z.string().min(1, '规则名称不能为空'),
  field: z.enum([RuleField.TEMPERATURE, RuleField.HUMIDITY, RuleField.BATTERY], {
    errorMap: () => ({ message: '无效的规则字段，必须是 TEMPERATURE, HUMIDITY, 或 BATTERY' }),
  }),
  operator: z.enum([
    RuleOperator.GREATER_THAN,
    RuleOperator.LESS_THAN,
    RuleOperator.GREATER_THAN_OR_EQUAL,
    RuleOperator.LESS_THAN_OR_EQUAL,
    RuleOperator.EQUAL,
    RuleOperator.NOT_EQUAL,
  ], {
    errorMap: () => ({ message: '无效的操作符' }),
  }),
  threshold: z.number(),
  deduplicationWindowSeconds: z.number().int().min(0).optional(),
});

const updateRuleSchema = z.object({
  enabled: z.boolean().optional(),
  threshold: z.number().optional(),
  deduplicationWindowSeconds: z.number().int().min(0).nullable().optional(),
});

const deviceIdSchema = z.object({
  deviceId: z.string().uuid('无效的设备ID'),
});

const ruleIdSchema = z.object({
  ruleId: z.string().uuid('无效的规则ID'),
});

export async function ruleRoutes(fastify: FastifyInstance) {
  fastify.post(
    '/device/:deviceId',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = deviceIdSchema.parse(request.params);
        const body = createRuleSchema.parse(request.body);

        const device = await deviceService.findById(params.deviceId);
        if (!device) {
          return reply.status(404).send({ error: '设备不存在' });
        }

        const requestData: CreateRuleRequest = {
          name: body.name,
          field: body.field,
          operator: body.operator,
          threshold: body.threshold,
          deduplicationWindowSeconds: body.deduplicationWindowSeconds,
        };

        const rule = await ruleEngineService.createRule(params.deviceId, requestData);
        return reply.status(201).send(rule);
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

        const device = await deviceService.findById(params.deviceId);
        if (!device) {
          return reply.status(404).send({ error: '设备不存在' });
        }

        const rules = await ruleEngineService.getRulesByDeviceId(params.deviceId);
        return reply.send(rules);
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

  fastify.put(
    '/:ruleId',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = ruleIdSchema.parse(request.params);
        const body = updateRuleSchema.parse(request.body);

        const updateData: Partial<{ enabled: boolean; threshold: number; deduplicationWindowSeconds: number | null }> = {};
        if (body.enabled !== undefined) {
          updateData.enabled = body.enabled;
        }
        if (body.threshold !== undefined) {
          updateData.threshold = body.threshold;
        }
        if (body.deduplicationWindowSeconds !== undefined) {
          updateData.deduplicationWindowSeconds = body.deduplicationWindowSeconds;
        }

        const rule = await ruleEngineService.updateRule(params.ruleId, updateData);
        return reply.send(rule);
      } catch (error) {
        if (error instanceof z.ZodError) {
          return reply.status(400).send({
            error: '验证失败',
            details: error.errors,
          });
        }
        if (error instanceof Error && error.message.includes('Record to update not found')) {
          return reply.status(404).send({ error: '规则不存在' });
        }
        return reply.status(500).send({ error: '内部服务器错误' });
      }
    }
  );

  fastify.delete(
    '/:ruleId',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = ruleIdSchema.parse(request.params);

        const rule = await ruleEngineService.deleteRule(params.ruleId);
        return reply.send({
          success: true,
          message: '规则已删除',
          rule,
        });
      } catch (error) {
        if (error instanceof z.ZodError) {
          return reply.status(400).send({
            error: '验证失败',
            details: error.errors,
          });
        }
        if (error instanceof Error && error.message.includes('Record to delete does not exist')) {
          return reply.status(404).send({ error: '规则不存在' });
        }
        return reply.status(500).send({ error: '内部服务器错误' });
      }
    }
  );
}