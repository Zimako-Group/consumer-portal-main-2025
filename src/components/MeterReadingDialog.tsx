import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Loader2, X } from 'lucide-react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import imageCompression from 'browser-image-compression';
import toast from 'react-hot-toast';
import { storage } from '../firebaseConfig';
import {
  meterUnits, meterValue, readingDate, readingDay, saveConsumerReading, type ConsumerReading,
} from '../services/consumerMeterReadings';

type Location = { latitude: number; longitude: number };

async function uploadPhoto(file: File, accountNumber: string, location: Location) {
  if (!storage) throw new Error('Photo storage is unavailable');
  if (file.size > 5 * 1024 * 1024) throw new Error('The photo must be smaller than 5 MB.');
  const photo = file.size > 1024 * 1024
    ? await imageCompression(file, { maxSizeMB: 1, maxWidthOrHeight: 1920, useWebWorker: true }).catch(() => file)
    : file;
  const target = ref(storage, 'MeterReadings/' + accountNumber + '_' + Date.now() + '.jpg');
  const saved = await uploadBytes(target, photo, {
    contentType: 'image/jpeg',
    customMetadata: {
      accountNumber,
      latitude: String(location.latitude),
      longitude: String(location.longitude),
      timestamp: new Date().toISOString(),
    },
  });
  return getDownloadURL(saved.ref);
}

