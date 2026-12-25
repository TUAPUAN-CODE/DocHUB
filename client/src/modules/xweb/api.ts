import { get, put } from '@/api/client';

export type State = 'alarm' | 'nolink' | 'maintenance' | 'off' | 'ok' | 'disabled' | 'waiting';
export type Kind = 'analog' | 'setpoint' | 'status' | 'alarm' | 'input' | 'output';
export interface Reading { id: number; label: string; unit: string; value: number | null; on: boolean | null; text: string }
export interface Status { systemName: string; connected: boolean; transport: 'websocket' | 'poll' | null; acquiring: boolean; at: number | null; error: string | null }
export interface Device { id: number; addr: string; name: string; group: string; state: State; probe: Reading | null; setpoint: Reading | null; alarms: { id: number; label: string }[] }
export interface Overview extends Status { devices: Device[] }
export interface Detail extends Status { device: Device & { desc: string | null; points: (Reading & { kind: Kind })[] } }

/** devices that an admin has placed in a room of the 3D layout (room = its name in the model) */
export interface Rooms extends Status { canEdit: boolean; devices: (Device & { room: string })[] }
export interface Match { devices: { id: number; addr: string; name: string; group: string; room: string | null; /** the XWEB now has another name for this id: not shown until confirmed again */ renamedFrom: string | null }[] }

export const xwebApi = {
  rooms: () => get<Rooms>('/xweb/rooms'),
  match: () => get<Match>('/xweb/rooms/match'),
  saveMatch: (rooms: Record<number, string>) => put<{ saved: number }>('/xweb/rooms/match', { rooms }),
  overview: () => get<Overview>('/xweb/overview'),
  device: (id: number) => get<Detail>(`/xweb/devices/${id}`),
};
