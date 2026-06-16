// Package email provides email delivery for the identity service.
// Configure via SMTP_* env vars; falls back to console logging when unconfigured.
package email

import (
	"bytes"
	"fmt"
	"log"
	"mime/multipart"
	"mime/quotedprintable"
	"net/smtp"
	"net/textproto"
	"strings"
	"time"
)

// Mailer sends transactional emails.
type Mailer interface {
	SendPasswordReset(toEmail, firstName, resetURL string) error
	SendWelcome(toEmail, firstName string) error
	SendNewShow(toEmail, firstName, showTitle, posterURL string) error
}

// Config holds SMTP connection details read from environment variables.
type Config struct {
	Host     string // SMTP_HOST
	Port     string // SMTP_PORT  (default "587")
	User     string // SMTP_USER
	Password string // SMTP_PASSWORD
	From     string // SMTP_FROM  e.g. "JUNO Stage <no-reply@example.com>"
}

// New returns an SMTPMailer when credentials are configured, otherwise a
// ConsoleMailer that prints the reset link to stdout (handy in dev).
func New(cfg Config) Mailer {
	if cfg.Host == "" || cfg.User == "" || cfg.Password == "" {
		log.Printf("email: SMTP not configured — falling back to console mailer")
		return &ConsoleMailer{}
	}
	if cfg.Port == "" {
		cfg.Port = "587"
	}
	return &SMTPMailer{cfg: cfg}
}

// ── SMTP mailer ───────────────────────────────────────────────────────────────

type SMTPMailer struct{ cfg Config }

func (m *SMTPMailer) SendPasswordReset(toEmail, firstName, resetURL string) error {
	subject := "Reset your Juno Stage password"
	plain := buildPlainReset(firstName, resetURL)
	html := buildHTMLReset(firstName, resetURL)

	msg := buildMIME(m.cfg.From, toEmail, subject, plain, html)

	addr := m.cfg.Host + ":" + m.cfg.Port
	auth := smtp.PlainAuth("", m.cfg.User, m.cfg.Password, m.cfg.Host)
	return smtp.SendMail(addr, auth, extractAddress(m.cfg.From), []string{toEmail}, msg)
}

