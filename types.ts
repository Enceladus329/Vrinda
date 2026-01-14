export enum AppMode {
  HOME = 'HOME',
  HOST = 'HOST',
  CLIENT = 'CLIENT',
}

export interface Packet {
  id: number;
  timestamp: number;
  payload: number; // Simulated audio amplitude
  status: 'sent' | 'received' | 'dropped' | 'buffered' | 'played';
  delay: number;
}

export interface Peer {
  id: string;
  name: string;
  latency: number;
  status: 'connected' | 'syncing' | 'stable';
}

export interface AudioStats {
  rms: number;
  frequencyData: Uint8Array;
}