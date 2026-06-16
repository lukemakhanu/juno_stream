// Package email sends content notifications via SMTP.
// Falls back to console logging when SMTP credentials are not configured.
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

type Config struct {
	Host     string
	Port     string
	User     string
	Password string
	From     string
}

type Notifier struct {
	cfg          Config
	notifyEmails []string
}

func New(cfg Config, notifyEmails []string) *Notifier {
	if cfg.Port == "" {
		cfg.Port = "587"
	}
	return &Notifier{cfg: cfg, notifyEmails: notifyEmails}
}

// SendNewShow emails all configured recipients about a newly published show.
// Silently skips if SMTP is not configured or no recipients are set.
func (n *Notifier) SendNewShow(title, tagline, posterURL, showURL string) {
	if len(n.notifyEmails) == 0 {
		return
	}
	if n.cfg.Host == "" || n.cfg.User == "" || n.cfg.Password == "" {
		log.Printf("[NEW SHOW EMAIL] title=%q tagline=%q url=%s", title, tagline, showURL)
		return
	}

	subject := "New on Juno Stage: " + title
	plain := fmt.Sprintf("New show published on Juno Stage:\n\n%s\n%s\n\nWatch now: %s\n", title, tagline, showURL)
	html := buildNewShowHTML(title, tagline, posterURL, showURL)

	addr := n.cfg.Host + ":" + n.cfg.Port
	auth := smtp.PlainAuth("", n.cfg.User, n.cfg.Password, n.cfg.Host)
	sender := extractAddress(n.cfg.From)

	for _, to := range n.notifyEmails {
		msg := buildMIME(n.cfg.From, to, subject, plain, html)
		if err := smtp.SendMail(addr, auth, sender, []string{to}, msg); err != nil {
			log.Printf("email: failed to send new-show notification to %s: %v", to, err)
		}
	}
}

func buildNewShowHTML(title, tagline, posterURL, showURL string) string {
	poster := ""
	if posterURL != "" {
		poster = fmt.Sprintf(`<img src="%s" alt="%s" style="width:100%%;max-width:280px;border-radius:8px;display:block;margin:0 auto 24px;" />`, posterURL, title)
	}
	return fmt.Sprintf(`<!DOCTYPE html>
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
          <td style="padding:40px;text-align:center;">
            <p style="margin:0 0 8px;font-size:13px;color:#606078;text-transform:uppercase;letter-spacing:0.1em;">Now Streaming</p>
            %s
            <h1 style="margin:0 0 12px;font-size:28px;font-weight:700;color:#f4f0e8;">%s</h1>
            <p style="margin:0 0 28px;font-size:15px;color:#a0a0b8;line-height:1.7;">%s</p>
            <table cellpadding="0" cellspacing="0" style="margin:0 auto;">
              <tr>
                <td style="background:linear-gradient(135deg,#e8c84a,#d4af37);border-radius:6px;">
                  <a href="%s" style="display:inline-block;padding:14px 36px;font-size:15px;font-weight:700;color:#0a0a0f;text-decoration:none;letter-spacing:0.05em;">Watch now</a>
                </td>
              </tr>
            </table>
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
</html>`, poster, title, tagline, showURL, time.Now().Year())
}

func buildMIME(from, to, subject, plain, html string) []byte {
	var buf bytes.Buffer
	buf.WriteString("From: " + from + "\r\n")
	buf.WriteString("To: " + to + "\r\n")
	buf.WriteString("Subject: " + subject + "\r\n")
	buf.WriteString("MIME-Version: 1.0\r\n")

	mw := multipart.NewWriter(&buf)
	buf.WriteString("Content-Type: multipart/alternative; boundary=\"" + mw.Boundary() + "\"\r\n\r\n")

	ph, _ := mw.CreatePart(textproto.MIMEHeader{
		"Content-Type":              {"text/plain; charset=UTF-8"},
		"Content-Transfer-Encoding": {"quoted-printable"},
	})
	qw := quotedprintable.NewWriter(ph)
	_, _ = qw.Write([]byte(plain))
	_ = qw.Close()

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

func extractAddress(from string) string {
	if i := strings.Index(from, "<"); i >= 0 {
		return strings.TrimSuffix(from[i+1:], ">")
	}
	return from
}
