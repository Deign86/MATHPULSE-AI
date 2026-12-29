import { Bytes, collection, deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { ChatFile } from '../types/models';

export const MAX_FILES_PER_MESSAGE = 5;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const CHAT_FILE_ACCEPT = 'image/*,.pdf,.docx,.txt,.md,.csv';

const MAX_PHOTO_BYTES = 40 * 1024 * 1024;
/** A full handwritten page stays readable at this size, and Claude reads up to 2576 px. */
const PHOTO_LONG_EDGE = 2000;
/** A Firestore document holds at most 1 MiB, field names included. */
const PART_BYTES = 900_000;
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** A file the user picked, ready to be stored once they send the message. */
export interface DraftFile extends ChatFile {
  data: Blob;
}

/** The message is written for the user. */
export class ChatFileError extends Error {}

const documentTypeOf = ({ name, type }: File): ChatFile['type'] | null => {
  const extension = name.toLowerCase().split('.').pop() ?? '';
  if (type === 'application/pdf' || extension === 'pdf') return 'application/pdf';
  if (type === DOCX || extension === 'docx') return DOCX;
  if (['txt', 'md', 'csv'].includes(extension) || type === 'text/plain') return 'text/plain';
  return null;
};

const isPhoto = ({ name, type }: File): boolean => type.startsWith('image/') || /\.(?:heic|heif|jpe?g|png|webp)$/i.test(name);

/** Redraws a photo as an upright JPEG, which also drops the location a phone stores in it. */
const toJpeg = async (file: File): Promise<Blob> => {
  const image = await createImageBitmap(file).catch(() => {
    throw new ChatFileError(`This device can't open ${file.name}. Try a JPEG, PNG or a screenshot of it.`);
  });
  const scale = Math.min(1, PHOTO_LONG_EDGE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (context) {
    // JPEG has no transparency, and black ink on a transparent page would turn black on black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  }
  image.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) throw new ChatFileError(`${file.name} couldn't be prepared. Please try another photo.`);
  return blob;
};

/** Checks a picked file and gets it ready to send. Throws a ChatFileError that says what is wrong with it. */
export const prepareChatFile = async (file: File): Promise<DraftFile> => {
  const photo = isPhoto(file);
  const type = photo ? 'image/jpeg' : documentTypeOf(file);
  if (!type) throw new ChatFileError(`${file.name} can't be read here. Attach a photo, PDF, Word (.docx) or text file.`);
  if (file.size === 0) throw new ChatFileError(`${file.name} is empty.`);
  if (file.size > (photo ? MAX_PHOTO_BYTES : MAX_FILE_BYTES)) {
    throw new ChatFileError(`${file.name} is too large. The limit is ${photo ? '40' : '10'} MB.`);
  }
  const data = photo ? await toJpeg(file) : file;
  return { id: crypto.randomUUID(), name: file.name.slice(-200), type, parts: Math.ceil(data.size / PART_BYTES), data };
};

/** Files read or sent since the app opened, so they are not downloaded again. */
const known = new Map<string, Promise<Blob>>();

const partRef = (fileId: string, part: number) => doc(collection(db, 'chatMessages'), `${fileId}_${part}`);
const partNumbers = (file: ChatFile): number[] => Array.from({ length: file.parts }, (_, part) => part);

/**
 * Stores the files of a message and returns what the message keeps of them.
 * They sit beside the messages, without a sessionId, so the rules that make messages private cover them too.
 */
export const storeChatFiles = async (userId: string, drafts: DraftFile[]): Promise<ChatFile[]> => Promise.all(
  drafts.map(async ({ data, ...file }) => {
    const bytes = new Uint8Array(await data.arrayBuffer());
    await Promise.all(partNumbers(file).map((part) => setDoc(partRef(file.id, part), {
      userId,
      data: Bytes.fromUint8Array(bytes.subarray(part * PART_BYTES, (part + 1) * PART_BYTES)),
    })));
    known.set(file.id, Promise.resolve(data));
    return file;
  }),
);

const download = async (file: ChatFile): Promise<Blob> => {
  const parts = await Promise.all(partNumbers(file).map(async (part) => {
    const data: unknown = (await getDoc(partRef(file.id, part))).get('data');
    if (!(data instanceof Bytes)) throw new ChatFileError(`${file.name} is no longer available.`);
    return new Uint8Array(data.toUint8Array());
  }));
  return new Blob(parts, { type: file.type });
};

export const readChatFile = (file: ChatFile): Promise<Blob> => {
  const reading = known.get(file.id) ?? download(file);
  known.set(file.id, reading);
  // A failed download may work later, so it is not remembered.
  reading.catch(() => known.delete(file.id));
  return reading;
};

export const deleteChatFile = async (file: ChatFile): Promise<void> => {
  known.delete(file.id);
  await Promise.all(partNumbers(file).map((part) => deleteDoc(partRef(file.id, part))));
};