export default function MeterReadingDialog({ accountNumber, reading, currentMonth, loading, onClose, onSave }: {
  accountNumber: string;
  reading: ConsumerReading | null;
  currentMonth?: ConsumerReading;
  loading: boolean;
  onClose: () => void;
  onSave: (reading: ConsumerReading) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const mounted = useRef(false);
  const savingRef = useRef(false);
  const uploadedPhoto = useRef<{ file: File; url: string }>();
  const [value, setValue] = useState('');
  const [photo, setPhoto] = useState<File>();
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoLocation, setPhotoLocation] = useState<Location>();
  const [showCamera, setShowCamera] = useState(false);
  const [requestingCamera, setRequestingCamera] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const today = readingDay();
  const unit = meterUnits(reading?.meterType ?? '');

  useEffect(() => {
    mounted.current = true;
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    if (!showCamera) return;
    let cancelled = false;
    let stream: MediaStream | undefined;
    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (cancelled) stream.getTracks().forEach(track => track.stop());
        else if (video.current) video.current.srcObject = stream;
      } catch {
        if (!cancelled) {
          setShowCamera(false);
          setMessage('Camera access was unavailable. Check your browser permissions and try again.');
        }
      }
    }
    void startCamera();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach(track => track.stop());
    };
  }, [showCamera]);

  function openCamera() {
    setMessage('');
    if (!navigator.geolocation || !navigator.mediaDevices?.getUserMedia) {
      setMessage('Camera or location access is unavailable on this device.');
      return;
    }
    setRequestingCamera(true);
    navigator.geolocation.getCurrentPosition(position => {
      if (!mounted.current) return;
      setPhotoLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      setRequestingCamera(false);
      setShowCamera(true);
    }, () => {
      if (!mounted.current) return;
      setRequestingCamera(false);
      setMessage('Allow location access to attach a meter photo.');
    }, { enableHighAccuracy: true, timeout: 5000 });
  }

  function capturePhoto() {
    const frame = video.current;
    if (!frame?.videoWidth || !frame.videoHeight) return;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1920 / Math.max(frame.videoWidth, frame.videoHeight));
    canvas.width = Math.round(frame.videoWidth * scale);
    canvas.height = Math.round(frame.videoHeight * scale);
    canvas.getContext('2d')?.drawImage(frame, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!blob || !mounted.current) return;
      setPhoto(new File([blob], 'meter-reading.jpg', { type: 'image/jpeg' }));
      setShowCamera(false);
    }, 'image/jpeg', 0.85);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reading || !accountNumber || loading || savingRef.current || showCamera || requestingCamera) return;
    const number = Number(value);
    if (!value.trim() || !Number.isFinite(number) || number < 0) {
      setMessage('Enter a valid meter reading.');
      return;
    }
    if (reading.current !== null && number <= reading.current) {
      setMessage('Enter a reading higher than the last recorded reading.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setMessage('');
    try {
      if (photo && photoLocation && uploadedPhoto.current?.file !== photo) {
        uploadedPhoto.current = { file: photo, url: await uploadPhoto(photo, accountNumber, photoLocation) };
      }
      const photoUrl = photo && uploadedPhoto.current?.file === photo ? uploadedPhoto.current.url : undefined;
      const saved = await saveConsumerReading({
        accountNumber, day: today, value: number, lastReading: reading, currentMonth,
        photoUrl, location: photoUrl ? photoLocation : null,
      });
      toast.success('Meter reading submitted');
      onSave(saved);
      onClose();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The reading couldn’t be saved. Try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} className="meter-dialog" aria-labelledby="meter-submit-title" onCancel={event => {
      event.preventDefault();
      if (!saving) onClose();
    }}>
      <div className="meter-dialog-inner">
        <header className="meter-dialog-header">
          <div><h2 id="meter-submit-title">Submit meter reading</h2><p>{readingDate(today)}</p></div>
          <button className="meter-icon-button" type="button" aria-label="Close" disabled={saving} onClick={onClose}><X size={20} /></button>
        </header>
        <form onSubmit={submit}>
          {loading ? <p className="meter-dialog-message" role="status">Loading your meter details…</p>
            : !reading ? <p className="meter-dialog-message" role="status">A linked meter couldn’t be found for this account.</p>
            : (
              <>
                <dl className="meter-submit-details">
                  <div><dt>Meter</dt><dd>{reading.meterNumber}</dd></div>
                  <div><dt>Last reading</dt><dd>{meterValue(reading.current, unit)}</dd></div>
                </dl>
                <label className="meter-submit-value">Current reading
                  <span><input type="number" name="currentReading" min="0" step="0.001" inputMode="decimal" required
                    disabled={saving} value={value} placeholder="0" onChange={event => setValue(event.target.value)} /><span>{unit}</span></span>
                </label>
                <div className="meter-camera">
                  {showCamera ? (
                    <>
                      <video ref={video} autoPlay muted playsInline aria-label="Meter camera preview" />
                      <div className="meter-camera-actions">
                        <button type="button" className="meter-secondary" onClick={capturePhoto}>Capture photo</button>
                        <button type="button" className="meter-secondary" onClick={() => setShowCamera(false)}>Close camera</button>
                      </div>
                    </>
                  ) : photo && photoPreview ? (
                    <>
                      <img src={photoPreview} alt="Captured meter reading" />
                      <div className="meter-camera-actions">
                        <button type="button" className="meter-secondary" disabled={saving || requestingCamera} onClick={openCamera}>Retake photo</button>
                        <button type="button" className="meter-secondary" disabled={saving} onClick={() => setPhoto(undefined)}>Remove photo</button>
                      </div>
                    </>
                  ) : (
                    <div className="meter-camera-prompt">
                      <Camera size={22} aria-hidden="true" />
                      <div><strong>Meter photo</strong><p>Camera and location access are needed to attach a photo.</p></div>
                      <button type="button" className="meter-secondary" disabled={saving || requestingCamera} onClick={openCamera}>
                        {requestingCamera ? 'Requesting access…' : 'Take photo'}
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          {message && <p className="meter-dialog-message" role="alert">{message}</p>}
          <div className="meter-dialog-footer">
            <button type="button" className="meter-secondary" disabled={saving} onClick={onClose}>Cancel</button>
            <button type="submit" className="meter-primary" disabled={!reading || loading || saving || showCamera || requestingCamera || !value}>
              {saving && <Loader2 className="motion-safe:animate-spin" size={17} />}{saving ? 'Submitting…' : 'Submit reading'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
