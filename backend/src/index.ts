import { ADMIN_PORTAL_HTML, USER_PORTAL_HTML } from './webHtml';

export interface Env {
  DB: D1Database;
  ADMIN_SECRET?: string;
  GEMINI_API_KEY?: string;
  APP_NAME?: string;
  MAX_BACKUP_BYTES?: string;
  AI_DAILY_QUOTA?: string;
}

interface AuthUser {
  id: number;
  username: string;
  nickname: string;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  recovery_pin_hash: string | null;
  status: string;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Admin-Key',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
  });
}

function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return toHex(new Uint8Array(buf));
}

async function hashSecret(secret: string, saltHex: string): Promise<string> {
  const saltBytes = new Uint8Array(saltHex.match(/.{2}/g)!.map(h => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: saltBytes, iterations: 100_000, hash: 'SHA-256' }, key, 256);
  return toHex(new Uint8Array(bits));
}

function randomHex(byteLength = 16): string {
  return toHex(crypto.getRandomValues(new Uint8Array(byteLength)));
}

function publicUser(u: AuthUser) {
  return {
    id: u.id,
    username: u.username,
    nickname: u.nickname,
    email: u.email,
    phone: u.phone,
    avatarUrl: u.avatar_url,
    hasRecoveryPin: !!u.recovery_pin_hash,
  };
}

