import { useEffect, useRef, useState } from 'react';
import { Download, FileText, Pencil } from 'lucide-react';
import type { Message } from '../contexts/ChatContext';
import { readChatFile } from '../services/chatFileService';
import type { ChatFile } from '../types/models';
import { cn } from './ui/utils';

const Photo = ({ file }: { file: ChatFile }) => {
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let objectUrl: string | undefined;
    let closed = false;
    readChatFile(file).then((blob) => {
      if (closed) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => { if (!closed) setFailed(true); });
    return () => {
      closed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // A file never changes under its id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file.id]);

  if (failed) return <p className="text-xs text-white/80">{file.name} couldn't be loaded.</p>;
  if (!url) return <div role="status" aria-label={`Loading ${file.name}`} className="h-48 w-48 rounded-xl bg-white/20 animate-pulse" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${file.name}`} className="block">
      <img src={url} alt={file.name} className="h-48 max-w-full object-contain rounded-xl bg-white" />
    </a>
  );
};

const Document = ({ file }: { file: ChatFile }) => {
  const [failed, setFailed] = useState(false);
  const save = async () => {
    setFailed(false);
    try {
      const url = URL.createObjectURL(await readChatFile(file));
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setFailed(true);
    }
  };
  return (
    <button
      type="button"
      onClick={save}
      aria-label={`Download ${file.name}`}
      className="flex w-full items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-2 text-left transition-colors"
    >
      <FileText size={16} className="flex-shrink-0" />
      <span className="min-w-0 flex-1 truncate text-xs font-medium">{failed ? `${file.name} couldn't be loaded` : file.name}</span>
      <Download size={13} className="flex-shrink-0 opacity-70" />
    </button>
  );
};

interface ChatUserMessageProps {
  message: Message;
  time: string;
  canEdit: boolean;
  onEdit: (text: string) => void;
  /** The look of the bubble, which differs between the chat page and the floating tutor. */
  className: string;
}

/** A message the user sent, with its files. Expects a `group relative` parent to hang the edit button on. */
const ChatUserMessage = ({ message, time, canEdit, onEdit, className }: ChatUserMessageProps) => {
  const [edited, setEdited] = useState<string | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const isEditing = edited !== null;
  // The editor is taller than the message, so on a phone its buttons would open below the fold.
  useEffect(() => {
    if (isEditing) actionsRef.current?.scrollIntoView({ block: 'nearest' });
  }, [isEditing]);
  const files = message.files ?? [];
  const canSave = edited !== null && canEdit && (edited.trim() !== '' || files.length > 0);
  const save = () => {
    if (!canSave) return;
    setEdited(null);
    if (edited.trim() !== message.text) onEdit(edited);
  };

  return (
    <>
      <div className={cn('rounded-2xl text-white', className)}>
        {files.length > 0 && (
          <div className="mb-2 space-y-2">
            {files.map((file) => (file.type === 'image/jpeg' ? <Photo key={file.id} file={file} /> : <Document key={file.id} file={file} />))}
          </div>
        )}
        {edited === null ? (
          message.text && <p className="text-sm whitespace-pre-wrap leading-relaxed wrap-break-word">{message.text}</p>
        ) : (
          <div className="space-y-2">
            <textarea
              autoFocus
              aria-label="Edit your message"
              value={edited}
              onFocus={(event) => event.target.setSelectionRange(edited.length, edited.length)}
              onChange={(event) => setEdited(event.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === 'Escape') {
                  // The floating tutor closes on Escape, which would lose the chat instead of the edit.
                  event.stopPropagation();
                  setEdited(null);
                } else if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  save();
                }
              }}
              className="block w-full min-w-52 resize-none field-sizing-content min-h-16 max-h-60 rounded-xl bg-white px-3 py-2 text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            />
            <p className="text-[11px] text-white/80">Sending replaces the replies after this message.</p>
            <div ref={actionsRef} className="flex justify-end gap-2">
              <button type="button" onClick={() => setEdited(null)} className="px-3 py-1.5 pointer-coarse:py-2.5 rounded-lg text-xs font-semibold hover:bg-white/15">Cancel</button>
              <button type="button" onClick={save} disabled={!canSave} className="px-3 py-1.5 pointer-coarse:py-2.5 rounded-lg bg-white text-xs font-semibold text-[#7c3aed] disabled:opacity-50">Send edit</button>
            </div>
          </div>
        )}
        <p className="text-[10px] mt-1.5 text-white/70">{time}</p>
      </div>
      {canEdit && edited === null && (
        <button
          type="button"
          onClick={() => setEdited(message.text)}
          aria-label="Edit message"
          className="absolute -top-2 -left-2 p-1.5 bg-white border border-[#e4e4e7] rounded-lg opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 pointer-coarse:after:absolute pointer-coarse:after:-inset-3 text-[#71717a] hover:text-[#9956DE] shadow-sm transition-all"
        >
          <Pencil size={11} />
        </button>
      )}
    </>
  );
};

export default ChatUserMessage;
