import nodemailer from "nodemailer";
import crypto from "node:crypto";

function getWebBase() {
  return (process.env.NEXORA_ACCOUNT_URL || "https://bnexora7-eng.github.io/nexora-business/account/").replace(/\/$/, "");
}

function getTestTransport() {
  return nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
}

function getSmtpFallbackConfig() {
  const user = String(process.env.SMTP_USER || "").trim();
  const password = String(process.env.SMTP_APP_PASSWORD || "");
  if (!user || !password) return null;
  const host = String(process.env.SMTP_HOST || "smtp.gmail.com").trim();
  const rawPort = String(process.env.SMTP_PORT || "465").trim();
  const port = Number(rawPort);
  const secureSetting = process.env.SMTP_SECURE;
  if (!host || /\s/.test(host) || !/^\d{1,5}$/.test(rawPort) ||
      !Number.isInteger(port) || port < 1 || port > 65535 ||
      (secureSetting !== undefined && secureSetting !== "true" && secureSetting !== "false")) {
    throw Object.assign(new Error("Authenticated SMTP fallback configuration is invalid."), { statusCode: 503 });
  }
  const secure = secureSetting === undefined ? port === 465 : secureSetting === "true";
  return {
    host,
    port,
    secure,
    user,
    password,
    from: String(process.env.SMTP_FROM || user).trim()
  };
}

async function sendViaSmtp(message) {
  const config = getSmtpFallbackConfig();
  if (!config) return null;
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    // Never transmit SMTP credentials or account messages over a plaintext connection.
    requireTLS: !config.secure,
    tls: { minVersion: "TLSv1.2" },
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000
  });
  try {
    const result = await transporter.sendMail({
      from: config.from.includes("<") ? config.from : "ALPINOSS <" + config.from + ">",
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html
    });
    console.log("ALPINOSS email accepted by authenticated SMTP:", result.messageId || "message ID unavailable");
    return { messageId: result.messageId };
  } catch (error) {
    console.error("ALPINOSS authenticated SMTP delivery failed:", error.code || error.name || "Error");
    throw Object.assign(new Error("Authenticated SMTP email delivery failed."), { statusCode: 502 });
  } finally {
    transporter.close();
  }
}

async function sendEmail(message) {
  // Local tests may render messages without contacting an external provider.
  if (process.env.NODE_ENV === "test" && process.env.SMTP_TEST_MODE === "true") {
    return await getTestTransport().sendMail({
      from: "ALPINOSS <test@nexora.invalid>",
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html
    });
  }

  // Resend is preferred when a verified production sender is configured.
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    const sender = String(process.env.RESEND_FROM || "").trim() || "onboarding@resend.dev";
    const usesTestSender = sender === "onboarding@resend.dev";
    if (usesTestSender && process.env.RESEND_ALLOW_TEST_SENDER !== "true") {
      const fallback = await sendViaSmtp(message);
      if (fallback) {
        console.warn("Resend test sender is not production-ready; using authenticated SMTP fallback.");
        return fallback;
      }
      throw Object.assign(new Error("Resend is configured with its test sender. Set RESEND_FROM to an address on a verified domain or configure authenticated SMTP before enabling account emails."), { statusCode: 503 });
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      let response;
      try {
        response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          signal: controller.signal,
          headers: { "Authorization": "Bearer " + resendKey, "accept": "application/json", "content-type": "application/json" },
          body: JSON.stringify({
            from: sender.includes("<") ? sender : "ALPINOSS <" + sender + ">",
            to: [message.to],
            subject: message.subject,
            text: message.text,
            html: message.html
          })
        });
      } catch (error) {
        console.error("Resend email request failed:", error.name || "NetworkError");
        const fallback = await sendViaSmtp(message);
        if (fallback) {
          console.warn("Resend request failed; authenticated SMTP fallback accepted the message.");
          return fallback;
        }
        throw Object.assign(new Error("Resend email request failed; authenticated SMTP fallback is unavailable."), { statusCode: 502 });
      }
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error("Resend email API rejected message:", response.status, result.name || result.statusCode || "unknown error");
        const fallback = await sendViaSmtp(message);
        if (fallback) {
          console.warn("Resend rejected the message; authenticated SMTP fallback accepted it.");
          return fallback;
        }
        throw Object.assign(new Error("Resend email API rejected the message (HTTP " + response.status + ")."), { statusCode: 502 });
      }
      console.log("ALPINOSS email accepted by Resend:", result.id || "message ID unavailable");
      return { messageId: result.id };
    } finally {
      clearTimeout(timeout);
    }
  }

  const apiKey = process.env.BREVO_API_KEY;
  const sender = process.env.BREVO_FROM;
  if (!apiKey) {
    const fallback = await sendViaSmtp(message);
    if (fallback) return fallback;
    throw Object.assign(new Error("Transactional email is not configured: BREVO_API_KEY or authenticated SMTP credentials are required."), { statusCode: 503 });
  }
  if (!sender) {
    const fallback = await sendViaSmtp(message);
    if (fallback) return fallback;
    throw Object.assign(new Error("Transactional email is not configured: BREVO_FROM must be a verified sender or authenticated SMTP credentials must be configured."), { statusCode: 503 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    let response;
    try {
      response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        signal: controller.signal,
        headers: { "api-key": apiKey, "accept": "application/json", "content-type": "application/json" },
        body: JSON.stringify({
          sender: { name: "ALPINOSS", email: sender },
          to: [{ email: message.to }],
          subject: message.subject,
          textContent: message.text,
          htmlContent: message.html
        })
      });
    } catch (error) {
      console.error("Brevo email request failed:", error.name || "NetworkError");
      const fallback = await sendViaSmtp(message);
      if (fallback) {
        console.warn("Brevo request failed; authenticated SMTP fallback accepted the message.");
        return fallback;
      }
      throw Object.assign(new Error("Brevo email request failed; authenticated SMTP fallback is unavailable."), { statusCode: 502 });
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("Brevo email API rejected message:", response.status, result.message || result.code || "unknown error");
      const fallback = await sendViaSmtp(message);
      if (fallback) {
        console.warn("Brevo rejected the message; authenticated SMTP fallback accepted it.");
        return fallback;
      }
      throw Object.assign(new Error("Brevo email API rejected the message (HTTP " + response.status + ")."), { statusCode: 502 });
    }
    console.log("ALPINOSS email accepted by Brevo:", result.messageId || "message ID unavailable");
    return { messageId: result.messageId };
  } finally {
    clearTimeout(timeout);
  }
}
export function createActionToken() {
  return crypto.randomBytes(32).toString("base64url");
}
export function hashActionToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function sendVerificationEmail(email, token) {
  const url = getWebBase() + "/verify.html?token=" + encodeURIComponent(token);
  return await sendEmail({
    to: email,
    subject: "Confirm your ALPINOSS email address",
    text: "Welcome to ALPINOSS. Confirm your email address using this link (valid for 24 hours): " + url + "\n\nIf you did not create this account, you can ignore this message.",
    html: '<div style="font-family:Arial,sans-serif;background:#07111f;color:#eff6ff;padding:32px"><div style="max-width:560px;margin:auto;background:#102238;border:1px solid #29435d;border-radius:16px;padding:28px"><h1 style="letter-spacing:4px">ALPINOSS</h1><h2>Confirm your email address</h2><p>One more step to activate your ALPINOSS account.</p><p><a href="' + url + '" style="display:inline-block;background:#4b8dff;color:#061923;padding:13px 20px;border-radius:8px;text-decoration:none;font-weight:bold">VERIFY EMAIL</a></p><p style="color:#a8b8ca;font-size:13px">This link expires in 24 hours. If you did not create this account, ignore this email.</p></div></div>'
  });
}