func (m *SMTPMailer) SendWelcome(toEmail, firstName string) error {
	subject := "Welcome to Juno Stage"
	plain := fmt.Sprintf("Hi %s,\n\nYour account is ready. Start watching now.\n\n— The Juno Stage Team\n", firstName)
	html := fmt.Sprintf(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Welcome to Juno Stage</title></head>
<body style="margin:0;padding:0;background:#0a0a0f;font-family:'Georgia',serif;">
  <table width="100%%" cellpadding="0" cellspacing="0" style="background:#0a0a0f;padding:40px 0;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#111118;border:1px solid #2a2a3a;border-radius:12px;overflow:hidden;max-width:560px;width:100%%;">
        <tr>
          <td style="background:linear-gradient(135deg,#1a1a2e,#0f0f1a);padding:32px 40px;text-align:center;border-bottom:1px solid rgba(212,175,55,0.2);">
            <span style="font-size:22px;font-weight:700;letter-spacing:0.08em;color:#d4af37;">JUNO ✦ STAGE</span>
          </td>
        </tr>
        <tr>
          <td style="padding:40px;">
            <h1 style="margin:0 0 16px;font-size:24px;font-weight:700;color:#f4f0e8;">Hi %s,</h1>
            <p style="margin:0 0 24px;font-size:15px;color:#a0a0b8;line-height:1.7;">
              Your account is ready. Start watching now.
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 40px;border-top:1px solid #1e1e2e;text-align:center;">
            <p style="margin:0;font-size:12px;color:#404058;">© %d Juno Stage. Theatre, streamed.</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`, firstName, time.Now().Year())

	msg := buildMIME(m.cfg.From, toEmail, subject, plain, html)
	addr := m.cfg.Host + ":" + m.cfg.Port
	auth := smtp.PlainAuth("", m.cfg.User, m.cfg.Password, m.cfg.Host)
	return smtp.SendMail(addr, auth, extractAddress(m.cfg.From), []string{toEmail}, msg)
}

func (m *SMTPMailer) SendNewShow(toEmail, firstName, showTitle, posterURL string) error {
	subject := "New on Juno Stage: " + showTitle
	plain := fmt.Sprintf("Hi %s,\n\n%s is now available on Juno Stage. Start watching now.\n\n— The Juno Stage Team\n", firstName, showTitle)
	html := fmt.Sprintf(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>New on Juno Stage</title></head>
<body style="margin:0;padding:0;background:#0a0a0f;font-family:'Georgia',serif;">
  <table width="100%%" cellpadding="0" cellspacing="0" style="background:#0a0a0f;padding:40px 0;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#111118;border:1px solid #2a2a3a;border-radius:12px;overflow:hidden;max-width:560px;width:100%%;">
        <tr>
          <td style="background:linear-gradient(135deg,#1a1a2e,#0f0f1a);padding:32px 40px;text-align:center;border-bottom:1px solid rgba(212,175,55,0.2);">
            <span style="font-size:22px;font-weight:700;letter-spacing:0.08em;color:#d4af37;">JUNO ✦ STAGE</span>
          </td>
        </tr>
        <tr>
          <td style="padding:40px;">
            <h1 style="margin:0 0 16px;font-size:24px;font-weight:700;color:#f4f0e8;">Hi %s,</h1>
            <p style="margin:0 0 16px;font-size:15px;color:#a0a0b8;line-height:1.7;">
              <strong style="color:#f4f0e8;">%s</strong> is now available on Juno Stage.
            </p>
            %s
          </td>
        </tr>
        <tr>
          <td style="padding:20px 40px;border-top:1px solid #1e1e2e;text-align:center;">
            <p style="margin:0;font-size:12px;color:#404058;">© %d Juno Stage. Theatre, streamed.</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
		firstName, showTitle,
		func() string {
			if posterURL != "" {
				return fmt.Sprintf(`<img src="%s" alt="%s" style="width:100%%;max-width:200px;border-radius:6px;display:block;margin:0 0 24px;" />`, posterURL, showTitle)
			}
			return ""
		}(),
		time.Now().Year())

	msg := buildMIME(m.cfg.From, toEmail, subject, plain, html)
	addr := m.cfg.Host + ":" + m.cfg.Port
	auth := smtp.PlainAuth("", m.cfg.User, m.cfg.Password, m.cfg.Host)
	return smtp.SendMail(addr, auth, extractAddress(m.cfg.From), []string{toEmail}, msg)
}

// ── Console mailer (dev / unconfigured) ──────────────────────────────────────

type ConsoleMailer struct{}

func (m *ConsoleMailer) SendPasswordReset(toEmail, firstName, resetURL string) error {
	log.Printf("[PASSWORD RESET] to=%s name=%s url=%s", toEmail, firstName, resetURL)
	return nil
}

func (m *ConsoleMailer) SendWelcome(toEmail, firstName string) error {
	log.Printf("[email] welcome → %s", toEmail)
	return nil
}

func (m *ConsoleMailer) SendNewShow(toEmail, firstName, showTitle, posterURL string) error {
	log.Printf("[email] new_show → %s title=%q", toEmail, showTitle)
	return nil
}

// ── Email content ─────────────────────────────────────────────────────────────

func buildPlainReset(firstName, resetURL string) string {
	return fmt.Sprintf(`Hi %s,

We received a request to reset your Juno Stage password.

Reset your password here (link expires in 1 hour):
%s

If you didn't request this, you can safely ignore this email.

— The Juno Stage Team
`, firstName, resetURL)
}

func buildHTMLReset(firstName, resetURL string) string {
	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset your password</title>
</head>
<body style="margin:0;padding:0;background:#0a0a0f;font-family:'Georgia',serif;">
  <table width="100%%" cellpadding="0" cellspacing="0" style="background:#0a0a0f;padding:40px 0;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#111118;border:1px solid #2a2a3a;border-radius:12px;overflow:hidden;max-width:560px;width:100%%;">

        <!-- Header -->
        <tr>
          <td style="background:linear-gradient(135deg,#1a1a2e,#0f0f1a);padding:32px 40px;text-align:center;border-bottom:1px solid rgba(212,175,55,0.2);">
            <span style="font-size:22px;font-weight:700;letter-spacing:0.08em;color:#d4af37;">JUNO ✦ STAGE</span>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:40px;">
            <h1 style="margin:0 0 16px;font-size:24px;font-weight:700;color:#f4f0e8;">Hi %s,</h1>
            <p style="margin:0 0 24px;font-size:15px;color:#a0a0b8;line-height:1.7;">
              We received a request to reset the password on your Juno Stage account.
              Click the button below to choose a new password. The link expires in&nbsp;<strong style="color:#f4f0e8;">1&nbsp;hour</strong>.
            </p>

            <!-- CTA button -->
            <table cellpadding="0" cellspacing="0" style="margin:0 auto 32px;">
              <tr>
                <td style="background:linear-gradient(135deg,#e8c84a,#d4af37);border-radius:6px;">
                  <a href="%s"
                     style="display:inline-block;padding:14px 36px;font-size:15px;font-weight:700;color:#0a0a0f;text-decoration:none;letter-spacing:0.05em;">
                    Reset password
                  </a>
                </td>
              </tr>
            </table>

            <p style="margin:0 0 8px;font-size:13px;color:#606078;">
              If the button doesn't work, copy and paste this URL into your browser:
            </p>
            <p style="margin:0 0 32px;font-size:12px;word-break:break-all;">
              <a href="%s" style="color:#d4af37;text-decoration:none;">%s</a>
            </p>

            <p style="margin:0;font-size:13px;color:#606078;line-height:1.6;">
              If you didn't request a password reset you can safely ignore this email —
              your password will not change.
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="padding:20px 40px;border-top:1px solid #1e1e2e;text-align:center;">
            <p style="margin:0;font-size:12px;color:#404058;">
              © %d Juno Stage. Theatre, streamed.
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`, firstName, resetURL, resetURL, resetURL, time.Now().Year())
}

