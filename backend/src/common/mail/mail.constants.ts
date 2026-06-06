export const EMAIL_QUEUE = 'email';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}
