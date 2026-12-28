import { describe, expect, it } from 'vitest';
import { MAX_FILE_BYTES, prepareChatFile } from './chatFileService';

const file = (name: string, content: BlobPart = 'x', type = ''): File => new File([content], name, { type });

describe('prepareChatFile', () => {
  it.each([
    ['Module 3.PDF', 'application/pdf'],
    ['quiz.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['scores.csv', 'text/plain'],
    ['notes.md', 'text/plain'],
  ])('takes %s', async (name, type) => {
    expect(await prepareChatFile(file(name))).toMatchObject({ name, type, parts: 1 });
  });

  it('counts the parts a large file is stored in', async () => {
    expect((await prepareChatFile(file('module.pdf', new Uint8Array(900_001)))).parts).toBe(2);
  });

  it.each([
    ['old.doc', 'x', /can't be read here.*Word \(\.docx\)/],
    ['song.mp3', 'x', /can't be read here/],
    ['empty.pdf', '', /is empty/],
    ['huge.pdf', new Uint8Array(MAX_FILE_BYTES + 1), /too large.*10 MB/],
  ])('says why it cannot take %s', async (name, content, reason) => {
    await expect(prepareChatFile(file(name, content))).rejects.toThrow(reason);
  });
});
