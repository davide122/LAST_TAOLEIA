import "server-only";
import nodemailer from "nodemailer";

export function smtpTransport() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) return null;
  const port = Number(process.env.SMTP_PORT) || 587;
  return { from: { name: "Taoleia", address: user }, client: nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com", port, secure: port === 465,
    auth: { user, pass }, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000,
  }) };
}
