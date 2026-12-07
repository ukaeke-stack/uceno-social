'use client';

import { registerPlugin } from '@capacitor/core';

export type CallAudioRoutePlugin = {
  requestMediaPermissions(options: { mode: 'audio' | 'video' }): Promise<void>;
  startRingtone(): Promise<void>;
  stopRingtone(): Promise<void>;
  setSpeakerphone(options: { enabled: boolean }): Promise<{ speakerOn: boolean }>;
  resetCallAudio(): Promise<void>;
  createIncomingCallChannel(): Promise<void>;
};

// Keep registration in one module: importing separate registerPlugin() calls
// for the same native name causes Capacitor duplicate-registration warnings.
export const CallAudioRoute = registerPlugin<CallAudioRoutePlugin>('CallAudioRoute');
