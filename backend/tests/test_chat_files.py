"""Files attached to a tutor message: who may read them, what the model gets, and what happens to bad ones."""
from __future__ import annotations

import base64
import io
import json
from types import SimpleNamespace
from typing import Any

import docx
import pytest
from docx.oxml import parse_xml
from pydantic import ValidationError
from pypdf import PdfReader, PdfWriter

import main
from services import chat_files
from services.ai_client import split_system
from services.chat_files import DOCX, JPEG, PDF, TEXT, ChatFile, attach_files

PHOTO = b"\xff\xd8\xff\xe0 pixels"


class FakeDb:
    """The two Firestore calls the module makes, over a dict of chatMessages documents."""

    def __init__(self) -> None:
        self.docs: dict[str, dict[str, Any]] = {}

    def collection(self, name: str) -> "FakeDb":
        assert name == "chatMessages"
        return self

    def document(self, doc_id: str) -> str:
        return doc_id

    def get_all(self, ids: list[str]) -> list[Any]:
        # Firestore answers in any order and includes documents that do not exist.
        return [SimpleNamespace(id=i, exists=i in self.docs, to_dict=lambda i=i: self.docs.get(i)) for i in reversed(ids)]

    def store(self, name: str, kind: str, data: bytes, *, uid: str = "ana", part_size: int = 900_000) -> ChatFile:
        file_id = f"file-{len(self.docs):04d}"
        parts = [data[i:i + part_size] for i in range(0, len(data), part_size)]
        for index, part in enumerate(parts):
            self.docs[f"{file_id}_{index}"] = {"userId": uid, "data": part}
        return ChatFile(id=file_id, name=name, type=kind, parts=len(parts))


def _ask(db: FakeDb | None, *files: ChatFile, content: str = "Check this") -> list[dict[str, Any]]:
    blocks: list[dict[str, Any]] = attach_files([{"role": "user", "content": content, "files": list(files)}], db, "ana")[0]["content"]
    return blocks


def _pdf(pages: int, password: str | None = None) -> bytes:
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=200, height=200)
    if password is not None:
        writer.encrypt(password, "owner")
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def _notes(blocks: list[dict[str, Any]]) -> str:
    return " ".join(b["text"] for b in blocks if b["type"] == "text" and "Note from the app" in b["text"])


def test_photo_stored_in_parts_arrives_whole_before_the_question() -> None:
    db = FakeDb()
    blocks = _ask(db, db.store("work.jpg", JPEG, PHOTO, part_size=4))
    assert [b["type"] for b in blocks] == ["text", "image", "text"]
    assert base64.b64decode(blocks[1]["source"]["data"]) == PHOTO
    assert blocks[-1]["text"] == "Check this"


def test_another_students_file_is_never_read() -> None:
    db = FakeDb()
    blocks = _ask(db, db.store("bens.jpg", JPEG, PHOTO, uid="ben"))
    assert [b["type"] for b in blocks] == ["text", "text"]
    assert "no longer available" in _notes(blocks)


@pytest.mark.parametrize("bad_id", ["../users/ben", "a/b/c/d/e/f", "short", "x" * 65])
def test_file_id_cannot_name_another_document(bad_id: str) -> None:
    with pytest.raises(ValidationError):
        ChatFile(id=bad_id, name="x", type="text/plain", parts=1)


def test_word_text_keeps_equations_and_tables() -> None:
    document = docx.Document()
    paragraph = document.add_paragraph("Solve ")
    paragraph._p.append(parse_xml(
        '<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:r><m:t>2x+3=11</m:t></m:r></m:oMath>'
    ))
    document.add_table(rows=1, cols=1).cell(0, 0).text = "Score 42"
    out = io.BytesIO()
    document.save(out)
    db = FakeDb()
    text = _ask(db, db.store("quiz.docx", DOCX, out.getvalue()))[0]["source"]["data"]
    assert text == "Solve 2x+3=11\nScore 42"


def test_long_pdf_is_shortened_and_the_tutor_is_told() -> None:
    db = FakeDb()
    blocks = _ask(db, db.store("module.pdf", PDF, _pdf(45)))
    assert len(PdfReader(io.BytesIO(base64.b64decode(blocks[0]["source"]["data"]))).pages) == 40
    assert "pages 1 to 40 of 45" in _notes(blocks)


