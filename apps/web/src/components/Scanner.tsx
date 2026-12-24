'use client';
import jsQR from 'jsqr';
import { useEffect, useRef, useState } from 'react';
import { Field, Notice, Sheet } from './ui';

function read(source: HTMLVideoElement | ImageBitmap, w: number, h: number): { code: string | null; canvas: HTMLCanvasElement } {
  const k = Math.min(1, 900 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { code: jsQR(img.data, img.width, img.height)?.data ?? null, canvas };
}

/** Lee el QR en vivo, desde una foto o por el código escrito. La foto leída queda como respaldo. */
export function Scanner({ open, onClose, title, onCode }: {
  open: boolean; onClose: () => void; title: string; onCode: (code: string, photo: string | null) => Promise<string | null>;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const busy = useRef(false);
  const [camera, setCamera] = useState<'starting' | 'on' | 'off'>('starting');
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const handler = useRef(onCode);
  handler.current = onCode;

  const submit = async (code: string, photo: string | null) => {
    if (busy.current) return;
    busy.current = true;
    setError((await handler.current(code, photo)) ?? '');
    // Pausa para no repetir el mismo error muchas veces por segundo.
    setTimeout(() => { busy.current = false; }, 1500);
  };

  useEffect(() => {
    if (!open) return;
    setError(''); setTyped(''); setCamera('starting'); busy.current = false;
    let stream: MediaStream | null = null, timer = 0, dead = false;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    if (!navigator.mediaDevices?.getUserMedia) { setCamera('off'); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(async (s) => {
      stream = s;
      if (dead || !video.current) return stop();
      video.current.srcObject = s;
      await video.current.play();
      setCamera('on');
      timer = window.setInterval(() => {
        const v = video.current;
        if (!v?.videoWidth || busy.current) return;
        const { code, canvas } = read(v, v.videoWidth, v.videoHeight);
        if (code) void submit(code, canvas.toDataURL('image/jpeg', 0.7));
      }, 250);
    }).catch(() => { stop(); if (!dead) setCamera('off'); });
    return () => { dead = true; clearInterval(timer); stop(); };
  }, [open]);

  const fromPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      const { code, canvas } = read(bmp, bmp.width, bmp.height);
      if (!code) return setError('No se ve el QR en la foto. Acércate un poco y evita los reflejos');
      await submit(code, canvas.toDataURL('image/jpeg', 0.7));
    } catch { setError('No se pudo abrir esa foto'); }
  };

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="grid gap-4">
        {camera !== 'off' && <video ref={video} muted playsInline className="aspect-square w-full rounded-xl bg-ink object-cover" />}
        {camera === 'starting' && <p>Abriendo la cámara. Acepta el permiso si aparece.</p>}
        {camera === 'on' && <p>Apunta al QR de la etiqueta. Se lee solo.</p>}
        {camera === 'off' && <Notice>La cámara en vivo no está disponible aquí. Saca una foto al QR o escribe el código.</Notice>}
        {error && <Notice bad>{error}</Notice>}
        <label className="btn-plain focus-within:ring-2 focus-within:ring-leaf">Sacar foto al QR
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { void fromPhoto(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void submit(typed, null); }}>
          <Field label="Código de la etiqueta" value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} autoComplete="off" autoCapitalize="characters" maxLength={6} className="flex-1" />
          <button className="btn-main" disabled={typed.length < 6}>Usar</button>
        </form>
      </div>
    </Sheet>
  );
}
