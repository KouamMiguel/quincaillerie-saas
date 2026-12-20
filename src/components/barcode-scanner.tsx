"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Keyboard, ScanLine } from "lucide-react";
import { Alert, Button, Input, Modal } from "./ui";

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code"];

type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/** Détecteur natif (Chrome Android) ou moteur WebAssembly servi par notre site (Safari, Firefox…). */
async function createDetector(): Promise<Detector> {
  const native = (globalThis as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> } })
    .BarcodeDetector;
  if (native) {
    try {
      const supported = (await native.getSupportedFormats?.()) ?? FORMATS;
      const formats = FORMATS.filter((f) => supported.includes(f));
      if (formats.length) return new native({ formats });
    } catch {
      /* on bascule sur le moteur WebAssembly */
    }
  }
  const mod = await import("barcode-detector/ponyfill");
  mod.setZXingModuleOverrides({
    locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `/wasm/${path}` : prefix + path),
  });
  return new mod.BarcodeDetector({ formats: FORMATS as never }) as unknown as Detector;
}

/**
 * Lecture d'un code-barres : caméra arrière du téléphone, ou saisie manuelle
 * (les lecteurs USB / Bluetooth tapent le code puis « Entrée »).
 */
export function BarcodeScanner({
  open,
  onClose,
  onDetected,
  title = "Scanner un code-barres",
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
  title?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [manual, setManual] = useState("");
  const onDetectedRef = useRef(onDetected);
  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function start() {
      setError(null);
      setStarting(true);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Caméra indisponible sur cet appareil ou ce navigateur. Saisissez le code à la main.");
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (stopped) return;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        const detector = await createDetector();
        setStarting(false);

        const tick = async () => {
          if (stopped) return;
          try {
            if (video.readyState >= 2) {
              const codes = await detector.detect(video);
              const value = codes.find((c) => c.rawValue)?.rawValue?.trim();
              if (value) {
                stopped = true;
                if ("vibrate" in navigator) navigator.vibrate?.(80);
                onDetectedRef.current(value);
                return;
              }
            }
          } catch {
            /* image illisible : on réessaie */
          }
          timer = setTimeout(tick, 200);
        };
        tick();
      } catch (e) {
        setStarting(false);
        const err = e as { name?: string; message?: string };
        setError(
          err.name === "NotAllowedError"
            ? "Accès à la caméra refusé. Autorisez la caméra dans les réglages du navigateur, ou saisissez le code à la main."
            : err.name === "NotFoundError"
              ? "Aucune caméra détectée. Saisissez le code à la main."
              : err.message || "Impossible de démarrer la caméra.",
        );
      }
    }
    start();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open]);

  function submitManual() {
    const v = manual.trim();
    if (v) {
      onDetected(v);
      setManual("");
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={title} description="Placez le code-barres dans le cadre, bien éclairé.">
      <div className="space-y-4">
        {error ? (
          <Alert tone="warning" title="Caméra indisponible">
            {error}
          </Alert>
        ) : (
          <div className="relative overflow-hidden rounded-2xl bg-slate-900">
            <video ref={videoRef} className="aspect-[4/3] w-full object-cover" playsInline muted />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-28 w-4/5 rounded-xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
                <ScanLine className="mx-auto mt-10 h-6 w-6 animate-pulse text-accent-400" />
              </div>
            </div>
            {starting && (
              <p className="absolute inset-x-0 bottom-2 flex items-center justify-center gap-2 text-sm text-white">
                <Camera className="h-4 w-4" /> Démarrage de la caméra…
              </p>
            )}
          </div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submitManual();
          }}
        >
          <div className="flex-1">
            <Input
              label="Ou saisir / scanner avec un lecteur"
              inputMode="numeric"
              autoComplete="off"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="Ex. 6001234567890"
            />
          </div>
          <Button type="submit" variant="secondary" icon={<Keyboard className="h-4 w-4" />}>
            Valider
          </Button>
        </form>
      </div>
    </Modal>
  );
}
