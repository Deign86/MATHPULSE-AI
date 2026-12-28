"""Word (.docx) class records go through the same import pipeline as spreadsheets."""

import io
import os
import sys
from unittest.mock import MagicMock, patch

import pytest
from docx import Document
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import main as main_module

DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
HEADER = ["name", "lrn", "avgQuizScore", "attendance", "engagementScore"]


@pytest.fixture
def client():
    auth = MagicMock()
    auth.verify_id_token.return_value = {"uid": "teacher-1", "email": "t@test.local", "role": "teacher"}
    with patch.object(main_module, "firebase_auth", auth), patch(
        "main.call_hf_chat", side_effect=Exception("mapper unavailable")
    ):
        yield TestClient(main_module.app, headers={"Authorization": "Bearer token"})


def docx_bytes(*tables: list) -> bytes:
    document = Document()
    document.add_paragraph("Class Record, First Semester")
    for rows in tables:
        table = document.add_table(rows=0, cols=len(rows[0]))
        for row in rows:
            for cell, text in zip(table.add_row().cells, row):
                cell.text = text
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def upload(client: TestClient, contents: bytes):
    return client.post(
        "/api/upload/class-records",
        files={"files": ("records.docx", contents, DOCX_TYPE)},
        data={"datasetIntent": "synthetic_student_records"},
    )


def test_imports_students_from_the_record_table(client):
    response = upload(client, docx_bytes(
        [["Teacher", "Section"], ["Ms. Cruz", "STEM A"]],
        [HEADER, ["Ana Cruz", "123456789001", "81", "92", "88"], ["Ben Dela", "123456789002", "58", "70", "52"]],
    ))

    assert response.status_code == 200, response.text
    students = {student["name"]: student for student in response.json()["students"]}
    assert set(students) == {"Ana Cruz", "Ben Dela"}
    assert students["Ana Cruz"]["avgQuizScore"] == 81
    assert students["Ben Dela"]["lrn"] == "123456789002"


@pytest.mark.parametrize(
    ("contents", "message"),
    [
        (b"not a word file", "could not be read"),
        (docx_bytes(), "No class record table"),
        (docx_bytes([HEADER]), "No class record table"),
        (docx_bytes([["name", "name"], ["Ana", "Cruz"], ["Ben", "Dela"]]), "own name"),
    ],
)
def test_unusable_files_explain_what_is_wrong(client, contents, message):
    body = upload(client, contents).json()

    assert body["success"] is False
    assert body["students"] == []
    assert message in " ".join(body["warnings"])