def test_pdf_with_only_an_owner_password_is_opened() -> None:
    db = FakeDb()
    blocks = _ask(db, db.store("locked.pdf", PDF, _pdf(1, password="")))
    assert not PdfReader(io.BytesIO(base64.b64decode(blocks[0]["source"]["data"]))).is_encrypted


@pytest.mark.parametrize(("name", "kind", "data", "reason"), [
    ("secret.pdf", PDF, _pdf(1, password="pw"), "password"),
    ("broken.pdf", PDF, b"%PDF-1.7 nope", "could not be opened"),
    ("broken.docx", DOCX, b"PK nope", "could not be opened"),
    ("fake.jpg", JPEG, b"<html>", "could not be opened"),
    ("empty.txt", TEXT, b"  \n", "no readable text"),
])
def test_unusable_file_becomes_a_note(name: str, kind: str, data: bytes, reason: str) -> None:
    db = FakeDb()
    blocks = _ask(db, db.store(name, kind, data))
    assert reason in _notes(blocks)
    assert {b["type"] for b in blocks} == {"text"}


def test_oversized_unzipped_word_file_is_not_opened(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(chat_files, "MAX_UNZIPPED_DOCX_BYTES", 10)
    out = io.BytesIO()
    docx.Document().save(out)
    db = FakeDb()
    assert "too large" in _notes(_ask(db, db.store("bomb.docx", DOCX, out.getvalue())))


def test_newest_files_win_when_a_chat_holds_too_many(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(chat_files, "MAX_REQUEST_FILES", 1)
    db = FakeDb()
    turns = [{"role": "user", "content": name, "files": [db.store(name, JPEG, PHOTO)]} for name in ("old.jpg", "new.jpg")]
    old, new = attach_files(turns, db, "ana")
    assert "attached again" in _notes(old["content"])
    assert new["content"][1]["type"] == "image"


def test_storage_failure_does_not_fail_the_chat() -> None:
    db = FakeDb()
    file = db.store("work.jpg", JPEG, PHOTO)
    assert "could not be loaded" in _notes(_ask(None, file))
    db.get_all = lambda _ids: 1 / 0  # type: ignore[assignment,method-assign,return-value]
    assert "could not be loaded" in _notes(_ask(db, file))


@pytest.mark.asyncio
@pytest.mark.parametrize("endpoint", ["stream", "plain"])
async def test_both_endpoints_send_new_and_earlier_files_to_the_model(monkeypatch: pytest.MonkeyPatch, endpoint: str) -> None:
    db = FakeDb()
    earlier, current = db.store("first.jpg", JPEG, PHOTO), db.store("second.jpg", JPEG, PHOTO)
    sent: list[dict[str, Any]] = []

    async def fake_stream(messages: list[dict[str, Any]], **_: Any) -> Any:
        sent.extend(messages)
        yield "Done."

    async def fake_chat(messages: list[dict[str, Any]], **_: Any) -> str:
        sent.extend(messages)
        return "Done."

    monkeypatch.setattr(main, "HAS_FIREBASE_ADMIN", True)
    monkeypatch.setattr(main, "firebase_firestore", SimpleNamespace(client=lambda: db))
    monkeypatch.setattr(main, "_chat_user_profile", lambda _user: "")
    monkeypatch.setattr(main, "_requesting_user", lambda _request: SimpleNamespace(uid="ana"))
    monkeypatch.setattr(main, "_enforce_chat_rate_limit", lambda *_a: None)
    monkeypatch.setattr(main, "call_hf_chat_stream_async", fake_stream)
    monkeypatch.setattr(main, "call_hf_chat_async", fake_chat)
    request = main.ChatRequest(
        message="",
        files=[current],
        history=[main.ChatMessage(role="user", content="", files=[earlier]), main.ChatMessage(role="assistant", content="Nice.")],
    )
    if endpoint == "stream":
        response = await main.chat_tutor_stream(request)
        body = "".join([str(chunk) async for chunk in response.body_iterator])
        assert json.dumps({"chunk": "Done."}) in body
    else:
        assert (await main.chat_tutor(request)).response == "Done."

    system, turns = split_system(sent)
    assert system
    assert [turn["role"] for turn in turns] == ["user", "assistant", "user"]
    assert [[b["type"] for b in turns[i]["content"]] for i in (0, 2)] == [["text", "image"]] * 2


def test_a_message_needs_text_or_a_file() -> None:
    with pytest.raises(ValidationError):
        main.ChatRequest(message="  ")
    assert main.ChatRequest(message="", files=[ChatFile(id="abcdefgh", name="a", type="text/plain", parts=1)])
