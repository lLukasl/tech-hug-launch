import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartsVoiceSession, voiceErrorMessage, type Recognition } from "./parts-voice-session";

function setup() {
  const recognition: Recognition = {
    lang: "", continuous: false, interimResults: false,
    start: vi.fn(), stop: vi.fn(), abort: vi.fn(),
    onresult: null, onerror: null, onend: null, onspeechstart: null, onspeechend: null,
  };
  const callbacks = { onText: vi.fn(), onPreview: vi.fn(), onError: vi.fn(), onDone: vi.fn() };
  const session = createPartsVoiceSession(recognition, callbacks);
  const result = (...texts: string[]) => recognition.onresult?.({ results: texts.map((transcript) => [{ transcript }]) });
  return { recognition, callbacks, session, result };
}
describe("ditado de peças", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("organiza uma única vez após dois segundos de silêncio, sem cortar a fala", () => {
    const { recognition, callbacks, result } = setup();
    expect(recognition.continuous).toBe(true);
    expect(recognition.interimResults).toBe(true);
    recognition.onspeechstart?.();
    result("duas telas iPhone 11");
    vi.advanceTimersByTime(3000);
    expect(callbacks.onText).not.toHaveBeenCalled();
    recognition.onspeechend?.();
    vi.advanceTimersByTime(1999);
    expect(callbacks.onText).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(callbacks.onText).toHaveBeenCalledExactlyOnceWith("duas telas iPhone 11");
    expect(recognition.stop).toHaveBeenCalledOnce();
    expect(callbacks.onDone).toHaveBeenCalledOnce();
  });
  it("reinicia a contagem se a pessoa voltar a falar", () => {
    const { recognition, callbacks, result } = setup();
    recognition.onspeechstart?.(); result("uma tela"); recognition.onspeechend?.();
    vi.advanceTimersByTime(1500);
    recognition.onspeechstart?.(); result("uma tela", "uma bateria");
    vi.advanceTimersByTime(2000);
    expect(callbacks.onText).not.toHaveBeenCalled();
    recognition.onspeechend?.(); vi.advanceTimersByTime(2000);
    expect(callbacks.onText).toHaveBeenCalledExactlyOnceWith("uma tela uma bateria");
  });
  it("usa a versão final sem duplicar resultados parciais e tolera fim antecipado", () => {
    const { recognition, callbacks, result } = setup();
    result("duas telas iPhone"); vi.advanceTimersByTime(1000);
    result("duas telas iPhone 11"); recognition.onend?.();
    vi.advanceTimersByTime(1999); expect(callbacks.onText).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(callbacks.onText).toHaveBeenCalledExactlyOnceWith("duas telas iPhone 11");
    expect(callbacks.onError).not.toHaveBeenCalled();
  });
  it("não reinicia a pausa quando chega o resultado final depois de speechend", () => {
    const { recognition, callbacks, result } = setup();
    recognition.onspeechstart?.(); result("uma tela"); recognition.onspeechend?.();
    vi.advanceTimersByTime(1000); result("uma tela A20");
    vi.advanceTimersByTime(1000);
    expect(callbacks.onText).toHaveBeenCalledExactlyOnceWith("uma tela A20");
  });
  it("parada manual entrega o texto e impede entrega duplicada pelo timer", () => {
    const { callbacks, session, result } = setup();
    result("uma bateria"); session.stop(); session.stop(); vi.advanceTimersByTime(3000);
    expect(callbacks.onText).toHaveBeenCalledExactlyOnceWith("uma bateria");
  });
  it("preserva texto reconhecido em caso de falha de conexão e explica o erro", () => {
    const { recognition, callbacks, result } = setup();
    result("uma bateria"); recognition.onerror?.({ error: "network" });
    expect(callbacks.onText).toHaveBeenCalledExactlyOnceWith("uma bateria");
    expect(callbacks.onError).toHaveBeenCalledWith(expect.stringContaining("internet"));
  });
  it("não trata parada normal como falha e não organiza um pedido vazio", () => {
    const { recognition, callbacks } = setup();
    recognition.onerror?.({ error: "aborted" });
    expect(callbacks.onError).not.toHaveBeenCalled();
    expect(callbacks.onText).not.toHaveBeenCalled();
    expect(callbacks.onDone).toHaveBeenCalledOnce();
  });
  it("informa falta de fala sem salvar texto vazio", () => {
    const { recognition, callbacks } = setup(); recognition.onend?.();
    expect(callbacks.onError).toHaveBeenCalledWith(expect.stringContaining("Nenhuma fala"));
    expect(callbacks.onText).not.toHaveBeenCalled();
  });
  it("limpa a gravação e o timer ao sair da tela", () => {
    const { recognition, callbacks, session, result } = setup();
    result("uma tela"); session.dispose(); vi.advanceTimersByTime(2000);
    expect(recognition.abort).toHaveBeenCalledOnce();
    expect(callbacks.onText).not.toHaveBeenCalled();
    expect(recognition.onresult).toBeNull();
  });
  it("distingue bloqueio de permissão e microfone indisponível", () => {
    expect(voiceErrorMessage("not-allowed")).toContain("permita o microfone");
    expect(voiceErrorMessage("audio-capture")).toContain("outros aplicativos");
  });
});