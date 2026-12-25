import http from 'http';
import https from 'https';
import WebSocket from 'ws';
import { logger } from '../../shared/logger';
import { Live, parseFrame, parseSetup, Setup } from './model';

/**
 * One read-only session with the XWEB EVO for everybody who looks at the page. Works like the XWEB's own web page:
 *   sysinfo.lua → login.lua (action=login) → getsetup.lua → WebSocket /evocli (or clistreampoll.cgi) → login.lua (action=refresh) every minute
 * Only the addresses in READS can be called: nothing here can write a set point, send a command or change a setting.
 * Values stay in memory. The session ends (action=logout) when nobody has looked for IDLE_MS.
 */
const READS = ['/cgi-bin/sysinfo.lua', '/cgi-bin/login.lua', '/cgi-bin/getsetup.lua', '/cgi-bin/clistreampoll.cgi'] as const;
type ReadPath = (typeof READS)[number];

export interface XwebConfig { url: string; user: string; password: string }
export interface Timing { idleMs: number; refreshMs: number; retryMs: number; rejectedMs: number; staleMs: number; pollGapMs: number; openMs: number }
const TIMING: Timing = { idleMs: 10 * 60_000, refreshMs: 60_000, retryMs: 15_000, rejectedMs: 10 * 60_000, staleMs: 90_000, pollGapMs: 2_000, openMs: 15_000 };

/** the XWEB said no to the account: trying again soon would only lock it */
class Rejected extends Error {}
const LOGIN_ERRORS: Record<string, string> = {
  INVALID_USERNAME: 'ชื่อผู้ใช้หรือรหัสผ่านของ XWEB ไม่ถูกต้อง', INVALID_PASSWORD: 'ชื่อผู้ใช้หรือรหัสผ่านของ XWEB ไม่ถูกต้อง',
  DISABLED_USER: 'บัญชี XWEB นี้ถูกปิดใช้งาน', EXPIRED_USER: 'บัญชี XWEB นี้หมดอายุ', UPDATE_PASSWORD: 'XWEB ให้ตั้งรหัสผ่านใหม่ก่อน — เข้าหน้าเว็บ XWEB แล้วเปลี่ยนรหัส',
  LOGIN_LOCK: 'XWEB ล็อกการเข้าสู่ระบบอยู่', UPDATE_LOCK: 'XWEB กำลังอัปเดต',
};
const sleep = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms).unref(); });

export class XwebClient {
  setup: Setup = new Map();
  live = new Live();
  systemName = '';
  error: string | null = null;
  transport: 'websocket' | 'poll' | null = null;
  lastMessageAt = 0;
  private lastLook = 0;
  private running = false;
  private blockedUntil = 0;
  private ws: WebSocket | null = null;
  private t: Timing;

  constructor(private cfg: XwebConfig, timing: Partial<Timing> = {}) { this.t = { ...TIMING, ...timing }; }

  /** called by every request of the page: starts the session, and keeps it alive */
  look() {
    this.lastLook = Date.now();
    if (this.running || Date.now() < this.blockedUntil) return;
    this.running = true;
    void this.run().finally(() => { this.running = false; });
  }
  get connected() { return this.transport !== null && Date.now() - this.lastMessageAt < this.t.staleMs; }
  private get wanted() { return Date.now() - this.lastLook < this.t.idleMs; }

  private async run() {
    while (this.wanted) {
      let sses = '';
      try {
        const info = await this.call('/cgi-bin/sysinfo.lua', {}).catch(() => null);
        const hardware = String(info?.info?.platform_hardware ?? '');
        try { this.systemName = decodeURIComponent(String(info?.info?.name ?? '')); } catch { this.systemName = String(info?.info?.name ?? ''); }
        const r = await this.call('/cgi-bin/login.lua', { action: 'login', username: this.cfg.user, password: this.cfg.password, initparam: '-1' });
        if (r?.status !== 'ok') throw new Rejected(LOGIN_ERRORS[String(r?.error)] ?? 'XWEB ไม่ให้เข้าสู่ระบบ');
        sses = String(r.user?.sses ?? '');
        if (!sses) throw new Error('XWEB ไม่ส่งรหัส session มา');
        const language = String(r.user?.language ?? 'en');
        await this.loadSetup(sses, language);
        this.live = new Live();
        this.error = null;
        await this.follow(sses, language, hardware);
      } catch (e) {
        this.error = (e as Error).message;
        logger.warn(`xweb: ${this.error}`);
        if (e instanceof Rejected) this.blockedUntil = Date.now() + this.t.rejectedMs;
      } finally {
        this.transport = null;
        this.ws?.terminate(); this.ws = null;
        if (sses) await this.call('/cgi-bin/login.lua', { action: 'logout', SSES: sses }).catch(() => null);
      }
      if (Date.now() < this.blockedUntil || !this.wanted) return;
      await sleep(this.t.retryMs);
    }
  }