async function getAuthUser(req: Request, env: Env): Promise<AuthUser | null> {
  const auth = req.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const rawToken = auth.slice(7).trim();
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.nickname, u.email, u.phone, u.avatar_url, u.recovery_pin_hash, u.status
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`
  ).bind(tokenHash, now).first<AuthUser>();
  if (!row || row.status !== 'active') return null;
  return row;
}

function isAdmin(req: Request, env: Env): boolean {
  const supplied = req.headers.get('X-Admin-Key') || '';
  return !!env.ADMIN_SECRET && supplied.length > 0 && supplied === env.ADMIN_SECRET;
}

async function fetchMarketPrices(url: URL, env: Env) {
  const includeGold = url.searchParams.get('gold') === '1';
  const symbols = (url.searchParams.get('symbols') || '')
    .split(',')
    .map(s => s.trim().toUpperCase())
    .filter(s => /^[A-Z0-9._-]{1,12}$/.test(s))
    .slice(0, 30);

  const now = Date.now();
  const quotes: Record<string, { symbol: string; priceVnd: number; changePercent?: number; source: string; updatedAt: string }> = {};

  // Gold prices via vang.today (cached 15 minutes in D1)
  if (includeGold) {
    const cacheKey = 'gold_vn_all';
    const GOLD_TTL = 15 * 60 * 1000;
    const cached = await env.DB.prepare('SELECT payload_json, source, fetched_at FROM market_cache WHERE cache_key = ?')
      .bind(cacheKey).first<{ payload_json: string; source: string; fetched_at: number }>();

    if (cached && now - cached.fetched_at < GOLD_TTL) {
      Object.assign(quotes, JSON.parse(cached.payload_json));
    } else {
      try {
        const cfg = await env.DB.prepare("SELECT value FROM app_config WHERE key = 'gold_api_url'").first<{ value: string }>();
        const api = cfg?.value || 'https://www.vang.today/api/prices';
        const res = await fetch(api, { headers: { Accept: 'application/json' } });
        if (res.ok) {
          const raw = (await res.json()) as { prices?: Record<string, { buy?: number; sell?: number }> };
          const goldQuotes: Record<string, { symbol: string; priceVnd: number; source: string; updatedAt: string }> = {};
          const iso = new Date(now).toISOString();
          if (raw?.prices) {
            for (const [k, v] of Object.entries(raw.prices)) {
              const p = Number(v?.sell || v?.buy || 0);
              if (p > 0) {
                goldQuotes[k.toUpperCase()] = { symbol: k.toUpperCase(), priceVnd: Math.round(p), source: 'vang.today', updatedAt: iso };
              }
            }
          }
          if (Object.keys(goldQuotes).length > 0) {
            await env.DB.prepare(
              'INSERT INTO market_cache (cache_key, payload_json, source, fetched_at) VALUES (?, ?, ?, ?) ON CONFLICT(cache_key) DO UPDATE SET payload_json=excluded.payload_json, source=excluded.source, fetched_at=excluded.fetched_at'
            ).bind(cacheKey, JSON.stringify(goldQuotes), 'vang.today', now).run();
            Object.assign(quotes, goldQuotes);
          } else if (cached) {
            Object.assign(quotes, JSON.parse(cached.payload_json));
          }
        } else if (cached) {
          Object.assign(quotes, JSON.parse(cached.payload_json));
        }
      } catch {
        if (cached) Object.assign(quotes, JSON.parse(cached.payload_json));
      }
    }
  }

  // VN stock quotes (cached 5m during trading hours 9-15h VN, else 60m)
  if (symbols.length > 0) {
    const vnHour = (new Date(now).getUTCHours() + 7) % 24;
    const isTradingHours = vnHour >= 9 && vnHour <= 15;
    const STOCK_TTL = (isTradingHours ? 5 : 60) * 60 * 1000;
    await Promise.all(
      symbols.map(async sym => {
        const ck = `stock_${sym}`;
        const cached = await env.DB.prepare('SELECT payload_json, fetched_at FROM market_cache WHERE cache_key = ?')
          .bind(ck).first<{ payload_json: string; fetched_at: number }>();
        if (cached && now - cached.fetched_at < STOCK_TTL) {
          quotes[sym] = JSON.parse(cached.payload_json);
          return;
        }
        try {
          const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}.VN?interval=1d&range=1d`;
          const res = await fetch(chartUrl, {
            headers: { Accept: 'application/json', 'User-Agent': 'LTMsav/1.0' },
          });
          if (res.ok) {
            const raw = (await res.json()) as {
              chart?: {
                result?: Array<{
                  meta?: {
                    regularMarketPrice?: number;
                    previousClose?: number;
                    chartPreviousClose?: number;
                  };
                }>;
              };
            };
            const meta = raw?.chart?.result?.[0]?.meta;
            const price = Number(meta?.regularMarketPrice || 0);
            if (Number.isFinite(price) && price > 0) {
              const prev = Number(meta?.chartPreviousClose || meta?.previousClose || 0);
              const changePercent = prev > 0 ? Number((((price - prev) / prev) * 100).toFixed(2)) : undefined;
              const quote = {
                symbol: sym,
                priceVnd: Math.round(price),
                ...(changePercent !== undefined ? { changePercent } : {}),
                source: 'yahoo.finance',
                updatedAt: new Date(now).toISOString(),
              };
              await env.DB.prepare(
                'INSERT INTO market_cache (cache_key, payload_json, source, fetched_at) VALUES (?, ?, ?, ?) ON CONFLICT(cache_key) DO UPDATE SET payload_json=excluded.payload_json, source=excluded.source, fetched_at=excluded.fetched_at'
              ).bind(ck, JSON.stringify(quote), 'yahoo.finance', now).run();
              quotes[sym] = quote;
              return;
            }
          }
        } catch {
          // Fall back to stale D1 cache below
        }
        if (cached) {
          quotes[sym] = JSON.parse(cached.payload_json);
        }
      })
    );
  }

  return json({ quotes, fetchedAt: new Date(now).toISOString() });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
    const url = new URL(req.url);
    const path = url.pathname;

    try {
      // Web Portals (HyperTheme VN style)
      if (req.method === 'GET' && path === '/') return html(USER_PORTAL_HTML);
      if (req.method === 'GET' && path === '/admin') return html(ADMIN_PORTAL_HTML);
      if (req.method === 'GET' && path === '/health') return json({ ok: true, service: 'ltmsav-api' });

      // --- Public Auth ---
      if (req.method === 'POST' && path === '/api/auth/register') {
        const body = (await req.json()) as { username?: string; nickname?: string; password?: string; email?: string; phone?: string };
        const username = (body.username || '').trim().toLowerCase();
        const nickname = (body.nickname || username).trim();
        const password = body.password || '';
        if (!/^[a-z0-9_.-]{3,32}$/.test(username)) return json({ error: 'Tên đăng nhập không hợp lệ (3–32 ký tự chữ/số).' }, 400);
        if (password.length < 6) return json({ error: 'Mật khẩu tối thiểu 6 ký tự.' }, 400);

        const exists = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
        if (exists) return json({ error: 'Tên đăng nhập đã tồn tại.' }, 409);

        const salt = randomHex(16);
        const hash = await hashSecret(password, salt);
        const inserted = await env.DB.prepare(
          'INSERT INTO users (username, nickname, password_hash, salt, email, phone) VALUES (?, ?, ?, ?, ?, ?)'
        ).bind(username, nickname, hash, salt, body.email || null, body.phone || null).run();
        const userId = Number(inserted.meta.last_row_id);

        const rawToken = randomHex(32);
        const tokenHash = await sha256Hex(rawToken);
        await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, device_name, expires_at) VALUES (?, ?, ?, ?)')
          .bind(tokenHash, userId, 'web', Date.now() + 30 * 86_400_000).run();

        return json({ token: rawToken, user: { id: userId, username, nickname, email: body.email || null, phone: body.phone || null, hasRecoveryPin: false } }, 201);
      }

      if (req.method === 'POST' && path === '/api/auth/login') {
        const body = (await req.json()) as { username?: string; password?: string; deviceName?: string };
        const username = (body.username || '').trim().toLowerCase();
        const password = body.password || '';
        const u = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first<AuthUser & { password_hash: string; salt: string; failed_login_count: number; locked_until: number | null }>();
        if (!u) return json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' }, 401);
        if (u.status !== 'active') return json({ error: 'Tài khoản đã bị khóa.' }, 403);
        if (u.locked_until && u.locked_until > Date.now()) return json({ error: 'Thử lại sau vài phút do đăng nhập sai nhiều lần.' }, 429);

        const calc = await hashSecret(password, u.salt);
        if (calc !== u.password_hash) {
          const fails = (u.failed_login_count || 0) + 1;
          const lockUntil = fails >= 5 ? Date.now() + 10 * 60_000 : null;
          await env.DB.prepare('UPDATE users SET failed_login_count = ?, locked_until = ? WHERE id = ?').bind(fails, lockUntil, u.id).run();
          return json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' }, 401);
        }

        const rawToken = randomHex(32);
        const tokenHash = await sha256Hex(rawToken);
        await env.DB.batch([
          env.DB.prepare("UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = datetime('now') WHERE id = ?").bind(u.id),
          env.DB.prepare('INSERT INTO sessions (token_hash, user_id, device_name, expires_at) VALUES (?, ?, ?, ?)')
            .bind(tokenHash, u.id, (body.deviceName || 'app').slice(0, 60), Date.now() + 30 * 86_400_000),
        ]);
        return json({ token: rawToken, user: publicUser(u) });
      }

      if (req.method === 'POST' && path === '/api/auth/reset-with-pin') {
        const body = (await req.json()) as { username?: string; pin?: string; newPassword?: string };
        const username = (body.username || '').trim().toLowerCase();
        if (!body.pin || !body.newPassword || body.newPassword.length < 6) return json({ error: 'PIN hoặc mật khẩu mới không hợp lệ.' }, 400);
        const u = await env.DB.prepare('SELECT id, recovery_pin_hash, recovery_pin_salt, failed_login_count, locked_until FROM users WHERE username = ?')
          .bind(username).first<{ id: number; recovery_pin_hash: string | null; recovery_pin_salt: string | null; failed_login_count: number; locked_until: number | null }>();
        if (!u || !u.recovery_pin_hash || !u.recovery_pin_salt) return json({ error: 'Tài khoản chưa đặt PIN khôi phục.' }, 400);
        if (u.locked_until && u.locked_until > Date.now()) return json({ error: 'Tài khoản đang tạm khóa.' }, 429);

        const pinCalc = await hashSecret(body.pin, u.recovery_pin_salt);
        if (pinCalc !== u.recovery_pin_hash) {
          const fails = (u.failed_login_count || 0) + 1;
          await env.DB.prepare('UPDATE users SET failed_login_count = ?, locked_until = ? WHERE id = ?').bind(fails, fails >= 5 ? Date.now() + 10 * 60_000 : null, u.id).run();
          return json({ error: 'PIN khôi phục không đúng.' }, 401);
        }
        const newSalt = randomHex(16);
        const newHash = await hashSecret(body.newPassword, newSalt);
        await env.DB.batch([
          env.DB.prepare('UPDATE users SET password_hash = ?, salt = ?, failed_login_count = 0, locked_until = NULL WHERE id = ?').bind(newHash, newSalt, u.id),
          env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
        ]);
        return json({ ok: true });
      }

      // --- Market Prices (public cached proxy) ---
      if (req.method === 'GET' && path === '/api/market/prices') {
        return fetchMarketPrices(url, env);
      }

      // --- Online AI Training / Prompt Config (public cached read, no secrets) ---
      if (req.method === 'GET' && path === '/api/ai/config') {
        const rows = await env.DB.prepare(
          "SELECT key, value FROM app_config WHERE key LIKE 'ai_%'"
        ).all<{ key: string; value: string }>();
        const cfg: Record<string, string> = {};
        for (const r of rows.results || []) cfg[r.key] = r.value;
        return new Response(
          JSON.stringify({
            version: cfg.ai_config_version || '1',
            extraRules: cfg.ai_extra_rules || '',
            generalPrompt: cfg.ai_prompt_general || '',
            personalPrompt: cfg.ai_prompt_personal || '',
            expenseWarningThreshold: Number(cfg.ai_expense_warning_threshold) || 1_000_000,
            walletDrainPercent: Number(cfg.ai_wallet_drain_percent) || 30,
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Access-Control-Allow-Origin': '*',
              'Cache-Control': 'public, max-age=300',
            },
          }
        );
      }

      // --- Public Balance Share Read-Only Viewer ---
      const sharePageMatch = /^\/s\/([a-f0-9]{16,64})$/.exec(path);
      if (req.method === 'GET' && sharePageMatch) {
        const token = sharePageMatch[1];
        const row = await env.DB.prepare(
          'SELECT owner_name, label, snapshot_json, expires_at, revoked, updated_at FROM balance_shares WHERE token = ?'
        ).bind(token).first<{ owner_name: string; label: string; snapshot_json: string; expires_at: number | null; revoked: number; updated_at: string }>();

        if (!row || row.revoked || (row.expires_at && row.expires_at < Date.now())) {
          return new Response(
            `<!doctype html><html lang="vi"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>LTMsav — Liên kết chia sẻ</title><style>body{margin:0;font-family:-apple-system,BlinkMacSystemFont,sans-serif;background:#F2F2F7;color:#111;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px}.card{background:#fff;border-radius:20px;padding:28px;max-width:420px;width:100%;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.06)}h2{margin:0 0 8px;font-size:20px}p{color:#666;font-size:14px;margin:0}</style></head><body><div class="card"><h2>Liên kết không khả dụng</h2><p>Liên kết chia sẻ số dư này đã hết hạn hoặc bị chủ sở hữu thu hồi.</p></div></body></html>`,
            { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        }

        const safeEsc = (s: unknown) =>
          String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const fmtVnd = (n: number) => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')} ₫`;
        let snap: {
          showTotal?: boolean;
          totalBalance?: number;
          showCashflow?: boolean;
          thisMonthIncome?: number;
          thisMonthExpense?: number;
          accounts?: { name: string; type: string; balance: number }[];
        } = {};
        try { snap = JSON.parse(row.snapshot_json); } catch {}

        const accRows = (snap.accounts || [])
          .map(
            a => `<div class="row"><div><div class="acc-name">${safeEsc(a.name)}</div><div class="acc-type">${safeEsc(a.type)}</div></div><div class="acc-bal">${fmtVnd(a.balance)}</div></div>`
          )
          .join('');

        return new Response(
          `<!doctype html><html lang="vi"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${safeEsc(row.label)} — LTMsav</title><style>body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#F2F2F7;color:#0F172A;padding:20px}.wrap{max-width:460px;margin:0 auto}.hdr{margin-bottom:16px}.brand{font-size:12px;font-weight:700;color:#007AFF;letter-spacing:.04em;text-transform:uppercase}h1{margin:4px 0 2px;font-size:24px;letter-spacing:-.02em}.meta{font-size:12.5px;color:#64748B}.card{background:#fff;border-radius:20px;padding:18px;margin-bottom:12px;box-shadow:0 6px 24px rgba(15,23,42,.05)}.lbl{font-size:12px;color:#64748B;font-weight:600}.big{font-size:30px;font-weight:800;margin-top:4px;font-variant-numeric:tabular-nums}.cf{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}.cf-box{background:#F8FAFC;border-radius:14px;padding:12px}.inc{color:#16A34A;font-weight:700;font-size:15px;margin-top:2px}.exp{color:#E11D48;font-weight:700;font-size:15px;margin-top:2px}.row{display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid #F1F5F9}.row:last-child{border-bottom:none}.acc-name{font-weight:600;font-size:14.5px}.acc-type{font-size:11.5px;color:#94A3B8;text-transform:uppercase}.acc-bal{font-weight:700;font-size:15px;font-variant-numeric:tabular-nums}.foot{text-align:center;font-size:11.5px;color:#94A3B8;margin-top:18px}</style></head><body><div class="wrap"><div class="hdr"><div class="brand">LTMsav · Chia sẻ số dư (Chỉ xem)</div><h1>${safeEsc(row.label)}</h1><div class="meta">Từ ${safeEsc(row.owner_name)} · Cập nhật: ${safeEsc(row.updated_at)} UTC</div></div>${snap.showTotal !== false ? `<div class="card"><div class="lbl">Tổng số dư chia sẻ</div><div class="big">${fmtVnd(snap.totalBalance || 0)}</div>${snap.showCashflow ? `<div class="cf"><div class="cf-box"><div class="lbl">Thu tháng này</div><div class="inc">+${fmtVnd(snap.thisMonthIncome || 0)}</div></div><div class="cf-box"><div class="lbl">Chi tháng này</div><div class="exp">−${fmtVnd(snap.thisMonthExpense || 0)}</div></div></div>` : ''}</div>` : ''}${accRows ? `<div class="card"><div class="lbl" style="margin-bottom:4px">Chi tiết ví</div>${accRows}</div>` : ''}<div class="foot">Chế độ chỉ xem · Dữ liệu do chủ tài khoản chủ động chia sẻ qua LTMsav Cloud.</div></div></body></html>`,
          { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
        );
      }

      // --- Authenticated User Endpoints ---
      if (path.startsWith('/api/me') || path.startsWith('/api/backup') || path.startsWith('/api/shares') || path === '/api/auth/logout' || path === '/api/ai/chat') {
        const user = await getAuthUser(req, env);
        if (!user) return json({ error: 'Chưa đăng nhập hoặc phiên đã hết hạn.' }, 401);

        if (req.method === 'POST' && path === '/api/auth/logout') {
          const tokenHash = await sha256Hex((req.headers.get('Authorization') || '').slice(7).trim());
          await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
          return json({ ok: true });
        }

        if (req.method === 'GET' && path === '/api/me') return json({ user: publicUser(user) });

        if (req.method === 'PATCH' && path === '/api/me') {
          const b = (await req.json()) as { nickname?: string; email?: string; phone?: string; avatarUrl?: string };
          await env.DB.prepare('UPDATE users SET nickname = ?, email = ?, phone = ?, avatar_url = ? WHERE id = ?')
            .bind((b.nickname || user.nickname).trim(), b.email ?? user.email, b.phone ?? user.phone, b.avatarUrl ?? user.avatar_url, user.id).run();
          const updated = await env.DB.prepare('SELECT id, username, nickname, email, phone, avatar_url, recovery_pin_hash, status FROM users WHERE id = ?').bind(user.id).first<AuthUser>();
          return json({ user: publicUser(updated!) });
        }

        if (req.method === 'POST' && path === '/api/me/set-recovery-pin') {
          const b = (await req.json()) as { pin?: string };
          if (!b.pin || !/^\d{4,6}$/.test(b.pin)) return json({ error: 'PIN khôi phục phải gồm 4–6 chữ số.' }, 400);
          const pinSalt = randomHex(16);
          const pinHash = await hashSecret(b.pin, pinSalt);
          await env.DB.prepare('UPDATE users SET recovery_pin_hash = ?, recovery_pin_salt = ? WHERE id = ?').bind(pinHash, pinSalt, user.id).run();
          return json({ ok: true });
        }

        // --- 1-Latest-Backup Policy (auto-overwrites / deletes old backup!) ---
        if (req.method === 'GET' && path === '/api/backup/meta') {
          const row = await env.DB.prepare(
            'SELECT is_encrypted, checksum, size_bytes, schema_version, app_version, updated_at FROM user_backups WHERE user_id = ?'
          ).bind(user.id).first<{ is_encrypted: number; checksum: string; size_bytes: number; schema_version: number; app_version: string; updated_at: string }>();
          if (!row) return json({ exists: false });
          return json({ exists: true, isEncrypted: !!row.is_encrypted, checksum: row.checksum, sizeBytes: row.size_bytes, schemaVersion: row.schema_version, appVersion: row.app_version, updatedAt: row.updated_at });
        }

        if (req.method === 'PUT' && path === '/api/backup') {
          const b = (await req.json()) as { payloadBase64?: string; isEncrypted?: boolean; checksum?: string; sizeBytes?: number; schemaVersion?: number; appVersion?: string };
          if (!b.payloadBase64 || !b.checksum) return json({ error: 'Thiếu dữ liệu backup hoặc checksum.' }, 400);
          const maxBytes = Number(env.MAX_BACKUP_BYTES || 4_194_304);
          if (b.payloadBase64.length > maxBytes) return json({ error: 'Bản sao lưu vượt giới hạn dung lượng.' }, 413);

          await env.DB.prepare(
            `INSERT INTO user_backups (user_id, payload_base64, is_encrypted, checksum, size_bytes, schema_version, app_version, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
             ON CONFLICT(user_id) DO UPDATE SET
               payload_base64 = excluded.payload_base64,
               is_encrypted = excluded.is_encrypted,
               checksum = excluded.checksum,
               size_bytes = excluded.size_bytes,
               schema_version = excluded.schema_version,
               app_version = excluded.app_version,
               updated_at = datetime('now')`
          ).bind(user.id, b.payloadBase64, b.isEncrypted ? 1 : 0, b.checksum, b.sizeBytes || b.payloadBase64.length, b.schemaVersion || 8, b.appVersion || '4.0.0').run();

          return json({ exists: true, isEncrypted: !!b.isEncrypted, checksum: b.checksum, sizeBytes: b.sizeBytes || b.payloadBase64.length, updatedAt: new Date().toISOString() });
        }

        if (req.method === 'GET' && path === '/api/backup') {
          const row = await env.DB.prepare('SELECT payload_base64, is_encrypted, checksum, size_bytes, updated_at FROM user_backups WHERE user_id = ?')
            .bind(user.id).first<{ payload_base64: string; is_encrypted: number; checksum: string; size_bytes: number; updated_at: string }>();
          if (!row) return json({ error: 'Chưa có bản sao lưu trên Cloud.' }, 404);
          return json({ payloadBase64: row.payload_base64, isEncrypted: !!row.is_encrypted, checksum: row.checksum, sizeBytes: row.size_bytes, updatedAt: row.updated_at });
        }

        if (req.method === 'DELETE' && path === '/api/backup') {
          await env.DB.prepare('DELETE FROM user_backups WHERE user_id = ?').bind(user.id).run();
          return json({ ok: true });
        }

        // --- Balance Sharing (link /s/:token + direct @username) ---
        if (req.method === 'GET' && path === '/api/shares') {
          const mine = await env.DB.prepare(
            'SELECT token, label, target_username, snapshot_json, expires_at, revoked, updated_at, created_at FROM balance_shares WHERE owner_user_id = ? AND revoked = 0 ORDER BY created_at DESC LIMIT 50'
          ).bind(user.id).all();
          const sharedWithMe = await env.DB.prepare(
            'SELECT token, owner_name, label, snapshot_json, expires_at, updated_at FROM balance_shares WHERE LOWER(target_username) = ? AND revoked = 0 AND (expires_at IS NULL OR expires_at > ?) ORDER BY updated_at DESC LIMIT 50'
          ).bind(user.username.toLowerCase(), Date.now()).all();
          return json({
            mine: (mine.results || []).map((r: any) => ({
              token: r.token,
              label: r.label,
              targetUsername: r.target_username || undefined,
              snapshot: (() => { try { return JSON.parse(r.snapshot_json); } catch { return {}; } })(),
              expiresAt: r.expires_at,
              updatedAt: r.updated_at,
              shareUrl: `${url.origin}/s/${r.token}`,
            })),
            sharedWithMe: (sharedWithMe.results || []).map((r: any) => ({
              token: r.token,
              ownerName: r.owner_name,
              label: r.label,
              snapshot: (() => { try { return JSON.parse(r.snapshot_json); } catch { return {}; } })(),
              expiresAt: r.expires_at,
              updatedAt: r.updated_at,
              shareUrl: `${url.origin}/s/${r.token}`,
            })),
          });
        }

        if (req.method === 'POST' && path === '/api/shares') {
          const b = (await req.json()) as {
            label?: string;
            targetUsername?: string;
            snapshot?: unknown;
            expiresInDays?: number | null;
          };
          if (!b.snapshot || typeof b.snapshot !== 'object') {
            return json({ error: 'Thiếu dữ liệu số dư để chia sẻ.' }, 400);
          }
          const token = randomHex(16);
          const label = (b.label || 'Chia sẻ số dư').trim().slice(0, 80);
          const targetUsername = (b.targetUsername || '').trim().toLowerCase().replace(/^@/, '').slice(0, 40) || null;
          const expiresAt = typeof b.expiresInDays === 'number' && b.expiresInDays > 0
            ? Date.now() + b.expiresInDays * 86_400_000
            : null;
          const snapStr = JSON.stringify(b.snapshot).slice(0, 16000);

          await env.DB.prepare(
            'INSERT INTO balance_shares (token, owner_user_id, owner_name, label, target_username, snapshot_json, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
          ).bind(token, user.id, user.nickname || user.username, label, targetUsername, snapStr, expiresAt).run();

          return json({
            token,
            label,
            targetUsername: targetUsername || undefined,
            expiresAt,
            shareUrl: `${url.origin}/s/${token}`,
            updatedAt: new Date().toISOString(),
          });
        }

        const shareItemMatch = /^\/api\/shares\/([a-f0-9]{16,64})$/.exec(path);
        if (shareItemMatch) {
          const sToken = shareItemMatch[1];
          if (req.method === 'PUT') {
            const b = (await req.json()) as { snapshot?: unknown; label?: string };
            if (!b.snapshot || typeof b.snapshot !== 'object') return json({ error: 'Thiếu snapshot.' }, 400);
            const snapStr = JSON.stringify(b.snapshot).slice(0, 16000);
            const res = await env.DB.prepare(
              "UPDATE balance_shares SET snapshot_json = ?, label = COALESCE(?, label), updated_at = datetime('now') WHERE token = ? AND owner_user_id = ? AND revoked = 0"
            ).bind(snapStr, b.label ? b.label.trim().slice(0, 80) : null, sToken, user.id).run();
            if (!res.meta.changes) return json({ error: 'Không tìm thấy liên kết chia sẻ.' }, 404);
            return json({ ok: true, updatedAt: new Date().toISOString() });
          }
          if (req.method === 'DELETE') {
            await env.DB.prepare(
              'DELETE FROM balance_shares WHERE token = ? AND owner_user_id = ?'
            ).bind(sToken, user.id).run();
            return json({ ok: true });
          }
        }

        // --- Gemini AI Proxy (hides GEMINI_API_KEY, enforces daily quota) ---
        if (req.method === 'POST' && path === '/api/ai/chat') {
          if (!env.GEMINI_API_KEY) return json({ error: 'Server chưa cấu hình GEMINI_API_KEY.' }, 503);
          const day = new Date().toISOString().slice(0, 10);
          const quota = Number(env.AI_DAILY_QUOTA || 40);
          const used = await env.DB.prepare('SELECT request_count FROM ai_usage_daily WHERE user_id = ? AND day = ?').bind(user.id, day).first<{ request_count: number }>();
          if ((used?.request_count || 0) >= quota) return json({ error: 'Đã đạt giới hạn lượt AI trong ngày.' }, 429);

          const body = (await req.json()) as {
            prompt?: string;
            messages?: { role?: string; text?: string }[];
            contents?: unknown[];
            tools?: unknown[];
            systemInstruction?: string;
            context?: unknown;
            temperature?: number;
          };

          const hasRawContents = Array.isArray(body.contents) && body.contents.length > 0;
          const hasMessages = Array.isArray(body.messages) && body.messages.length > 0;
          if (!hasRawContents && !hasMessages && !body.prompt) {
            return json({ error: 'Thiếu nội dung prompt, messages hoặc contents.' }, 400);
          }

          const contents = hasRawContents
            ? body.contents!.slice(-24)
            : hasMessages
            ? body.messages!
                .slice(-20)
                .filter(m => m && typeof m.text === 'string' && m.text.trim().length > 0)
                .map(m => ({
                  role: m.role === 'model' ? 'model' : 'user',
                  parts: [{ text: m.text!.slice(0, 4000) }],
                }))
            : [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `${body.context ? `Dữ liệu tài chính (JSON): ${JSON.stringify(body.context)}\n\n` : ''}${body.prompt}`,
                    },
                  ],
                },
              ];

          if (!contents.length) return json({ error: 'Tin nhắn trống.' }, 400);

          const sysParts: string[] = [];
          if (typeof body.systemInstruction === 'string' && body.systemInstruction.trim()) {
            sysParts.push(body.systemInstruction.trim().slice(0, 12000));
          }
          // Append live online training rules from D1 app_config so admins can tune AI without rebuilding the app.
          const extraRuleRow = await env.DB.prepare(
            "SELECT value FROM app_config WHERE key = 'ai_extra_rules'"
          ).first<{ value: string }>();
          if (extraRuleRow?.value?.trim()) {
            sysParts.push(`Quy tắc huấn luyện trực tuyến:\n${extraRuleRow.value.trim().slice(0, 4000)}`);
          }
          // Privacy boundary: only attach financial context if the client explicitly sent it.
          if ((hasMessages || hasRawContents) && body.context) {
            sysParts.push(`Dữ liệu tài chính cá nhân (JSON): ${JSON.stringify(body.context).slice(0, 16000)}`);
          }

          const rawTemp = typeof body.temperature === 'number' && Number.isFinite(body.temperature) ? body.temperature : 0.7;
          const temperature = Math.max(0, Math.min(1.5, rawTemp));

          const gemPayload: Record<string, unknown> = {
            contents,
            generationConfig: { temperature },
          };
          if (Array.isArray(body.tools) && body.tools.length > 0) {
            gemPayload.tools = body.tools;
          }
          if (sysParts.length > 0) {
            gemPayload.systemInstruction = { parts: [{ text: sysParts.join('\n\n') }] };
          }

          const gemRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(gemPayload),
            }
          );
          if (!gemRes.ok) return json({ error: 'Gemini API lỗi tạm thời.' }, 502);

          await env.DB.prepare(
            'INSERT INTO ai_usage_daily (user_id, day, request_count) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET request_count = request_count + 1'
          ).bind(user.id, day).run();

          const data = await gemRes.json();
          return json(data);
        }

        if (req.method === 'POST' && path === '/api/ai/scan-receipt') {
          if (!env.GEMINI_API_KEY) return json({ error: 'Máy chủ chưa cấu hình GEMINI_API_KEY.' }, 503);
          const day = new Date().toISOString().slice(0, 10);
          const usage = await env.DB.prepare('SELECT request_count FROM ai_usage_daily WHERE user_id = ? AND day = ?')
            .bind(user.id, day).first<{ request_count: number }>();
          if ((usage?.request_count || 0) >= 60) {
            return json({ error: 'Bạn đã đạt giới hạn AI hôm nay (60 lượt).' }, 429);
          }

          const body = (await req.json()) as {
            imageBase64?: string;
            mimeType?: string;
            accounts?: string[];
            categories?: string[];
            localDate?: string;
          };
          const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
          const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'image/jpeg';
          if (!imageBase64 || imageBase64.length > 4_000_000) {
            return json({ error: 'Ảnh hóa đơn không hợp lệ hoặc quá lớn (tối đa ~3MB).' }, 400);
          }
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
            return json({ error: 'Định dạng ảnh chưa hỗ trợ (chỉ nhận JPEG/PNG/WebP).' }, 400);
          }
          const accounts = Array.isArray(body.accounts) ? body.accounts.slice(0, 50).map(String) : [];
          const categories = Array.isArray(body.categories) ? body.categories.slice(0, 80).map(String) : [];
          const today = typeof body.localDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.localDate) ? body.localDate : day;

          const receiptPrompt = `Bạn là trợ lý trích xuất hóa đơn & biên lai chuyển khoản ngân hàng Việt Nam cho ứng dụng LTMsav.
Đọc ảnh và trả về DUY NHẤT JSON hợp lệ theo mẫu:
{
  "intent": "transaction_command",
  "needs_confirmation": true,
  "analysis": "Tóm tắt ngắn gọn bằng tiếng Việt (tên cửa hàng/ngân hàng, số tiền, ngày).",
  "commands": [
    {
      "kind": "expense" | "income" | "transfer",
      "amount": 45000,
      "currency": "VND",
      "account": "tên ví phù hợp nhất hoặc ''",
      "category": "tên danh mục phù hợp nhất hoặc ''",
      "date": "YYYY-MM-DD",
      "description": "Mô tả ngắn gọn"
    }
  ]
}
Danh sách ví hiện có: ${JSON.stringify(accounts)}
Danh sách danh mục hiện có: ${JSON.stringify(categories)}
Ngày mặc định nếu ảnh không ghi rõ: ${today}
Nếu ảnh KHÔNG phải hóa đơn hoặc biên lai tài chính, trả "commands": [] và giải thích trong "analysis".`;

          const gemRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{
                  role: 'user',
                  parts: [
                    { text: receiptPrompt },
                    { inlineData: { mimeType, data: imageBase64 } },
                  ],
                }],
                generationConfig: { temperature: 0, responseMimeType: 'application/json' },
              }),
            }
          );
          if (!gemRes.ok) return json({ error: 'Gemini Vision lỗi tạm thời.' }, 502);

          await env.DB.prepare(
            'INSERT INTO ai_usage_daily (user_id, day, request_count) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET request_count = request_count + 1'
          ).bind(user.id, day).run();

          const raw = (await gemRes.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
          const text = raw?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          try {
            const parsed = JSON.parse(text);
            return json({
              intent: 'transaction_command',
              mode: 'transaction_command',
              needs_confirmation: true,
              analysis: typeof parsed.analysis === 'string' ? parsed.analysis : 'Đã đọc ảnh hóa đơn.',
              answer: typeof parsed.analysis === 'string' ? parsed.analysis : 'Hãy kiểm tra lại trước khi lưu.',
              commands: Array.isArray(parsed.commands) ? parsed.commands : [],
            });
          } catch {
            return json({ error: 'Không phân tích được kết quả từ ảnh hóa đơn.' }, 502);
          }
        }
      }

      // --- Admin Routes (X-Admin-Key) ---
      if (path.startsWith('/api/admin/')) {
        if (!isAdmin(req, env)) return json({ error: 'Không có quyền quản trị.' }, 403);

        if (req.method === 'GET' && path === '/api/admin/stats') {
          const users = await env.DB.prepare('SELECT COUNT(*) AS c FROM users').first<{ c: number }>();
          const backups = await env.DB.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(size_bytes),0) AS s FROM user_backups').first<{ c: number; s: number }>();
          const sessions = await env.DB.prepare('SELECT COUNT(*) AS c FROM sessions WHERE expires_at > ?').bind(Date.now()).first<{ c: number }>();
          return json({ users: users?.c || 0, backups: backups?.c || 0, totalBackupBytes: backups?.s || 0, activeSessions: sessions?.c || 0 });
        }

        if (req.method === 'GET' && path === '/api/admin/users') {
          const rows = await env.DB.prepare(
            `SELECT u.id, u.username, u.nickname, u.email, u.status, u.last_login_at, u.created_at, b.size_bytes AS backup_size, b.updated_at AS backup_updated_at
             FROM users u LEFT JOIN user_backups b ON b.user_id = u.id ORDER BY u.id DESC LIMIT 200`
          ).all();
          return json({ users: rows.results || [] });
        }

        const userMatch = /^\/api\/admin\/users\/(\d+)$/.exec(path);
        if (req.method === 'PATCH' && userMatch) {
          const uid = Number(userMatch[1]);
          const b = (await req.json()) as { status?: 'active' | 'locked' };
          if (b.status !== 'active' && b.status !== 'locked') return json({ error: 'Trạng thái không hợp lệ.' }, 400);
          await env.DB.batch([
            env.DB.prepare('UPDATE users SET status = ? WHERE id = ?').bind(b.status, uid),
            env.DB.prepare('INSERT INTO admin_audit_logs (action, target_user_id, details) VALUES (?, ?, ?)').bind('SET_STATUS', uid, b.status),
          ]);
          return json({ ok: true });
        }

        const delBackupMatch = /^\/api\/admin\/users\/(\d+)\/backup$/.exec(path);
        if (req.method === 'DELETE' && delBackupMatch) {
          const uid = Number(delBackupMatch[1]);
          await env.DB.batch([
            env.DB.prepare('DELETE FROM user_backups WHERE user_id = ?').bind(uid),
            env.DB.prepare('INSERT INTO admin_audit_logs (action, target_user_id, details) VALUES (?, ?, ?)').bind('DELETE_BACKUP', uid, 'manual'),
          ]);
          return json({ ok: true });
        }

        const resetPwMatch = /^\/api\/admin\/users\/(\d+)\/reset-password$/.exec(path);
        if (req.method === 'POST' && resetPwMatch) {
          const uid = Number(resetPwMatch[1]);
          const b = (await req.json()) as { newPassword?: string };
          if (!b.newPassword || b.newPassword.length < 6) return json({ error: 'Mật khẩu mới tối thiểu 6 ký tự.' }, 400);
          const newSalt = randomHex(16);
          const newHash = await hashSecret(b.newPassword, newSalt);
          await env.DB.batch([
            env.DB.prepare('UPDATE users SET password_hash = ?, salt = ?, failed_login_count = 0, locked_until = NULL WHERE id = ?').bind(newHash, newSalt, uid),
            env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
            env.DB.prepare('INSERT INTO admin_audit_logs (action, target_user_id, details) VALUES (?, ?, ?)').bind('RESET_PASSWORD', uid, 'admin'),
          ]);
          return json({ ok: true });
        }

        if (req.method === 'DELETE' && userMatch) {
          const uid = Number(userMatch[1]);
          await env.DB.batch([
            env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
            env.DB.prepare('DELETE FROM user_backups WHERE user_id = ?').bind(uid),
            env.DB.prepare('DELETE FROM users WHERE id = ?').bind(uid),
            env.DB.prepare('INSERT INTO admin_audit_logs (action, target_user_id, details) VALUES (?, ?, ?)').bind('DELETE_USER', uid, 'admin'),
          ]);
          return json({ ok: true });
        }

        if (req.method === 'GET' && path === '/api/admin/config') {
          const rows = await env.DB.prepare('SELECT key, value FROM app_config').all<{ key: string; value: string }>();
          const config: Record<string, string> = {};
          for (const r of rows.results || []) config[r.key] = r.value;
          return json({ config });
        }

        if (req.method === 'PUT' && path === '/api/admin/config') {
          const b = (await req.json()) as Record<string, string>;
          const allowed = ['latest_version', 'maintenance_mode', 'gold_api_url', 'notice'];
          const stmts = allowed
            .filter(k => typeof b[k] === 'string')
            .map(k => env.DB.prepare('INSERT INTO app_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, b[k]));
          if (stmts.length > 0) {
            stmts.push(env.DB.prepare('INSERT INTO admin_audit_logs (action, target_user_id, details) VALUES (?, NULL, ?)').bind('UPDATE_CONFIG', Object.keys(b).join(',')));
            await env.DB.batch(stmts);
          }
          return json({ ok: true });
        }

        if (req.method === 'GET' && path === '/api/admin/audit-logs') {
          const rows = await env.DB.prepare('SELECT id, action, target_user_id, details, created_at FROM admin_audit_logs ORDER BY id DESC LIMIT 100').all();
          return json({ logs: rows.results || [] });
        }
      }

      return json({ error: 'Không tìm thấy endpoint.' }, 404);
    } catch (err) {
      console.error(JSON.stringify({ level: 'error', path, message: err instanceof Error ? err.message : String(err) }));
      return json({ error: 'Lỗi máy chủ nội bộ.' }, 500);
    }
  },
};