// ── MIME helpers ──────────────────────────────────────────────────────────────

func buildMIME(from, to, subject, plain, html string) []byte {
	var buf bytes.Buffer

	buf.WriteString("From: " + from + "\r\n")
	buf.WriteString("To: " + to + "\r\n")
	buf.WriteString("Subject: " + subject + "\r\n")
	buf.WriteString("MIME-Version: 1.0\r\n")

	mw := multipart.NewWriter(&buf)
	buf.WriteString("Content-Type: multipart/alternative; boundary=\"" + mw.Boundary() + "\"\r\n\r\n")

	// Plain text part
	ph, _ := mw.CreatePart(textproto.MIMEHeader{
		"Content-Type":              {"text/plain; charset=UTF-8"},
		"Content-Transfer-Encoding": {"quoted-printable"},
	})
	qw := quotedprintable.NewWriter(ph)
	_, _ = qw.Write([]byte(plain))
	_ = qw.Close()

	// HTML part
	hh, _ := mw.CreatePart(textproto.MIMEHeader{
		"Content-Type":              {"text/html; charset=UTF-8"},
		"Content-Transfer-Encoding": {"quoted-printable"},
	})
	qw2 := quotedprintable.NewWriter(hh)
	_, _ = qw2.Write([]byte(html))
	_ = qw2.Close()

	_ = mw.Close()
	return buf.Bytes()
}

// extractAddress strips the display name from "Name <addr>" → "addr".
func extractAddress(from string) string {
	if i := strings.Index(from, "<"); i >= 0 {
		return strings.TrimSuffix(from[i+1:], ">")
	}
	return from
}
