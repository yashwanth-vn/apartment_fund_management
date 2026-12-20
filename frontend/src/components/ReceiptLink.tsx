import React from 'react';
import { Paperclip } from 'lucide-react';
import { openReceipt } from '../services/api';

interface Props {
  url: string;
  label?: string;
  className?: string;
  iconSize?: number;
}

/** Opens an uploaded receipt (via a signed link) or an external http(s) receipt link. */
export const ReceiptLink: React.FC<Props> = ({ url, label = 'View', className = '', iconSize = 12 }) => (
  <button
    type="button"
    onClick={() => openReceipt(url)}
    className={`text-blue-400 hover:underline inline-flex items-center gap-1 font-medium ${className}`}
  >
    <Paperclip size={iconSize} /> {label}
  </button>
);
