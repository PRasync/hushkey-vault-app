import React, { useState, useRef, useEffect, useCallback } from "react";
import { Upload, Eye, EyeOff, CameraOff } from "lucide-react";
import jsQR from "jsqr";
import { Dialog, DialogHeader } from "./ui/Dialog";
import { inputClass, labelClass } from "./ui/styles";
import { Tabs } from "./ui/Tabs";
import { IconButton } from "./ui/IconButton";
import { Button } from "./ui/Button";

interface TotpSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (secret: string) => void;
  currentSecret?: string;
}

const TotpSetupModal: React.FC<TotpSetupModalProps> = ({
  isOpen,
  onClose,
  onSave,
  currentSecret,
}) => {
  const [mode, setMode] = useState<"manual" | "camera" | "upload">("manual");
  const [secret, setSecret] = useState(currentSecret || "");
  const [showSecret, setShowSecret] = useState(false);
  const [error, setError] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [hasCamera, setHasCamera] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanIntervalRef = useRef<number | null>(null);

  const extractTotpSecret = (data: string): string | null => {
    try {
      const url = new URL(data);
      if (url.protocol === "otpauth:") {
        const secret = url.searchParams.get("secret");
        if (secret) return secret.replace(/\s/g, "").toUpperCase();
      }
    } catch {
      const cleaned = data.replace(/\s/g, "").toUpperCase();
      if (/^[A-Z2-7]+$/.test(cleaned)) return cleaned;
    }
    return null;
  };

  // Check camera availability
  useEffect(() => {
    const checkCamera = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter(
          (device) => device.kind === "videoinput"
        );
        setHasCamera(videoDevices.length > 0);
      } catch {
        setHasCamera(false);
      }
    };

    if (isOpen) {
      checkCamera();
    }
  }, [isOpen]);

  // Check camera permission status
  const checkCameraPermission = useCallback(async (): Promise<boolean> => {
    try {
      // Check if Permissions API is available
      if ('permissions' in navigator) {
        const result = await navigator.permissions.query({ name: 'camera' as PermissionName });
        return result.state === 'granted';
      }
      // If Permissions API not available, we'll try to access camera directly
      return false;
    } catch {
      // Permissions API might not be supported, proceed with camera access attempt
      return false;
    }
  }, []);

  // Start camera stream
  const startCamera = useCallback(async () => {
    setCameraError("");
    setIsCameraLoading(true);
    setIsScanning(true);

    try {
      // First check if we already have permission
      const hasPermission = await checkCameraPermission();
      
      // Request camera access (this will prompt if permission not granted)
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsCameraLoading(false);
      }
    } catch (err: any) {
      console.error("Camera error:", err);
      setIsScanning(false);
      setIsCameraLoading(false);

      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setCameraError(
          "The camera is blocked. Allow it in your browser settings, or use a picture."
        );
      } else if (err.name === "NotFoundError") {
        setCameraError("No camera found. Use a picture instead.");
        setHasCamera(false);
      } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        setCameraError(
          "Another app uses the camera. Close it and try again."
        );
      } else {
        setCameraError(
          "The camera did not start. Use a picture instead."
        );
      }
    }
  }, [checkCameraPermission]);

  // Stop camera stream
  const stopCamera = useCallback(() => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setIsScanning(false);
    setIsCameraLoading(false);
  }, []);

  // Scan video frame for QR code
  const scanFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || !isScanning) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    if (!ctx || video.videoWidth === 0) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(imageData.data, imageData.width, imageData.height);

    if (code) {
      const extractedSecret = extractTotpSecret(code.data);
      if (extractedSecret) {
        setSecret(extractedSecret);
        setMode("manual");
        setError("");
        stopCamera();
      }
    }
  }, [isScanning, stopCamera]);

  // Start scanning loop when camera is active
  useEffect(() => {
    if (mode === "camera" && isScanning && videoRef.current) {
      scanIntervalRef.current = window.setInterval(scanFrame, 200);
    }

    return () => {
      if (scanIntervalRef.current) {
        clearInterval(scanIntervalRef.current);
        scanIntervalRef.current = null;
      }
    };
  }, [mode, isScanning, scanFrame]);

  // Cleanup on close/unmount
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setMode("manual");
      setCameraError("");
      setError("");
    }

    return () => {
      stopCamera();
    };
  }, [isOpen, stopCamera]);

  if (!isOpen) return null;

  const handleSave = () => {
    const cleaned = secret.replace(/\s/g, "").toUpperCase();
    if (!cleaned) {
      setError("Type the key first");
      return;
    }
    if (!/^[A-Z2-7]+$/.test(cleaned)) {
      setError("A key has only letters and the numbers 2 to 7");
      return;
    }
    onSave(cleaned);
    onClose();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");

        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);

          if (code) {
            const extractedSecret = extractTotpSecret(code.data);
            if (extractedSecret) {
              setSecret(extractedSecret);
              setMode("manual");
              setError("");
            } else {
              setError("This QR code is not for two-factor codes");
            }
          } else {
            setError("There is no QR code in this picture");
          }
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  const handleStartCamera = async () => {
    setMode("camera");
    setError("");
    setCameraError("");
    
    // Small delay to ensure UI updates before camera request
    await new Promise(resolve => setTimeout(resolve, 100));
    startCamera();
  };

  const showMode = (next: "manual" | "camera" | "upload") => {
    if (next === "camera") return void handleStartCamera();
    stopCamera();
    setError("");
    setMode(next);
  };

  return (
    <Dialog label="Two-factor key" onClose={handleClose} closeOnBackdrop={false} className="max-w-md">
      <DialogHeader title="Two-factor key" onClose={handleClose} />

      <div className="p-5 space-y-5 overflow-y-auto">
        <Tabs label="How to add the key" full value={mode} onChange={showMode}
          tabs={[
            { value: "manual", label: "Type it" },
            ...(hasCamera ? [{ value: "camera" as const, label: "Camera" }] : []),
            { value: "upload", label: "Picture" },
          ]} />

        {mode === "manual" && (
          <div>
            <label htmlFor="totp-secret-key" className={labelClass}>Key from the website</label>
            <div className="flex items-center gap-1">
              <input
                id="totp-secret-key"
                type={showSecret ? "text" : "password"}
                autoComplete="off"
                value={secret}
                onChange={(event) => { setSecret(event.target.value); setError(""); }}
                className={`${inputClass} font-mono`}
                data-autofocus
              />
              <IconButton label={showSecret ? "Hide key" : "Show key"} onClick={() => setShowSecret(!showSecret)}>
                {showSecret ? <EyeOff size={18} /> : <Eye size={18} />}
              </IconButton>
            </div>
          </div>
        )}

        {mode === "camera" && (
          <div className="relative w-full aspect-video flex items-center justify-center bg-canvas rounded-control overflow-hidden border border-divider">
            {cameraError ? (
              <p role="alert" className="p-4 flex flex-col items-center gap-3 text-center text-label text-fix">
                <CameraOff size={24} /> {cameraError}
              </p>
            ) : isCameraLoading ? (
              <p role="status" className="p-4 text-center text-body text-dim">Allow the camera, then hold it over the QR code</p>
            ) : (
              <>
                <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
                <span className="absolute inset-0 m-auto h-4/5 aspect-square border-2 border-ink rounded-control pointer-events-none" aria-hidden="true" />
              </>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>
        )}

        {mode === "upload" && (
          <>
            <Button className="w-full" onClick={() => fileInputRef.current?.click()}>
              <Upload size={16} /> Choose a picture of the QR code
            </Button>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
          </>
        )}

        {error && <p role="alert" className="text-label text-fix">{error}</p>}
      </div>

      {mode === "manual" && (
        <div className="p-4 border-t border-divider flex justify-end gap-3">
          <Button variant="ghost" onClick={handleClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSave}>Save</Button>
        </div>
      )}
    </Dialog>
  );
};

export default TotpSetupModal;
