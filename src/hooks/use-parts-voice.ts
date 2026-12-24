import { useEffect, useRef, useState } from "react";
import { createPartsVoiceSession, type Recognition } from "./parts-voice-session";
type VoiceWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

export function usePartsVoice(onText: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const ref = useRef<ReturnType<typeof createPartsVoiceSession> | null>(null);
  const callback = useRef(onText);
  callback.current = onText;
  useEffect(() => {
    const w = window as VoiceWindow;
    setSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => { ref.current?.dispose(); ref.current = null; };
  }, []);
  function start() {
    const w = window as VoiceWindow;
    const Constructor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Constructor || ref.current) return;
    const recognition = new Constructor();
    const session = createPartsVoiceSession(recognition, {
      onText: (text) => callback.current(text),
      onPreview: setPreview,
      onError: setError,
      onDone: () => { ref.current = null; setListening(false); },
    });
    ref.current = session;
    setError("");
    setPreview("");
    setListening(true);
    try { recognition.start(); } catch { session.dispose(); ref.current = null; setError("Não foi possível iniciar o microfone. Abra o site no Chrome ou Safari e confira a permissão do microfone."); setListening(false); }
  }
  return { supported, listening, error, preview, start, stop: () => ref.current?.stop() };
}