import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job } from 'bullmq';
import { createTransport, type Transporter } from 'nodemailer';

import { EMAIL_QUEUE, EmailMessage } from './mail.constants';

@Processor(EMAIL_QUEUE)
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);
  private readonly transport: Transporter;
  private readonly from: string;

  constructor(config: ConfigService) {
    super();
    this.transport = createTransport({
      host: config.get<string>('MAIL_HOST', 'localhost'),
      port: config.get<number>('MAIL_PORT', 1025),
      secure: false,
    });
    this.from = config.get<string>('MAIL_FROM', 'no-reply@pharmacy-fefo.test');
  }

  async process(job: Job<EmailMessage>): Promise<void> {
    const { to, subject, text, html } = job.data;
    await this.transport.sendMail({ from: this.from, to, subject, text, html });
    this.logger.log(`Sent "${subject}" to ${to}`);
  }
}
