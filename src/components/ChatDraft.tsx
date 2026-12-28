import { type ClipboardEvent, type DragEvent, useEffect, useRef, useState } from 'react';
import { FileText, Loader2, Paperclip, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { CHAT_FILE_ACCEPT, ChatFileError, type DraftFile, MAX_FILES_PER_MESSAGE, prepareChatFile, storeChatFiles } from '../services/chatFileService';
import type { ChatFile } from '../types/models';
import { cn } from './ui/utils';

/** The message being written: its text and the files picked for it. */
export const useChatDraft = () => {
  const { currentUser } = useAuth();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<DraftFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  const addFiles = async (picked: File[]) => {
    if (picked.length === 0 || isUploading) return;
    setError(null);
    setPreparing((count) => count + 1);
    const prepared = await Promise.allSettled(picked.slice(0, MAX_FILES_PER_MESSAGE).map(prepareChatFile));
    setPreparing((count) => count - 1);
    const ready = prepared.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
    const failure = prepared.find((result) => result.status === 'rejected');
    if (failure) setError(failure.reason instanceof ChatFileError ? failure.reason.message : "That file couldn't be opened. Please try another one.");
    if (files.length + picked.length > MAX_FILES_PER_MESSAGE) setError(`You can attach up to ${MAX_FILES_PER_MESSAGE} files to a message.`);
    setFiles((current) => [...current, ...ready].slice(0, MAX_FILES_PER_MESSAGE));
  };

  const removeFile = (id: string) => {
    setError(null);
    setFiles((current) => current.filter((file) => file.id !== id));
  };

  /** Stores the files and empties the composer. Null when they could not be stored: the draft stays, with an error. */
  const take = async (): Promise<{ text: string; files: ChatFile[] } | null> => {
    setError(null);
    let stored: ChatFile[] = [];
    if (files.length > 0) {
      if (!currentUser) return null;
      setIsUploading(true);
      try {
        stored = await storeChatFiles(currentUser.uid, files);
      } catch (uploadError) {
        console.error('Error storing chat files:', uploadError);
        setError("Your files couldn't be uploaded. Check your connection and send again.");
        return null;
      } finally {
        setIsUploading(false);
      }
    }
    setText('');
    setFiles([]);
    return { text: text.trim(), files: stored };
  };

  const dropTarget = {
    onPaste: (event: ClipboardEvent) => {
      // Text copied from Word also carries a picture of itself, and the text is what was meant.
      if (event.clipboardData.files.length === 0 || event.clipboardData.types.includes('text/plain')) return;
      event.preventDefault();
      void addFiles([...event.clipboardData.files]);
    },
    onDragOver: (event: DragEvent) => {
      if (event.dataTransfer.types.includes('Files')) event.preventDefault();
    },
    onDrop: (event: DragEvent) => {
      if (event.dataTransfer.files.length === 0) return;
      event.preventDefault();
      void addFiles([...event.dataTransfer.files]);
    },
  };

  return {
    text, setText, files, addFiles, removeFile, error, take, dropTarget, isUploading,
    isPreparing: preparing > 0,
    canSend: (text.trim() !== '' || files.length > 0) && preparing === 0 && !isUploading,
  };
};

type ChatDraft = ReturnType<typeof useChatDraft>;

export const AttachFilesButton = ({ draft, className }: { draft: ChatDraft; className?: string }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        aria-label="Attach photos or files"
        title="Attach photos or files"
        disabled={draft.isUploading}
        onClick={() => inputRef.current?.click()}
        className={cn('flex flex-shrink-0 items-center justify-center text-slate-500 dark:text-slate-400 hover:text-[#9956DE] hover:bg-[#9956DE]/10 transition-colors disabled:opacity-40', className)}
      >
        <Paperclip size={17} />
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        accept={CHAT_FILE_ACCEPT}
        onChange={(event) => {
          void draft.addFiles([...(event.target.files ?? [])]);
          // Lets the same file be picked again after it was removed.
          event.target.value = '';
        }}
      />
    </>
  );
};

const PhotoPreview = ({ file }: { file: DraftFile }) => {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file.data);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file.data]);
  return <img src={url} alt="" className="w-9 h-9 rounded-lg object-cover" />;
};

/** The files waiting to be sent, above the composer. */
export const DraftFileList = ({ draft }: { draft: ChatDraft }) => {
  if (draft.files.length === 0 && !draft.isPreparing && !draft.error) return null;
  return (
    <div className="pb-2 space-y-1.5">
      <ul className="flex flex-wrap gap-2" aria-label="Files to send">
        {draft.files.map((file) => (
          <li key={file.id} className="flex items-center gap-2 max-w-full p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
            {file.type === 'image/jpeg'
              ? <PhotoPreview file={file} />
              : <span className="w-9 h-9 rounded-lg bg-[#9956DE]/10 text-[#9956DE] flex items-center justify-center flex-shrink-0"><FileText size={16} /></span>}
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate max-w-32">{file.name}</span>
            <button
              type="button"
              aria-label={`Remove ${file.name}`}
              disabled={draft.isUploading}
              onClick={() => draft.removeFile(file.id)}
              className="relative p-1 rounded-md text-slate-400 hover:text-red-500 pointer-coarse:after:absolute pointer-coarse:after:-inset-2 disabled:opacity-40"
            >
              <X size={13} />
            </button>
          </li>
        ))}
      </ul>
      {(draft.isPreparing || draft.isUploading) && (
        <p role="status" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <Loader2 size={12} className="animate-spin" />
          {draft.isUploading ? 'Uploading…' : 'Preparing…'}
        </p>
      )}
      {draft.error && <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{draft.error}</p>}
    </div>
  );
};
