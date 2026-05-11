import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { deviceService } from '../services/deviceService';
import { CreateDeviceRequest } from '../types';

const createDeviceSchema = z.object({
  deviceCode: z.string().min(1, '设备编号不能为空'),
  name: z.string().min(1, '设备名称不能为空'),
  type: z.string().min(1, '设备类型不能为空'),
});

const deviceIdSchema = z.object({
  id: z.string().uuid('无效的设备ID'),
});

export async function deviceRoutes(fastify: FastifyInstance) {
  fastify.post(
    '/',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const body = createDeviceSchema.parse(request.body);
        const requestData: CreateDeviceRequest = {
          deviceCode: body.deviceCode,
          name: body.name,
          type: body.type,
        };
        const device = await deviceService.create(requestData);
        return reply.status(201).send(device);
      } catch (error) {
        if (error instanceof z.ZodError) {
          return reply.status(400).send({
            error: '验证失败',
            details: error.errors,
          });
        }
        if (error instanceof Error) {
          return reply.status(400).send({ error: error.message });
        }
        return reply.status(500).send({ error: '内部服务器错误' });
      }
    }
  );

  fastify.get(
    '/',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const devices = await deviceService.list();
        return reply.send(devices);
      } catch (error) {
        return reply.status(500).send({ error: '内部服务器错误' });
      }
    }
  );

  fastify.get(
    '/:id',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = deviceIdSchema.parse(request.params);
        const device = await deviceService.findById(params.id);
        if (!device) {
          return reply.status(404).send({ error: '设备不存在' });
        }
        return reply.send(device);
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
    '/code/:deviceCode',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const { deviceCode } = request.params as { deviceCode: string };
        const device = await deviceService.findByDeviceCode(deviceCode);
        if (!device) {
          return reply.status(404).send({ error: '设备不存在' });
        }
        return reply.send(device);
      } catch (error) {
        return reply.status(500).send({ error: '内部服务器错误' });
      }
    }
  );

  fastify.get(
    '/:id/status',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = deviceIdSchema.parse(request.params);
        const deviceStatus = await deviceService.getDeviceWithLastTelemetry(params.id);
        if (!deviceStatus) {
          return reply.status(404).send({ error: '设备不存在' });
        }
        return reply.send(deviceStatus);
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
    '/:id/disable',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = deviceIdSchema.parse(request.params);
        const device = await deviceService.findById(params.id);
        if (!device) {
          return reply.status(404).send({ error: '设备不存在' });
        }
        const updatedDevice = await deviceService.disable(params.id);
        return reply.send(updatedDevice);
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
    '/:id/enable',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = deviceIdSchema.parse(request.params);
        const device = await deviceService.findById(params.id);
        if (!device) {
          return reply.status(404).send({ error: '设备不存在' });
        }
        const updatedDevice = await deviceService.enable(params.id);
        return reply.send(updatedDevice);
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