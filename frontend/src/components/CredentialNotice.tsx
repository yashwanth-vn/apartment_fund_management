import React, { useState } from 'react';
import { Copy, Check, KeyRound } from 'lucide-react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';

export interface Credential {
  email: string;
  password: string;
  title?: string;
}

/** Shows a newly created/reset login once so the admin can hand it over. */
export const CredentialNotice: React.FC<{ credential: Credential | null; onClose: () => void }> = ({
  credential,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  if (!credential) return null;

  const text = `Email: ${credential.email}\nTemporary password: ${credential.password}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard may be unavailable on http; the text is selectable anyway */
    }
  };

  return (
    <Modal isOpen={!!credential} onClose={onClose} title={credential.title || 'Login credentials'}>
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
          <KeyRound size={16} className="shrink-0 mt-0.5" />
          <span>
            Share these with the user securely. This password is shown only once; the user must change it
            when they first sign in.
          </span>
        </div>
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 font-mono text-sm space-y-1 select-all">
          <div><span className="text-slate-500">Email: </span><span className="text-white">{credential.email}</span></div>
          <div><span className="text-slate-500">Password: </span><span className="text-emerald-400">{credential.password}</span></div>
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" type="button" onClick={copy} icon={copied ? <Check size={14} /> : <Copy size={14} />}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button type="button" onClick={onClose}>Done</Button>
        </div>
      </div>
    </Modal>
  );
};
