'use client';

import { Capacitor } from '@capacitor/core';
import { CallAudioRoute } from './native-call-audio-plugin';

export async function requestNativeMediaPermissions(mode: 'audio' | 'video'): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return true;
  try { await CallAudioRoute.requestMediaPermissions({ mode }); return true; } catch (error) {
    const message = String(error).toLowerCase();
    // Older installed APKs do not contain this native plugin; fall back to WebView getUserMedia permissions.
    if (message.includes('not implemented') || message.includes('unimplemented')) return true;
    return false;
  }
}

export async function startNativeCallRingtone(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try { await CallAudioRoute.startRingtone(); return true; } catch { return false; }
}

export async function stopNativeCallRingtone(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try { await CallAudioRoute.stopRingtone(); } catch {}
}

export async function setNativeSpeakerphone(enabled: boolean): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try { const result = await CallAudioRoute.setSpeakerphone({ enabled }); return result.speakerOn === enabled; } catch { return false; }
}

export async function resetNativeCallAudio(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try { await CallAudioRoute.resetCallAudio(); } catch {}
}