export async function sendEmailChangeVerification(email, token) {
  const url = getWebBase() + "/change-email.html?token=" + encodeURIComponent(token);
  return await sendEmail({
    to: email,
    subject: "Confirm your new ALPINOSS email address",
    text: "Confirm your new ALPINOSS email address using this link (valid for 24 hours): " + url + "\n\nIf you did not request this change, ignore this message. Your current email remains active.",
    html: '<div style="font-family:Arial,sans-serif;background:#07111f;color:#eff6ff;padding:32px"><div style="max-width:560px;margin:auto;background:#102238;border:1px solid #29435d;border-radius:16px;padding:28px"><h1>ALPINOSS</h1><h2>Confirm your new email</h2><p>Confirm this address to complete the account email change.</p><p><a href="' + url + '" style="display:inline-block;background:#4b8dff;color:#061923;padding:13px 20px;border-radius:8px;text-decoration:none;font-weight:bold">CONFIRM EMAIL</a></p><p style="color:#a8b8ca;font-size:13px">This link expires in 24 hours. Your current email remains active until confirmation.</p></div></div>'
  });
}

export async function sendPasswordResetEmail(email, token) {
  const url = getWebBase() + "/reset-password.html?token=" + encodeURIComponent(token);
  return await sendEmail({
    to: email,
    subject: "Reset your ALPINOSS password",
    text: "Use this link to choose a new ALPINOSS password (valid for 1 hour): " + url + "\n\nIf you did not request this, ignore this message.",
    html: '<div style="font-family:Arial,sans-serif;background:#07111f;color:#eff6ff;padding:32px"><div style="max-width:560px;margin:auto;background:#102238;border:1px solid #29435d;border-radius:16px;padding:28px"><h1 style="letter-spacing:4px">ALPINOSS</h1><h2>Password reset</h2><p>Choose a new password using the secure link below.</p><p><a href="' + url + '" style="display:inline-block;background:#4b8dff;color:#061923;padding:13px 20px;border-radius:8px;text-decoration:none;font-weight:bold">RESET PASSWORD</a></p><p style="color:#a8b8ca;font-size:13px">This link expires in 1 hour. If you did not request this, ignore this email.</p></div></div>'
  });
}
