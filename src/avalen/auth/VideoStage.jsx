// The looping background film behind sign-up and sign-in (UX overhaul Phase 4).
// Each clip keeps its own <video>, so moving between steps never restarts it; changing
// clips cross-fades. The still poster shows at once, stays when the film can't play
// (Reduce Motion, data saver, Low Power Mode, an error), and the film fades in over it.
// Muted with no audio track, so it never takes audio focus from the user's music.
import React, { useEffect, useRef, useState } from 'react';
import { inNativeApp } from '../features.js';

export const CLIPS = { ropes: 'welcome-ropes', dumbbells: 'auth-dumbbells' };
export const posterFor = (clip) => `/media/auth/${CLIPS[clip]}-poster.jpg`;

// Stills only: the user asked for less motion or less data.
export function stillOnly() {
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    if (document.documentElement.dataset.motion === 'reduced') return true;
    const net = navigator.connection;
    return Boolean(net?.saveData || /(^|-)2g$/.test(net?.effectiveType || ''));
  } catch { return false; }
}

let hevc;
// The app bundles the full-size film (HEVC where the device plays it); the browser gets
// the lighter 720p version unless the screen is wide and the connection isn't slow.
export function sourceFor(clip) {
  const base = `/media/auth/${CLIPS[clip]}`;
  hevc ??= (() => { try { return document.createElement('video').canPlayType('video/mp4; codecs="hvc1"') === 'probably'; } catch { return false; } })();
  if (inNativeApp()) return hevc ? `${base}-1920.hevc.mp4` : `${base}-1920.mp4`;
  const slow = /3g/.test(navigator.connection?.effectiveType || '');
  return !slow && window.innerWidth > 820 ? `${base}-1920.mp4` : `${base}-1280.mp4`;
}

// Warms the posters while the welcome screen is showing, so the first video screen
// never flashes black.
export function preloadPosters() {
  for (const clip of Object.keys(CLIPS)) { const img = new Image(); img.src = posterFor(clip); }
}

export function VideoStage({ clip }) {
  const [still] = useState(stillOnly);
  const [mounted, setMounted] = useState(() => [clip]);
  const [playing, setPlaying] = useState({});
  const [failed, setFailed] = useState({});
  const videos = useRef({});
  useEffect(() => { setMounted((list) => (list.includes(clip) ? list : [...list, clip])); }, [clip]);
  useEffect(() => {
    const timers = [];
    for (const [name, video] of Object.entries(videos.current)) {
      if (!video) continue;
      if (name === clip) {
        if (document.visibilityState !== 'hidden') video.play()?.catch(() => setFailed((f) => ({ ...f, [name]: true })));
      } else timers.push(setTimeout(() => video.pause(), 800));
    }
    return () => timers.forEach(clearTimeout);
  }, [clip, mounted]);
  // Pause while the app is in the background; carry on where it was when it returns.
  useEffect(() => {
    const onVisibility = () => {
      const video = videos.current[clip];
      if (!video) return;
      if (document.visibilityState === 'hidden') video.pause();
      else video.play()?.catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [clip]);
  const attach = (name) => (video) => {
    videos.current[name] = video;
    if (!video) return;
    video.muted = true; video.defaultMuted = true;
    try { video.disableRemotePlayback = true; } catch {}
  };
  return <div className="auth-video" aria-hidden="true">
    {mounted.map((name) => <div key={name} className={`auth-video-layer ${name === clip ? 'is-active' : ''}`}>
      <img src={posterFor(name)} alt="" decoding="async"/>
      {!still && !failed[name] && <video
        ref={attach(name)}
        className={playing[name] ? 'is-playing' : ''}
        src={sourceFor(name)}
        muted playsInline loop preload="auto"
        x-webkit-airplay="deny"
        onPlaying={() => setPlaying((p) => ({ ...p, [name]: true }))}
        onError={() => setFailed((f) => ({ ...f, [name]: true }))}
      />}
    </div>)}
    <div className="auth-video-scrim"/>
  </div>;
}
