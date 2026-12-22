// Photos (a plat, deed or field notes) shrunk in the browser before sending, and voice typing.

const MAX_SIDE = 1280;

/** A JPEG data URL no larger than about 1.2 MB, or an error message. */
export async function photoToDataUrl(file: File): Promise<string> {
  if (!/^image\//.test(file.type)) throw new Error('Choose a photo or image file.');
  if (file.size > 25 * 1024 * 1024) throw new Error('That image is too large (max 25 MB).');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("That image couldn't be read."));
      i.src = url;
    });
    let scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    for (let quality = 0.82; ; quality -= 0.12) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error("That image couldn't be read.");
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length < 1_500_000) return data;
      if (quality < 0.4) { scale *= 0.7; quality = 0.94; }
      if (scale < 0.1) throw new Error('That image is too detailed to send.');
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Recognition = { start(): void; stop(): void; abort(): void; lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: any) => void) | null; onend: (() => void) | null; onerror: ((e: any) => void) | null };

export const voiceSupported = () => typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

/** Starts dictation. onText gets the words heard so far in this session; returns a stop function. */
export function startVoice(onText: (text: string, final: boolean) => void, onEnd: (error?: string) => void): () => void {
  const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  const rec: Recognition = new Ctor();
  rec.lang = navigator.language || 'en-US';
  rec.interimResults = true;
  rec.continuous = true;
  let failed: string | undefined;
  rec.onresult = (e: any) => {
    let text = '';
    let final = true;
    for (let i = 0; i < e.results.length; i++) {
      text += e.results[i][0].transcript;
      if (!e.results[i].isFinal) final = false;
    }
    onText(text, final);
  };
  rec.onerror = (e: any) => { failed = e?.error === 'not-allowed' ? 'Microphone access was blocked.' : e?.error === 'no-speech' ? undefined : "Voice typing stopped."; };
  rec.onend = () => onEnd(failed);
  rec.start();
  return () => rec.stop();
}
