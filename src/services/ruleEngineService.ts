import { DeviceRule, PrismaClient } from '@prisma/client';
import prisma from '../lib/prisma';
import { TelemetryData, RuleMatchResult, CreateRuleRequest, RuleField, RuleOperator } from '../types';

export class RuleEngineService {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = prisma;
  }

  private evaluateRule(
    value: number,
    operator: RuleOperator,
    threshold: number
  ): boolean {
    switch (operator) {
      case RuleOperator.GREATER_THAN:
        return value > threshold;
      case RuleOperator.LESS_THAN:
        return value < threshold;
      case RuleOperator.GREATER_THAN_OR_EQUAL:
        return value >= threshold;
      case RuleOperator.LESS_THAN_OR_EQUAL:
        return value <= threshold;
      case RuleOperator.EQUAL:
        return value === threshold;
      case RuleOperator.NOT_EQUAL:
        return value !== threshold;
      default:
        return false;
    }
  }

  private getFieldValue(telemetry: TelemetryData, field: RuleField): number | undefined {
    switch (field) {
      case RuleField.TEMPERATURE:
        return telemetry.temperature;
      case RuleField.HUMIDITY:
        return telemetry.humidity;
      case RuleField.BATTERY:
        return telemetry.battery;
      default:
        return undefined;
    }
  }

  private getFieldName(field: RuleField): string {
    switch (field) {
      case RuleField.TEMPERATURE:
        return '温度';
      case RuleField.HUMIDITY:
        return '湿度';
      case RuleField.BATTERY:
        return '电量';
      default:
        return '未知';
    }
  }

  private getOperatorDescription(operator: RuleOperator): string {
    switch (operator) {
      case RuleOperator.GREATER_THAN:
        return '大于';
      case RuleOperator.LESS_THAN:
        return '小于';
      case RuleOperator.GREATER_THAN_OR_EQUAL:
        return '大于等于';
      case RuleOperator.LESS_THAN_OR_EQUAL:
        return '小于等于';
      case RuleOperator.EQUAL:
        return '等于';
      case RuleOperator.NOT_EQUAL:
        return '不等于';
      default:
        return '未知';
    }
  }

  private generateMessage(
    rule: DeviceRule,
    actualValue: number
  ): string {
    const fieldName = this.getFieldName(rule.field as RuleField);
    const operatorDesc = this.getOperatorDescription(rule.operator as RuleOperator);
    return `${fieldName} 异常: ${actualValue} ${operatorDesc} ${rule.threshold}`;
  }

  async evaluateTelemetry(
    deviceId: string,
    telemetry: TelemetryData
  ): Promise<RuleMatchResult[]> {
    const rules = await this.prisma.deviceRule.findMany({
      where: {
        deviceId,
        enabled: true,
      },
    });

    const matches: RuleMatchResult[] = [];

    for (const rule of rules) {
      const value = this.getFieldValue(telemetry, rule.field as RuleField);

      if (value === undefined) {
        continue;
      }

      if (this.evaluateRule(value, rule.operator as RuleOperator, rule.threshold)) {
        matches.push({
          ruleId: rule.id,
          ruleName: rule.name,
          field: rule.field as RuleField,
          operator: rule.operator as RuleOperator,
          threshold: rule.threshold,
          actualValue: value,
          message: this.generateMessage(rule, value),
        });
      }
    }

    return matches;
  }

  async createRule(deviceId: string, request: CreateRuleRequest): Promise<DeviceRule> {
    return this.prisma.deviceRule.create({
      data: {
        deviceId,
        name: request.name,
        field: request.field,
        operator: request.operator,
        threshold: request.threshold,
        enabled: true,
        deduplicationWindowSeconds: request.deduplicationWindowSeconds,
      },
    });
  }

  async updateRuleDeduplicationWindow(
    ruleId: string,
    deduplicationWindowSeconds: number | null
  ): Promise<DeviceRule> {
    return this.prisma.deviceRule.update({
      where: { id: ruleId },
      data: {
        deduplicationWindowSeconds,
      },
    });
  }

  async getRulesByDeviceId(deviceId: string): Promise<DeviceRule[]> {
    return this.prisma.deviceRule.findMany({
      where: { deviceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateRule(
    ruleId: string,
    data: Partial<{ enabled: boolean; threshold: number; deduplicationWindowSeconds: number | null }>
  ): Promise<DeviceRule> {
    return this.prisma.deviceRule.update({
      where: { id: ruleId },
      data,
    });
  }

  async deleteRule(ruleId: string): Promise<DeviceRule> {
    return this.prisma.deviceRule.delete({
      where: { id: ruleId },
    });
  }
}

export const ruleEngineService = new RuleEngineService();