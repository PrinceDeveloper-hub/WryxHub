import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  getPresetsForCategory,
  ImagePresetCategory,
  isValidImageSource,
  normalizeImageUrl,
} from '../utils/imageLogic';
import { Icon } from './Icon';
import { SafeImage } from './SafeImage';

export interface ImagePickerRequest {
  title: string;
  currentSrc: string;
  defaultSrc?: string;
  category: ImagePresetCategory;
  aspect?: 'square' | 'wide' | 'avatar';
  onApply: (nextSrc: string) => void;
}

interface ImagePickerModalProps {
  request: ImagePickerRequest;
  onClose: () => void;
}

async function compressImageFile(file: File, maxDim = 960): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  if (file.type === 'image/svg+xml' || file.size < 180 * 1024) {
    return dataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      try {
        resolve(canvas.toDataURL('image/webp', 0.82));
      } catch {
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export const ImagePickerModal: React.FC<ImagePickerModalProps> = ({ request, onClose }) => {
  const [selectedSrc, setSelectedSrc] = useState(request.currentSrc);
  const [urlInput, setUrlInput] = useState(
    /^https?:\/\//i.test(request.currentSrc) ? request.currentSrc : ''
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const presets = getPresetsForCategory(request.category);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please choose a valid image file (PNG, JPG, WebP, GIF, or SVG).');
      return;
    }
    setUploading(true);
    setErrorMsg(null);
    try {
      const encoded = await compressImageFile(file);
      setSelectedSrc(encoded);
      setUrlInput('');
    } catch {
      setErrorMsg('Could not read the selected image. Try another file.');
    } finally {
      setUploading(false);
    }
  };

  const handlePreviewUrl = () => {
    const normalized = normalizeImageUrl(urlInput);
    if (!isValidImageSource(normalized)) {
      setErrorMsg('Enter a valid http(s) image URL or upload an image from your device.');
      return;
    }
    setErrorMsg(null);
    setSelectedSrc(normalized);
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = normalizeImageUrl(selectedSrc);
    if (!isValidImageSource(candidate)) {
      setErrorMsg('Select a preset, upload an image, or enter a valid image URL.');
      return;
    }
    request.onApply(candidate);
    onClose();
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-picker-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-gutter-md overflow-y-auto"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col gap-gutter-md my-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="w-9 h-9 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
              <Icon name="photo_camera" size={18} />
            </span>
            <h2
              id="image-picker-title"
              className="font-headline text-headline-md text-dark-on-surface truncate"
            >
              {request.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image picker"
            className="w-9 h-9 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface flex items-center justify-center shrink-0"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <form onSubmit={handleApply} className="flex flex-col gap-gutter-md">
          {/* Live Preview & Upload Trigger */}
          <div className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col sm:flex-row items-center gap-gutter-md">
            <div
              className={`overflow-hidden bg-dark-surface-container-lowest clay-inset shrink-0 flex items-center justify-center ${
                request.aspect === 'avatar'
                  ? 'w-24 h-24 rounded-full ring-2 ring-dark-primary/60'
                  : request.aspect === 'square'
                  ? 'w-28 h-28 rounded-2xl'
                  : 'w-full sm:w-44 h-28 rounded-xl'
              }`}
            >
              <SafeImage
                src={selectedSrc}
                alt="Selected image preview"
                fallbackIcon="image"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex-1 flex flex-col gap-gutter-sm w-full min-w-0">
              <span className="font-label text-label-md text-dark-on-surface">
                Upload from your device
              </span>
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                Choose a PNG, JPG, WebP, or GIF. Images save directly to your workspace.
              </p>
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                  aria-label="Upload image file"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-xl bg-dark-secondary-container text-dark-on-secondary-container clay-pill hover:opacity-90 transition-opacity"
                >
                  <Icon name="upload_file" size={16} />
                  <span className="font-label text-label-md">
                    {uploading ? 'Processing...' : 'Upload Image'}
                  </span>
                </button>
                {request.defaultSrc && selectedSrc !== request.defaultSrc && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSrc(request.defaultSrc || '');
                      setUrlInput(
                        request.defaultSrc && /^https?:\/\//i.test(request.defaultSrc)
                          ? request.defaultSrc
                          : ''
                      );
                      setErrorMsg(null);
                    }}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-xl bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-on-surface"
                  >
                    <Icon name="restart_alt" size={16} />
                    <span className="font-label text-label-sm">Reset Default</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Direct Image URL Input */}
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="custom-image-url"
              className="font-label text-label-md text-dark-on-surface"
            >
              Or paste an image URL
            </label>
            <div className="flex items-center gap-gutter-xs">
              <input
                id="custom-image-url"
                type="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="https://example.com/your-image.jpg"
                className="flex-1 min-w-0 px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
              />
              <button
                type="button"
                onClick={handlePreviewUrl}
                className="px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container clay-pill text-dark-secondary hover:bg-dark-surface-container-high font-label text-label-md shrink-0"
              >
                Preview URL
              </button>
            </div>
            {errorMsg && (
              <p role="alert" className="font-body text-body-sm text-dark-error">
                {errorMsg}
              </p>
            )}
          </div>

          {/* Curated Presets Grid */}
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">
              WryxHub Artwork Presets
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-gutter-sm max-h-48 overflow-y-auto pr-1">
              {presets.map((preset) => {
                const isSelected = selectedSrc === preset.src;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedSrc(preset.src);
                      setUrlInput(/^https?:\/\//i.test(preset.src) ? preset.src : '');
                      setErrorMsg(null);
                    }}
                    className={`group rounded-xl p-1.5 flex flex-col gap-1 text-left transition-all ${
                      isSelected
                        ? 'bg-dark-primary-container/30 ring-2 ring-dark-primary'
                        : 'bg-dark-surface-container clay-card hover:bg-dark-surface-container-high'
                    }`}
                  >
                    <div className="w-full h-14 rounded-lg overflow-hidden bg-dark-surface-container-lowest">
                      <SafeImage
                        src={preset.src}
                        alt={preset.label}
                        fallbackIcon="image"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="font-label text-label-sm text-dark-on-surface truncate px-0.5">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs border-t border-dark-outline-variant/40">
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 font-label text-label-md"
            >
              <Icon name="check" size={17} />
              <span>Apply Image</span>
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
};
