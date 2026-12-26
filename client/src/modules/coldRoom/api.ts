import { get, put } from '@/api/client';

export type Verdict = 'pass' | 'defrost' | 'real' | 'watch' | 'unknown' | 'nodata' | 'notarget';
/** [time ms, temperature, set point]; a null temperature = nothing could be read */
export type Point = [number, number | null, number | null];
export interface Episode { from: number; to: number; ended: boolean; peak: number; verdict: Verdict }
export interface RoomData {
  key: string; name: string; target: number | null; points: Point[]; episodes: Episode[];
  live: { device: string | null; problem: string | null; temp: number | null; setpoint: number | null } | null;
}
export interface RecordRow { slot: number; key: string; name: string; readAt: number | null; temp: number | null; setpoint: number | null; target: number | null; verdict: Verdict }
export interface MonthFile { month: string; fileId: string; sheetId: string; atColumnId: string }
export interface Overview {
  now: number; from: number; to: number; enabled: boolean; status: { configured: boolean; connected: boolean; error: string | null };
  everyHours: number; nextRound: number; maxDefrostMin: number; canEdit: boolean; rooms: RoomData[]; records: RecordRow[]; files: MonthFile[];
}
export interface RoomSetting { key: string; name: string; kind: 'chill' | 'ante' | 'other'; target: number | null; deviceId: number | null; deviceName: string | null }
export interface Settings {
  enabled: boolean; rooms: RoomSetting[]; maxDefrostMin: number; dayStart: string; nightStart: string;
  checkedDay: string; checkedNight: string; verifiedDay: string; verifiedNight: string; department: string; causeReal: string; causeDefrost: string;
}
export interface Match { deviceId: number | null; how: 'chosen' | 'layout' | 'name' | null; problem: string | null; candidates: number[] }
export interface SettingsView { settings: Settings; devices: { id: number; addr: string; name: string }[]; match: Record<string, Match>; error: string | null }

export const coldRoomApi = {
  overview: (from: string, to: string) => get<Overview>('/cold-room/overview', { from, to }),
  settings: () => get<SettingsView>('/cold-room/settings'),
  save: (s: Settings) => put<Settings>('/cold-room/settings', s),
};

const TH = 'Asia/Bangkok';
export const hm = (t: number) => new Date(t).toLocaleTimeString('en-GB', { timeZone: TH, hour: '2-digit', minute: '2-digit' });
export const dm = (t: number) => new Date(t).toLocaleDateString('en-GB', { timeZone: TH, day: '2-digit', month: '2-digit' });
export const dayTh = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: TH }).format(new Date(t));
export const deg = (n: number | null | undefined) => (n === null || n === undefined ? '–' : `${n.toFixed(1)} °C`);
export const dur = (ms: number) => { const m = Math.round(ms / 60_000); return m < 60 ? `${m} นาที` : `${Math.floor(m / 60)} ชม.${m % 60 ? ` ${m % 60} นาที` : ''}`; };
