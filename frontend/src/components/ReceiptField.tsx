import React, { useRef, useState } from 'react';
import { Paperclip, Upload, X } from 'lucide-react';
import { apiError, fileUrl, uploadReceipt } from '../services/api';

interface Props {
  value: string;
  onChange: (url: string) => void;
  label?: string;
}

/** Upload a receipt (PDF/PNG/JPG/WEBP, max 5 MB) and keep its URL. */
export const ReceiptField: React.FC<Props> = ({ value, onChange, label = 'Receipt (optional)' }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (file.size > 5 * 1024 * 1024) {
      setError('File is larger than 5 MB');
      return;
    }
    setUploading(true);
    try {
      onChange(await uploadReceipt(file));
    } catch (err) {
      setError(apiError(err, 'Upload failed'));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="w-full space-y-1.5">
      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</label>
      {value ? (
        <div className="flex items-center justify-between bg-slate-900/90 border border-slate-800 rounded-xl px-4 py-2.5 text-sm">
          <a href={fileUrl(value)} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline flex items-center gap-1.5 truncate">
            <Paperclip size={14} /> View attached receipt
          </a>
          <button type="button" onClick={() => onChange('')} className="text-slate-400 hover:text-rose-400" title="Remove">
            <X size={16} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="w-full flex items-center justify-center gap-2 bg-slate-900/90 border border-dashed border-slate-700 hover:border-blue-500 rounded-xl px-4 py-2.5 text-sm text-slate-400 hover:text-white transition-colors disabled:opacity-50"
        >
          <Upload size={14} /> {uploading ? 'Uploading...' : 'Attach PDF or image'}
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
    </div>
  );
};
