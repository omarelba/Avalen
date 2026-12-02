// Records a short voice note from the microphone, with live levels for a waveform.
// start() must run inside the tap or press that asked for it (Safari needs the gesture
// for both the microphone and Web Audio). stop() resolves with the recording, or null
// when cancelled or empty. Nothing is saved or sent here.
import { useEffect, useRef, useState } from 'react';
import { t } from './i18n.js';

export const VOICE_MAX_SECONDS = 60;

export function useVoiceRecorder({ onLimit } = {}) {
  const [state, setState] = useState('idle'); // idle | starting | recording
  const [seconds, setSeconds] = useState(0), [levels, setLevels] = useState([]), [error, setError] = useState('');
  const recorder = useRef(null), stream = useRef(null), audio = useRef(null), chunks = useRef([]), started = useRef(0);
  const tick = useRef(null), settle = useRef(null), cancelled = useRef(false), limit = useRef(onLimit);
  limit.current = onLimit;
  const cleanup = () => {
    clearInterval(tick.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    audio.current?.close?.().catch(() => {});
    stream.current = null; audio.current = null;
  };
  useEffect(() => () => { cancelled.current = true; if (recorder.current?.state === 'recording') recorder.current.stop(); cleanup(); }, []);

  async function start() {
    if (state !== 'idle') return false;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { setError(t('Recording is unavailable here. Type a message instead.')); return false; }
    setState('starting'); cancelled.current = false;
    let analyser = null;
    try { const Context = window.AudioContext || window.webkitAudioContext; audio.current = new Context(); audio.current.resume().catch(() => {}); } catch { audio.current = null; }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (cancelled.current) { cleanup(); setState('idle'); return false; }
      if (audio.current) { analyser = audio.current.createAnalyser(); analyser.fftSize = 256; audio.current.createMediaStreamSource(stream.current).connect(analyser); }
      const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus'].find((mime) => MediaRecorder.isTypeSupported(mime));
      const r = new MediaRecorder(stream.current, type ? { mimeType: type } : {});
      chunks.current = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      recorder.current = r; r.start(250); started.current = performance.now();
      setSeconds(0); setLevels([]); setState('recording');
      const buffer = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
      tick.current = setInterval(() => {
        const elapsed = (performance.now() - started.current) / 1000;
        setSeconds(Math.floor(elapsed));
        if (buffer) { analyser.getByteTimeDomainData(buffer); let peak = 0; for (const v of buffer) peak = Math.max(peak, Math.abs(v - 128)); setLevels((list) => [...list.slice(-39), Math.min(1, peak / 64)]); }
        if (elapsed >= VOICE_MAX_SECONDS) limit.current?.();
      }, 90);
      return true;
    } catch (e) {
      cleanup(); setState('idle');
      setError(e?.name === 'NotAllowedError' ? t('Allow microphone access in Settings to send voice notes.') : t('The microphone could not start. Try again or type a message.'));
      return false;
    }
  }

  // Finish recording. cancel=true discards it.
  function stop(cancel = false) {
    const r = recorder.current;
    cancelled.current = cancel;
    if (!r || r.state === 'inactive') { cleanup(); setState('idle'); return Promise.resolve(null); }
    return new Promise((resolve) => {
      r.onstop = () => {
        const duration = (performance.now() - started.current) / 1000;
        cleanup(); setState('idle'); setLevels([]); recorder.current = null;
        if (cancel || duration < 0.6 || !chunks.current.length) { resolve(null); return; }
        const type = r.mimeType || 'audio/mp4';
        const ext = type.includes('webm') ? 'webm' : type.includes('ogg') ? 'ogg' : 'm4a';
        resolve({ file: new File(chunks.current, `voice-note.${ext}`, { type }), duration: Math.round(duration * 10) / 10 });
      };
      r.stop();
    });
  }
  return { state, seconds, levels, error, setError, start, stop };
}
