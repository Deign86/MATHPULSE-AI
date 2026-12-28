"""Contract tests for the flashcard endpoint."""

import json
import os
import sys
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import main as main_module
from routes import practice as practice_routes

REQUEST = {"userId": "ana", "subject": "General Mathematics", "topic": "Annuities", "count": 3}


@pytest.fixture
def client():
    auth = MagicMock()
    auth.verify_id_token.return_value = {"uid": "ana", "email": "ana@test.local", "role": "student"}
    with patch.object(main_module, "firebase_auth", auth):
        yield TestClient(main_module.app, headers={"Authorization": "Bearer token"})


def test_returns_complete_cards_for_the_topic(client):
    reply = json.dumps({"cards": [
        {"front": "What is an annuity?", "back": "Equal payments at equal intervals."},
        {"front": "No answer here", "back": ""},
    ]})
    with patch.object(practice_routes, "complete_text", return_value=reply) as complete:
        response = client.post("/api/practice/flashcards", json=REQUEST)

    assert response.status_code == 200, response.text
    assert response.json() == {"cards": [{"front": "What is an annuity?", "back": "Equal payments at equal intervals."}]}
    assert "Annuities" in complete.call_args.args[0][1]["content"]


def test_another_students_id_is_refused(client):
    response = client.post("/api/practice/flashcards", json={**REQUEST, "userId": "ben"})
    assert response.status_code == 403


def test_a_reply_without_usable_cards_is_an_error(client):
    with patch.object(practice_routes, "complete_text", return_value='{"cards": [{"front": "Q"}]}'):
        response = client.post("/api/practice/flashcards", json=REQUEST)
    assert response.status_code == 500