  private async loadSetup(sses: string, language: string) {
    const setup = parseSetup(await this.call('/cgi-bin/getsetup.lua', { SSES: sses, language }));
    if (!setup.size) throw new Error('XWEB ไม่ส่งรายชื่ออุปกรณ์มา (บัญชีนี้อาจไม่มีสิทธิ์ดูอุปกรณ์)');
    this.setup = setup;
  }

  /** receives live values until nobody looks, or the session ends */
  private async follow(sses: string, language: string, hardware: string) {
    let ended = '', nextRefresh = Date.now() + this.t.refreshMs;
    const take = (text: string) => {
      const list = parseFrame(text);
      if (list.length) this.lastMessageAt = Date.now();
      for (const m of list) {
        this.live.apply(m);
        const kind = m.message?.m;
        if (kind === 'reloadDeviceSetup') void this.loadSetup(sses, language).catch((e) => logger.warn(`xweb setup: ${(e as Error).message}`));
        if (kind === 'systemReboot' || kind === 'systemShutdown' || kind === 'systemUpdate') ended = 'XWEB กำลังรีสตาร์ตหรืออัปเดต';
      }
    };
    const alive = async () => {
      if (ended) throw new Error(ended);
      if (Date.now() < nextRefresh) return;
      nextRefresh = Date.now() + this.t.refreshMs;
      const r = await this.call('/cgi-bin/login.lua', { action: 'refresh', SSES: sses });
      if (r?.status !== 'ok') throw new Error('session ของ XWEB หมดอายุ — กำลังเข้าใหม่');
    };

    if (await this.openSocket(sses, hardware, take)) {
      this.transport = 'websocket';
      this.lastMessageAt = Date.now();
      const step = Math.min(1000, this.t.refreshMs);
      while (this.wanted) {
        await sleep(step);
        await alive();
        if (this.ws?.readyState !== WebSocket.OPEN) throw new Error('การเชื่อมต่อกับ XWEB หลุด — กำลังต่อใหม่');
        if (Date.now() - this.lastMessageAt > this.t.staleMs) throw new Error('XWEB ไม่ส่งค่ามา — กำลังต่อใหม่');
      }
      return;
    }
    take(await this.text('/cgi-bin/clistreampoll.cgi', { init: '1', sses }));
    this.transport = 'poll';
    while (this.wanted) {
      await sleep(this.t.pollGapMs);
      await alive();
      take(await this.text('/cgi-bin/clistreampoll.cgi', { sses }));
    }
  }

  private openSocket(sses: string, hardware: string, take: (s: string) => void): Promise<boolean> {
    return new Promise((resolve) => {
      const url = this.cfg.url.replace(/^http/i, 'ws').replace(/\/+$/, '') + '/evocli';
      const ws = new WebSocket(url, /^x86_/.test(hardware) ? 'dumb-increment-protocol' : undefined, { handshakeTimeout: this.t.openMs, rejectUnauthorized: !this.selfSigned, maxPayload: 32 << 20 });
      this.ws = ws;
      ws.on('open', () => { ws.send(sses); resolve(true); });
      ws.on('message', (data) => take(data.toString()));
      ws.on('error', (e) => { logger.debug(`xweb socket: ${e.message}`); resolve(false); });
      ws.on('close', () => resolve(false));
    });
  }

  /** https on an IP address = the device's own certificate */
  private get selfSigned() { return /^https:\/\/\d+(\.\d+){3}([:/]|$)/i.test(this.cfg.url); }

  private async call(path: ReadPath, form: Record<string, string>): Promise<any> {
    const s = await this.text(path, form);
    try { return JSON.parse(s); } catch { throw new Error(`XWEB ตอบ ${path} มาในรูปแบบที่อ่านไม่ได้`); }
  }

  private text(path: ReadPath, form: Record<string, string>): Promise<string> {
    if (!READS.includes(path)) return Promise.reject(new Error('ไม่อนุญาต'));
    const u = new URL(this.cfg.url.replace(/\/+$/, '') + path), body = new URLSearchParams(form).toString();
    return new Promise((resolve, reject) => {
      const req = (u.protocol === 'https:' ? https : http).request(u, {
        method: 'POST', timeout: 60_000, rejectUnauthorized: !this.selfSigned,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'Content-Length': Buffer.byteLength(body) },
      }, (res) => {
        const parts: Buffer[] = []; let n = 0;
        res.on('data', (c: Buffer) => { n += c.length; if (n > 40 << 20) req.destroy(new Error('คำตอบใหญ่เกินไป')); else parts.push(c); });
        res.on('error', reject);
        res.on('end', () => (res.statusCode === 200 ? resolve(Buffer.concat(parts).toString('utf8')) : reject(new Error(`XWEB ตอบ ${path} ด้วยสถานะ ${res.statusCode}`))));
      });
      req.on('timeout', () => req.destroy(new Error('หมดเวลารอ XWEB')));
      req.on('error', (e: NodeJS.ErrnoException) => reject(e.code ? new Error(`ติดต่อ XWEB ไม่ได้ (${e.code})`) : e));
      req.end(body);
    });
  }
}
