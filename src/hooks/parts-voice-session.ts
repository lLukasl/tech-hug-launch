export type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
};

export function voiceErrorMessage(error: string) {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "O acesso à voz foi bloqueado. Abra o site diretamente no Chrome ou Safari e permita o microfone nas configurações do navegador.";
    case "audio-capture":
      return "O microfone não está disponível. Confira a permissão e feche outros aplicativos que estejam usando o microfone.";
    case "network":
      return "O serviço de reconhecimento de voz não conseguiu conectar. Confira sua internet e tente no Chrome ou Safari, fora do WhatsApp ou Instagram.";
    case "no-speech":
      return "Nenhuma fala foi detectada. Toque em Ditar peças e fale perto do microfone.";
    case "language-not-supported":
      return "Este navegador não reconhece voz em português. Tente no Chrome atualizado ou digite o pedido.";
    default:
      return "O navegador interrompeu o reconhecimento. Tente no Chrome ou Safari atualizado ou digite o pedido.";
  }
}

/** Keeps interim text until the final result, including browsers that end early. */
export function createPartsVoiceSession(recognition: Recognition, callbacks: {
  onText(text: string): void;
  onPreview(text: string): void;
  onError(message: string): void;
  onDone(): void;
}) {
  let text = "";
  let finished = false;
  let ended = false;
  let speechEnded = false;
  let speaking = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = () => { if (timer !== undefined) clearTimeout(timer); timer = undefined; };
  const detach = () => {
    recognition.onresult = recognition.onerror = recognition.onend = null;
    recognition.onspeechstart = recognition.onspeechend = null;
  };
  function finish() {
    if (finished) return;
    finished = true;
    clear();
    detach();
    if (!ended) { try { recognition.stop(); } catch { /* Already stopped by the browser. */ } }
    if (text.trim()) callbacks.onText(text.trim());
    callbacks.onPreview("");
    callbacks.onDone();
  }
  function pause() {
    clear();
    timer = setTimeout(finish, 2000);
  }
  recognition.lang = "pt-BR";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onspeechstart = () => { speaking = true; speechEnded = false; clear(); };
  recognition.onspeechend = () => { speaking = false; speechEnded = true; pause(); };
  recognition.onresult = (event) => {
    text = Array.from(event.results).map((result) => result[0]?.transcript ?? "").join(" ").trim();
    callbacks.onPreview(text);
    // Some mobile browsers omit speechend; use the last transcript as fallback.
    if (!speaking && !speechEnded) pause();
  };
  recognition.onerror = (event) => {
    // A normal stop can emit aborted; do not report it as a failed dictation.
    if (event.error !== "aborted" && !(event.error === "no-speech" && text)) {
      callbacks.onError(voiceErrorMessage(event.error));
    }
    finish();
  };
  recognition.onend = () => {
    ended = true;
    if (text) { if (timer === undefined) pause(); }
    else { callbacks.onError(voiceErrorMessage("no-speech")); finish(); }
  };
  return {
    stop: finish,
    dispose() {
      finished = true;
      clear();
      detach();
      try { recognition.abort(); } catch { /* No active recording. */ }
    },
  };
}