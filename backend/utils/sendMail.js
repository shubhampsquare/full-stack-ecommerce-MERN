const nodemailer = require('nodemailer')

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email'

// Brevo works over HTTPS. Render's free plan blocks the SMTP ports Gmail needs.
const sendWithBrevo = async ({ from, to, subject, text }) => {
  const response = await fetch(BREVO_URL, {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY.trim(),
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: 'ShopFlick', email: from },
      to: [{ email: to }],
      subject,
      textContent: text,
    }),
    signal: AbortSignal.timeout(15000),
  })

  if (!response.ok) {
    const detail = await response.json().catch(() => ({}))
    throw new Error(`Brevo ${response.status}: ${detail.message || 'request failed'}`)
  }
}

const sendWithGmail = (mail) =>
  nodemailer
    .createTransport({
      service: 'gmail',
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
      connectionTimeout: 15000,
    })
    .sendMail(mail)

// Uses Brevo when BREVO_API_KEY is set, otherwise Gmail
const sendMail = async ({ to, subject, text }) => {
  const mail = { from: process.env.EMAIL_FROM || process.env.EMAIL_USER, to, subject, text }
  await (process.env.BREVO_API_KEY ? sendWithBrevo(mail) : sendWithGmail(mail))
}

module.exports = { sendMail }
