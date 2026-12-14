import nodemailer from 'nodemailer';

export interface OtpEmailResult {
  deliveredVia: 'smtp' | 'sandbox';
  recipient: string;
  sandboxOtp?: string;
  note: string;
}

function isSmtpConfigured(): boolean {
  return Boolean(
    process.env['SMTP_HOST'] && process.env['SMTP_USER'] && process.env['SMTP_PASS'],
  );
}

export async function sendRegistrationOtpEmail(params: {
  to: string;
  otp: string;
  portalRole: 'COMPANY' | 'VENDOR';
  entityName: string;
}): Promise<OtpEmailResult> {
  const roleLabel = params.portalRole === 'COMPANY' ? 'Company Portal' : 'Vendor Portal';
  const subject = `VendorPulse Verification Code: ${params.otp}`;
  const textBody = [
    `Hello ${params.entityName || 'Partner'},`,
    '',
    `Your VendorPulse (${roleLabel}) registration verification code is: ${params.otp}`,
    '',
    'This 6-digit OTP expires in 10 minutes. Do not share this code with anyone.',
    '',
    '— VendorPulse Platform',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; color: #0f172a;">
      <h2 style="margin: 0 0 8px; font-size: 18px;">VendorPulse Email Verification</h2>
      <p style="margin: 0 0 16px; font-size: 14px; color: #475569;">
        Use the 6-digit verification code below to complete your <strong>${roleLabel}</strong> registration for <strong>${params.entityName.replace(/[<>&"]/g, '')}</strong>:
      </p>
      <div style="padding: 16px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 6px; font-family: monospace;">
        ${params.otp}
      </div>
      <p style="margin: 16px 0 0; font-size: 12px; color: #64748b;">
        This code expires in 10 minutes. If you did not request this registration, you can safely ignore this email.
      </p>
    </div>
  `;

  if (isSmtpConfigured()) {
    const port = Number(process.env['SMTP_PORT'] || 587);
    const transporter = nodemailer.createTransport({
      host: process.env['SMTP_HOST'],
      port,
      secure: port === 465,
      auth: {
        user: process.env['SMTP_USER'],
        pass: process.env['SMTP_PASS'],
      },
    });

    await transporter.sendMail({
      from: process.env['SMTP_FROM'] || process.env['SMTP_USER'],
      to: params.to,
      subject,
      text: textBody,
      html: htmlBody,
    });

    return {
      deliveredVia: 'smtp',
      recipient: params.to,
      note: `Verification code sent to ${params.to}.`,
    };
  }

  // Zero-config hackathon/local fallback when SMTP environment variables are not configured
  console.log(
    `[VendorPulse OTP Sandbox] ${params.portalRole} registration OTP for ${params.to}: ${params.otp}`,
  );

  return {
    deliveredVia: 'sandbox',
    recipient: params.to,
    sandboxOtp: params.otp,
    note: 'SMTP is not configured in .env — showing simulated email inbox code for local/hackathon verification.',
  };
}
