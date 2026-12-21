import { useState } from 'react';
import { Icon } from './Icon';
import { useUI } from './ui';
import { copyText, openClaude } from '../lib/clipboard';

/**
 * Two-step hand-off to the Claude app: copy the prompt, then open Claude to paste it.
 * Kept as two taps because browsers can block copying once another app takes focus.
 */
export function ClaudeHandoff({ build, disabled, label = 'Copy prompt for Claude' }: { build: () => string; disabled?: boolean; label?: string }) {
  const { toast } = useUI();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const ok = await copyText(build());
    if (!ok) return toast("Couldn't copy. Check your browser's clipboard permission.");
    setCopied(true);
    toast('Copied. Paste it into a new Claude chat.');
  };
  return (
    <div className="row" style={{ gap: 8 }}>
      <button className={`btn ${copied ? '' : 'primary'}`} style={{ flex: 1 }} disabled={disabled} onClick={copy}>
        <Icon name={copied ? 'check' : 'copy'} size={18} /> {copied ? 'Copied' : label}
      </button>
      <button className={`btn ${copied ? 'primary' : ''}`} style={{ flex: copied ? 1 : 'none' }} onClick={openClaude}>
        Open Claude
      </button>
    </div>
  );
}
