"""Photos and documents a student attaches to a tutor message, as Claude content blocks.

The app stores each file under the student's own account as parts of raw bytes in `chatMessages`,
because one Firestore document holds at most 1 MiB, and sends only a reference to it.
"""
import base64
import io
import logging
import zipfile
from typing import Any, Dict, List, Literal, Tuple

import docx
from pydantic import BaseModel, Field
from pypdf import PdfReader, PdfWriter

logger = logging.getLogger("mathpulse.chat_files")

JPEG = "image/jpeg"
PDF = "application/pdf"
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
TEXT = "text/plain"

# Limits for one request to Claude, which rejects bodies over 32 MB once the files are base64.
MAX_REQUEST_FILES = 10
MAX_REQUEST_BYTES = 20 * 1024 * 1024
# Every page is billed as text plus an image, again on each later turn of the chat.
MAX_REQUEST_PDF_PAGES = 40
MAX_TEXT_CHARS = 60_000
MAX_UNZIPPED_DOCX_BYTES = 50 * 1024 * 1024

_WORD = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
_MATH = "{http://schemas.openxmlformats.org/officeDocument/2006/math}"

Block = Dict[str, Any]


class ChatFile(BaseModel):
    id: str = Field(pattern=r"^[A-Za-z0-9-]{8,64}$")
    name: str = Field(max_length=200)
    type: Literal["image/jpeg", "application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"]
    parts: int = Field(ge=1, le=16)


class UnreadableFile(Exception):
    """The message says why, in words the tutor can pass on."""


def _read_bytes(db: Any, uid: str, file: ChatFile) -> bytes:
    collection = db.collection("chatMessages")
    stored = {doc.id: doc for doc in db.get_all([collection.document(f"{file.id}_{part}") for part in range(file.parts)])}
    data = b""
    for part in range(file.parts):
        doc = stored.get(f"{file.id}_{part}")
        fields = (doc.to_dict() or {}) if doc is not None and doc.exists else {}
        if fields.get("userId") != uid or not isinstance(fields.get("data"), bytes):
            raise UnreadableFile("is no longer available")
        data += fields["data"]
    return data


def _text_block(name: str, text: str, note: str = "") -> List[Block]:
    if not text.strip():
        raise UnreadableFile("has no readable text in it")
    notes = [note] if note else []
    if len(text) > MAX_TEXT_CHARS:
        notes.append("only its beginning is included, because it is very long")
    block: Block = {
        "type": "document",
        "title": name,
        "source": {"type": "text", "media_type": TEXT, "data": text[:MAX_TEXT_CHARS]},
    }
    return [block, *_notice(name, "; ".join(notes))]


def _notice(name: str, text: str) -> List[Block]:
    return [{"type": "text", "text": f'[Note from the app about "{name}": {text}.]'}] if text else []


def _docx_text(data: bytes) -> str:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if sum(entry.file_size for entry in archive.infolist()) > MAX_UNZIPPED_DOCX_BYTES:
                raise UnreadableFile("is too large to open")
        body = docx.Document(io.BytesIO(data)).element.body
    except (zipfile.BadZipFile, ValueError, KeyError) as error:
        raise UnreadableFile("could not be opened") from error
    # Paragraph.text skips equations, which are most of a math worksheet.
    pieces = {f"{_WORD}t", f"{_MATH}t"}
    lines = ("".join(node.text or "" for node in paragraph.iter() if node.tag in pieces) for paragraph in body.iter(f"{_WORD}p"))
    return "\n".join(line for line in lines if line.strip())


def _pdf_blocks(name: str, data: bytes, pages_left: int) -> Tuple[List[Block], int]:
    if pages_left <= 0:
        raise UnreadableFile("was left out, because the files in this chat have too many pages")
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted and not reader.decrypt(""):
            raise UnreadableFile("is protected with a password")
        total = len(reader.pages)
        if total == 0:
            raise UnreadableFile("has no pages")
        if reader.is_encrypted or total > pages_left:
            writer = PdfWriter()
            writer.append(reader, pages=(0, min(total, pages_left)))
            shortened = io.BytesIO()
            writer.write(shortened)
            data = shortened.getvalue()
    except UnreadableFile:
        raise
    except Exception as error:  # pypdf raises many unrelated types on damaged files
        raise UnreadableFile("could not be opened") from error
    block: Block = {"type": "document", "title": name, "source": _base64_source(PDF, data)}
    note = f"only pages 1 to {pages_left} of {total} are included" if total > pages_left else ""
    return [block, *_notice(name, note)], min(total, pages_left)


def _base64_source(media_type: str, data: bytes) -> Block:
    return {"type": "base64", "media_type": media_type, "data": base64.standard_b64encode(data).decode("ascii")}


def attach_files(turns: List[Dict[str, Any]], db: Any, uid: str) -> List[Dict[str, Any]]:
    """Replace each turn's "files" with what they hold, newest turn first until the limits are reached. Blocking.

    A file that cannot be used becomes a note, so the tutor says so instead of guessing or failing.
    """
    files_left, bytes_left, pages_left = MAX_REQUEST_FILES, MAX_REQUEST_BYTES, MAX_REQUEST_PDF_PAGES
    attached: List[Dict[str, Any]] = []
    for turn in reversed(turns):
        files: List[ChatFile] = turn.get("files") or []
        blocks: List[Block] = []
        for file in files:
            try:
                if files_left <= 0:
                    raise UnreadableFile("was shared earlier in this chat and has to be attached again to be read")
                if db is None or not uid:
                    raise UnreadableFile("could not be loaded")
                data = _read_bytes(db, uid, file)
                if len(data) > bytes_left:
                    raise UnreadableFile("was left out, because the files in this chat are too large together")
                if file.type == JPEG:
                    if not data.startswith(b"\xff\xd8\xff"):
                        raise UnreadableFile("could not be opened")
                    blocks += [{"type": "text", "text": f"Photo: {file.name}"}, {"type": "image", "source": _base64_source(JPEG, data)}]
                elif file.type == PDF:
                    pdf, pages = _pdf_blocks(file.name, data, pages_left)
                    blocks += pdf
                    pages_left -= pages
                elif file.type == DOCX:
                    blocks += _text_block(file.name, _docx_text(data), "this is the text of a Word document; pictures are missing and equations are flattened to one line")
                else:
                    blocks += _text_block(file.name, data.decode("utf-8-sig", errors="replace"))
                files_left -= 1
                bytes_left -= len(data)
            except UnreadableFile as reason:
                blocks += _notice(file.name, f"it {reason}")
            except Exception as error:
                logger.warning("Chat continues without an attached file: %s", error)
                blocks += _notice(file.name, "it could not be loaded")
        content: Any = turn["content"]
        if files:
            content = [*blocks, *([{"type": "text", "text": content}] if content else [])]
        attached.append({"role": turn["role"], "content": content})
    attached.reverse()
    return attached
