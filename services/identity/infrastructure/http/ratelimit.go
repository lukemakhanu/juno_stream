package http

import (
	"net/http"
	"strings"
	"sync"
	"time"
)

// tokenBucket is a simple token bucket for a single IP.
type tokenBucket struct {
	mu       sync.Mutex
	tokens   float64
	maxBurst float64
	rate     float64 // tokens per second
	lastSeen time.Time
}

func newBucket(rate float64, burst int) *tokenBucket {
	return &tokenBucket{
		tokens:   float64(burst),
		maxBurst: float64(burst),
		rate:     rate,
		lastSeen: time.Now(),
	}
}

// allow returns true if the request should be allowed, consuming one token.
func (b *tokenBucket) allow() bool {
	b.mu.Lock()
	defer b.mu.Unlock()

	now := time.Now()
	elapsed := now.Sub(b.lastSeen).Seconds()
	b.tokens = min(b.maxBurst, b.tokens+elapsed*b.rate)
	b.lastSeen = now

	if b.tokens < 1 {
		return false
	}
	b.tokens--
	return true
}

// ipRateLimiter holds per-IP buckets and cleans up inactive ones periodically.
type ipRateLimiter struct {
	mu      sync.RWMutex
	buckets map[string]*tokenBucket
	rate    float64
	burst   int
}

func newIPRateLimiter(rate float64, burst int) *ipRateLimiter {
	l := &ipRateLimiter{
		buckets: make(map[string]*tokenBucket),
		rate:    rate,
		burst:   burst,
	}
	go l.cleanup()
	return l
}

func (l *ipRateLimiter) get(ip string) *tokenBucket {
	l.mu.RLock()
	b, ok := l.buckets[ip]
	l.mu.RUnlock()
	if ok {
		return b
	}

	l.mu.Lock()
	defer l.mu.Unlock()
	// double-check after acquiring write lock
	if b, ok = l.buckets[ip]; ok {
		return b
	}
	b = newBucket(l.rate, l.burst)
	l.buckets[ip] = b
	return b
}

// cleanup removes buckets not seen in the last 10 minutes to prevent memory growth.
func (l *ipRateLimiter) cleanup() {
	ticker := time.NewTicker(10 * time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		cutoff := time.Now().Add(-10 * time.Minute)
		l.mu.Lock()
		for ip, b := range l.buckets {
			b.mu.Lock()
			if b.lastSeen.Before(cutoff) {
				delete(l.buckets, ip)
			}
			b.mu.Unlock()
		}
		l.mu.Unlock()
	}
}

// RateLimit returns a chi-compatible middleware that enforces the given rate
// (tokens per second) and burst size per client IP. Exceeding clients receive
// 429 Too Many Requests.
//
// Usage:
//
//	r.With(RateLimit(1.0/6, 5)).Post("/auth/login", ...)   // 10 req/min, burst 5
//	r.With(RateLimit(1.0/20, 3)).Post("/auth/forgot-password", ...) // 3 req/min
func RateLimit(ratePerSec float64, burst int) func(http.Handler) http.Handler {
	limiter := newIPRateLimiter(ratePerSec, burst)
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ip := clientIP(r)
			if !limiter.get(ip).allow() {
				w.Header().Set("Retry-After", "60")
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusTooManyRequests)
				_, _ = w.Write([]byte(`{"error":"too many requests — please slow down"}`))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// clientIP extracts the real client IP, respecting X-Forwarded-For when set
// (typical behind a load balancer or reverse proxy).
func clientIP(r *http.Request) string {
	if fwd := r.Header.Get("X-Forwarded-For"); fwd != "" {
		// X-Forwarded-For may be "client, proxy1, proxy2" — take the first
		if idx := strings.Index(fwd, ","); idx != -1 {
			return strings.TrimSpace(fwd[:idx])
		}
		return strings.TrimSpace(fwd)
	}
	if rip := r.Header.Get("X-Real-IP"); rip != "" {
		return rip
	}
	// Strip port from RemoteAddr
	addr := r.RemoteAddr
	if idx := strings.LastIndex(addr, ":"); idx != -1 {
		return addr[:idx]
	}
	return addr
}

func min(a, b float64) float64 {
	if a < b {
		return a
	}
	return b
}
