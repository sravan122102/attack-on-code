export async function sendPasswordResetEmail(params) {
  const fromAddress =
    process.env['MAIL_FROM']?.trim() || 'Attack on Code <no-reply@attackoncode.local>';
  const subject = 'Reset your Attack on Code password';
  const textBody = [
    `Hi ${params.fullName},`,
    '',
    'We received a request to reset your Attack on Code password.',
    `Open the link below within ${params.expiresMinutes} minutes to set a new password:`,
    '',
    params.resetUrl,
    '',
    'This link can only be used once. If you did not request a password reset, you can safely ignore this email.',
  ].join('\n');

  const resendKey = process.env['RESEND_API_KEY']?.trim();
  if (resendKey) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [params.toEmail],
        subject,
        text: textBody,
      }),
    });
    if (!resp.ok) {
      console.error('Resend email dispatch failed with status:', resp.status);
      return { delivered: false, provider: 'resend' };
    }
    return { delivered: true, provider: 'resend' };
  }

  const smtpHost = process.env['SMTP_HOST']?.trim();
  const smtpUser = process.env['SMTP_USER']?.trim();
  const smtpPass = process.env['SMTP_PASS']?.trim();
  const smtpPort = Number(process.env['SMTP_PORT']) || 587;

  if (smtpHost && smtpUser && smtpPass) {
    const nodemailerMod = await import('nodemailer');
    const nodemailer = nodemailerMod.default || nodemailerMod;
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    await transporter.sendMail({
      from: fromAddress,
      to: params.toEmail,
      subject,
      text: textBody,
    });
    return { delivered: true, provider: 'smtp' };
  }

  console.warn(
    'Password reset requested, but neither RESEND_API_KEY nor SMTP_HOST/SMTP_USER/SMTP_PASS is configured in environment secrets.'
  );
  return { delivered: false, provider: 'unconfigured' };
}
