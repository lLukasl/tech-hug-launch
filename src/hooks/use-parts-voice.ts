import { useEffect, useRef, useState } from "react";

type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type VoiceWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

export function usePartsVoice(onText: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const ref = useRef<Recognition | null>(null);
  const callback = useRef(onText);
  callback.current = onText;
  useEffect(() => {
    const w = window as VoiceWindow;
    setSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => { if (ref.current) { ref.current.onend = null; ref.current.onresult = null; ref.current.onerror = null; ref.current.abort(); } };
  }, []);
  function start() {
    const w = window as VoiceWindow;
    const Constructor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Constructor || listening) return;
    const recognition = new Constructor();
    ref.current = recognition;
    recognition.lang = "pt-BR";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => callback.current(Array.from(event.results).map((r) => r[0]?.transcript ?? "").join(" "));
    recognition.onerror = (event) => setError(event.error === "not-allowed" ? "Permita o microfone nas configurações do navegador ou digite o pedido." : "Não foi possível reconhecer a voz. Tente novamente ou digite o pedido.");
    recognition.onend = () => setListening(false);
    setError("");
    try { recognition.start(); setListening(true); } catch { setError("O microfone não está disponível. Digite o pedido."); setListening(false); }
  }
  return { supported, listening, error, start, stop: () => ref.current?.stop() };
}