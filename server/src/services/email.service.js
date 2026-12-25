'use strict';

const nodemailer = require('nodemailer');
const config = require('../config/env');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  const options = {
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
  };
  if (config.smtp.user) {
    options.auth = { user: config.smtp.user, pass: config.smtp.pass };
  }
  transporter = nodemailer.createTransport(options);
  return transporter;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

function emailLayout({ preheader, heading, bodyHtml, ctaLabel, ctaUrl, footnote }) {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f4f3ee;font-family:Manrope,'Segoe UI',Arial,sans-serif;color:#1c2a26;">
    <span style="display:none;font-size:1px;color:#f4f3ee;">${escapeHtml(preheader)}</span>
    <div style="padding:36px 16px;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e7e6df;border-radius:20px;overflow:hidden;">
        <div style="background:#13231e;padding:22px 30px;color:#ffffff;font-size:21px;font-weight:800;letter-spacing:-0.03em;">vaultly<span style="color:#d9f27a;">.</span></div>
        <div style="padding:34px 30px 28px;">
          <h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;letter-spacing:-0.03em;color:#13231e;">${escapeHtml(heading)}</h1>
          <div style="font-size:15px;line-height:1.7;color:#4a5a55;">${bodyHtml}</div>
          ${ctaUrl ? `<div style="margin:26px 0 8px;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#14624e;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 22px;border-radius:12px;">${escapeHtml(ctaLabel)}</a></div>` : ''}
          ${footnote ? `<p style="margin:22px 0 0;font-size:13px;line-height:1.6;color:#7a8782;">${footnote}</p>` : ''}
        </div>
        <div style="padding:18px 30px;border-top:1px solid #ecebe5;font-size:12px;color:#8a958f;">Vaultly · Secure file sharing and simple cloud storage</div>
      </div>
    </div>
  </body>
</html>`;
}

/** Returns { delivered, reason? }. Never throws; callers decide what to tell the user. */
async function sendMail({ to, subject, html, text }) {
  if (!config.emailConfigured) {
    if (!config.isProduction) {
      console.log(`[email:dev] Email not sent (SMTP is not configured).\n  To: ${to}\n  Subject: ${subject}\n  ${text.replace(/\n/g, '\n  ')}`);
    } else {
      console.error('[email] SMTP is not configured; email was not sent.');
    }
    return { delivered: false, reason: 'not_configured' };
  }

  try {
    const info = await getTransporter().sendMail({ from: config.smtp.from, to, subject, html, text });
    const accepted = Array.isArray(info?.accepted) ? info.accepted.map(String) : [];
    if (accepted.length === 0 || !accepted.some((value) => value.toLowerCase() === String(to).toLowerCase())) {
      console.error('[email] SMTP did not accept the recipient:', to);
      return { delivered: false, reason: 'not_accepted' };
    }
    return { delivered: true };
  } catch (error) {
    console.error('[email] Send failed:', error.message);
    // Allow a later retry with fresh settings after a failure.
    transporter = null;
    return { delivered: false, reason: 'send_failed' };
  }
}

async function sendPasswordResetEmail({ user, resetUrl }) {
  const expires = config.passwordResetTtlMinutes;
  const subject = 'Reset your Vaultly password';
  const text = `Hi ${user.name},\n\nWe received a request to reset your Vaultly password. Open this link within ${expires} minutes:\n${resetUrl}\n\nIf you did not ask for this, you can ignore this email. Your password will stay the same.\n\n— Vaultly`;
  const html = emailLayout({
    preheader: 'Reset your Vaultly password',
    heading: 'Let’s get you back in',
    bodyHtml: `<p style="margin:0 0 12px;">Hi ${escapeHtml(user.name)},</p>
      <p style="margin:0 0 12px;">We received a request to reset your Vaultly password. This link is valid for ${expires} minutes and can be used once.</p>`,
    ctaLabel: 'Reset my password',
    ctaUrl: resetUrl,
    footnote: 'If you did not ask for this, ignore this email. Your password will stay the same.',
  });
  return sendMail({ to: user.email, subject, html, text });
}

async function sendShareEmail({ to, senderName, fileName, fileSize, link, message, expiresAt, passwordProtected }) {
  const subject = `${senderName} shared “${fileName}” with you on Vaultly`;
  const expiryText = expiresAt ? `This link expires on ${new Date(expiresAt).toUTCString()}.` : 'This link does not expire.';
  const passwordText = passwordProtected
    ? 'This file is protected with a password. Ask the sender for it separately.'
    : 'No password is needed.';
  const safeMessage = message ? `<div style="margin:0 0 18px;padding:14px 16px;background:#f4f6f2;border-left:3px solid #14624e;border-radius:0 10px 10px 0;white-space:pre-wrap;">${escapeHtml(message)}</div>` : '';
  const text = `${senderName} shared a file with you on Vaultly.\n\nFile: ${fileName} (${formatBytes(fileSize)})\n${expiryText}\n${passwordText}${message ? `\n\nMessage from ${senderName}:\n${message}` : ''}\n\nOpen the secure link:\n${link}\n\n— Vaultly`;
  const html = emailLayout({
    preheader: `${senderName} shared ${fileName} with you`,
    heading: `${senderName} shared a file with you`,
    bodyHtml: `<p style="margin:0 0 16px;">${escapeHtml(senderName)} sent you a secure link on Vaultly.</p>
      <div style="margin:0 0 18px;padding:16px 18px;border:1px solid #e7e6df;border-radius:14px;background:#faf9f6;">
        <div style="font-weight:700;color:#13231e;font-size:16px;word-break:break-word;">${escapeHtml(fileName)}</div>
        <div style="margin-top:4px;font-size:13px;color:#7a8782;">${escapeHtml(formatBytes(fileSize))} · ${escapeHtml(expiryText)}</div>
      </div>
      ${safeMessage}
      <p style="margin:0;">${escapeHtml(passwordText)}</p>`,
    ctaLabel: 'Open secure link',
    ctaUrl: link,
    footnote: 'Vaultly links are served through a private download page. Never share your password by email.',
  });
  return sendMail({ to, subject, html, text });
}

module.exports = { sendPasswordResetEmail, sendShareEmail };
