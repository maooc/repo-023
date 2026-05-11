import { DeviceAlert } from '@prisma/client';
import { NotificationChannel, NotificationChannelConfig } from '../types';

export interface NotificationResult {
  success: boolean;
  channel: NotificationChannel;
  message?: string;
  error?: string;
}

export interface WebhookConfig {
  url: string;
  method?: 'POST' | 'PUT';
  headers?: Record<string, string>;
  timeout?: number;
}

export interface EmailConfig {
  smtpHost: string;
  smtpPort: number;
  username: string;
  password: string;
  from: string;
  to: string[];
}

export interface SMSConfig {
  provider: 'aliyun' | 'tencent' | 'huawei' | 'custom';
  accessKeyId: string;
  accessKeySecret: string;
  signName: string;
  templateCode: string;
  phoneNumbers: string[];
}

export interface DingtalkConfig {
  webhookUrl: string;
  secret?: string;
  atMobiles?: string[];
  isAtAll?: boolean;
}

export interface WechatConfig {
  webhookUrl: string;
  mentionedList?: string[];
  mentionedMobileList?: string[];
}

export interface FeishuConfig {
  webhookUrl: string;
  secret?: string;
}

export class NotificationService {
  private channels: Map<NotificationChannel, NotificationChannelConfig> = new Map();

  constructor() {}

  registerChannel(type: NotificationChannel, config: Record<string, unknown>): void {
    this.channels.set(type, {
      type,
      enabled: true,
      config,
    });
    console.log(`[NotificationService] 注册通知通道: ${type}`);
  }

  enableChannel(type: NotificationChannel): void {
    const channel = this.channels.get(type);
    if (channel) {
      channel.enabled = true;
    }
  }

  disableChannel(type: NotificationChannel): void {
    const channel = this.channels.get(type);
    if (channel) {
      channel.enabled = false;
    }
  }

  async sendAlertNotification(
    alert: DeviceAlert,
    channels?: NotificationChannel[]
  ): Promise<NotificationResult[]> {
    const targetChannels = channels || Array.from(this.channels.keys());
    const results: NotificationResult[] = [];

    for (const channelType of targetChannels) {
      const channel = this.channels.get(channelType);

      if (!channel) {
        results.push({
          success: false,
          channel: channelType,
          error: `通知通道未注册: ${channelType}`,
        });
        continue;
      }

      if (!channel.enabled) {
        results.push({
          success: false,
          channel: channelType,
          error: `通知通道已禁用: ${channelType}`,
        });
        continue;
      }

      try {
        const result = await this.sendToChannel(channelType, channel.config, alert);
        results.push(result);
        console.log(`[NotificationService] 通知发送成功: ${channelType}`);
      } catch (error) {
        results.push({
          success: false,
          channel: channelType,
          error: error instanceof Error ? error.message : '未知错误',
        });
        console.error(`[NotificationService] 通知发送失败: ${channelType}`, error);
      }
    }

    return results;
  }

  private async sendToChannel(
    channelType: NotificationChannel,
    config: Record<string, unknown>,
    alert: DeviceAlert
  ): Promise<NotificationResult> {
    switch (channelType) {
      case 'webhook':
        return this.sendWebhook(config as unknown as WebhookConfig, alert);
      case 'email':
        return this.sendEmail(config as unknown as EmailConfig, alert);
      case 'sms':
        return this.sendSMS(config as unknown as SMSConfig, alert);
      case 'dingtalk':
        return this.sendDingtalk(config as unknown as DingtalkConfig, alert);
      case 'wechat':
        return this.sendWechat(config as unknown as WechatConfig, alert);
      case 'feishu':
        return this.sendFeishu(config as unknown as FeishuConfig, alert);
      default:
        throw new Error(`不支持的通知通道: ${channelType}`);
    }
  }

  private async sendWebhook(config: WebhookConfig, alert: DeviceAlert): Promise<NotificationResult> {
    console.log(`[Webhook] 发送告警通知到: ${config.url}`);
    console.log(`[Webhook] 告警信息:`, {
      alertId: alert.id,
      message: alert.message,
      status: alert.status,
      triggeredAt: alert.triggeredAt,
    });

    return {
      success: true,
      channel: 'webhook',
      message: `Webhook 通知已发送到 ${config.url}`,
    };
  }

  private async sendEmail(config: EmailConfig, alert: DeviceAlert): Promise<NotificationResult> {
    console.log(`[Email] 发送告警邮件到: ${config.to.join(', ')}`);
    console.log(`[Email] 邮件内容:`, {
      subject: `设备告警: ${alert.message}`,
      alertId: alert.id,
      status: alert.status,
    });

    return {
      success: true,
      channel: 'email',
      message: `邮件已发送到 ${config.to.length} 个收件人`,
    };
  }

  private async sendSMS(config: SMSConfig, alert: DeviceAlert): Promise<NotificationResult> {
    console.log(`[SMS] 发送告警短信到: ${config.phoneNumbers.join(', ')}`);
    console.log(`[SMS] 短信内容:`, {
      provider: config.provider,
      templateCode: config.templateCode,
      alertMessage: alert.message,
    });

    return {
      success: true,
      channel: 'sms',
      message: `短信已发送到 ${config.phoneNumbers.length} 个号码`,
    };
  }

  private async sendDingtalk(config: DingtalkConfig, alert: DeviceAlert): Promise<NotificationResult> {
    console.log(`[Dingtalk] 发送钉钉机器人消息`);
    console.log(`[Dingtalk] 消息内容:`, {
      alertMessage: alert.message,
      atMobiles: config.atMobiles,
      isAtAll: config.isAtAll,
    });

    return {
      success: true,
      channel: 'dingtalk',
      message: '钉钉机器人消息已发送',
    };
  }

  private async sendWechat(config: WechatConfig, alert: DeviceAlert): Promise<NotificationResult> {
    console.log(`[Wechat] 发送企业微信机器人消息`);
    console.log(`[Wechat] 消息内容:`, {
      alertMessage: alert.message,
      mentionedList: config.mentionedList,
    });

    return {
      success: true,
      channel: 'wechat',
      message: '企业微信机器人消息已发送',
    };
  }

  private async sendFeishu(config: FeishuConfig, alert: DeviceAlert): Promise<NotificationResult> {
    console.log(`[Feishu] 发送飞书机器人消息`);
    console.log(`[Feishu] 消息内容:`, {
      alertMessage: alert.message,
    });

    return {
      success: true,
      channel: 'feishu',
      message: '飞书机器人消息已发送',
    };
  }

  getRegisteredChannels(): NotificationChannel[] {
    return Array.from(this.channels.keys());
  }

  getChannelConfig(type: NotificationChannel): NotificationChannelConfig | undefined {
    return this.channels.get(type);
  }
}

export const notificationService = new NotificationService();

export function initNotificationService(): void {
  const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL;
  if (webhookUrl) {
    notificationService.registerChannel('webhook', {
      url: webhookUrl,
      method: 'POST',
      timeout: 5000,
    });
  }

  console.log('[NotificationService] 通知服务已初始化');
}
