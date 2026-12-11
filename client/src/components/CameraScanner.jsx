import { useEffect, useRef, useState } from 'react';

// Reads a barcode with the phone or laptop camera. The zxing library is only
// downloaded when someone opens the scanner, so it doesn't slow down other pages.
// Browsers only allow the camera on https (or localhost).
export default function CameraScanner({ onDetected, onClose }) {
  const dialogRef = useRef(null);
  const videoRef = useRef(null);
  const onDetectedRef = useRef(onDetected);
  const [error, setError] = useState('');

  onDetectedRef.current = onDetected;

  useEffect(() => {
    dialogRef.current?.showModal();
    let stopped = false;
    let controls = null;

    async function start() {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const reader = new BrowserMultiFormatReader();
        controls = await reader.decodeFromVideoDevice(undefined, videoRef.current, (result, err, scanner) => {
          if (result) {
            scanner.stop();
            onDetectedRef.current(result.getText());
          }
        });
        if (stopped) controls.stop();
      } catch {
        if (!stopped) setError('Couldn’t open the camera. Allow camera access in the browser, or type the barcode instead.');
      }
    }

    start();
    return () => {
      stopped = true;
      if (controls) controls.stop();
    };
  }, []);

  return (
    <dialog ref={dialogRef} className="dialog" onClose={onClose} aria-labelledby="scan-title">
      <h2 id="scan-title">Scan a barcode</h2>
      <p className="muted">Hold the barcode inside the frame. It scans on its own.</p>
      {error ? <p className="error-text">{error}</p> : <video ref={videoRef} className="camera" muted playsInline />}
      <div className="dialog-actions">
        <button type="button" className="button ghost" onClick={() => dialogRef.current.close()}>Close</button>
      </div>
    </dialog>
  );
}
