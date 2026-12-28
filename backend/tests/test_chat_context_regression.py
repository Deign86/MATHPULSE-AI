"""Regression coverage for the chat context pipeline and sanitized model output.

Guards the behaviours introduced with scoped RAG:
* both chat endpoints share one system-prompt builder, so each gets the signed-in
  user's profile, their past chats, the open lesson and curriculum grounding;
* the posted transcript is budgeted (turn count + chars) instead of forwarded whole;
* small-talk turns never hit the vector store;
* model prose returned to the client is cleaned (think tags, fences, TeX delimiters).
"""
from __future__ import annotations

import json
from typing import Any
from unittest.mock import MagicMock

import pytest
from fastapi import Request

import main


@pytest.fixture(autouse=True)
def isolate(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(main, "HAS_FIREBASE_ADMIN", False)
    monkeypatch.setattr(main, "route_student_intent", None, raising=False)
    monkeypatch.setattr(main, "_enforce_chat_rate_limit", lambda *_a, **_k: None, raising=False)


def _history(n: int, size: int = 10) -> list[main.ChatMessage]:
    return [
        main.ChatMessage(role="user" if i % 2 == 0 else "assistant", content=f"turn{i} " + ("x" * size))
        for i in range(n)
    ]


class TestHistoryBudget:
    def test_keeps_recent_tail_only(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(main, "CHAT_HISTORY_MAX_TURNS", 4)
        out = main._budgeted_chat_history(_history(10))
        assert [m["content"].split()[0] for m in out] == ["turn6", "turn7", "turn8", "turn9"]

    def test_long_turn_is_truncated_from_head(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(main, "CHAT_HISTORY_MAX_CHARS_PER_TURN", 200)
        out = main._budgeted_chat_history([main.ChatMessage(role="user", content="P" * 1000)])
        assert out[0]["content"].startswith("P" * 200)
        assert len(out[0]["content"]) < 210

    def test_total_budget_drops_oldest(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(main, "CHAT_HISTORY_MAX_TOTAL_CHARS", 1000)
        monkeypatch.setattr(main, "CHAT_HISTORY_MAX_CHARS_PER_TURN", 2500)
        out = main._budgeted_chat_history(_history(6, size=400))
        assert len(out) < 6
        assert out[-1]["content"].startswith("turn5")

    def test_blank_turns_skipped(self) -> None:
        out = main._budgeted_chat_history([main.ChatMessage(role="user", content="   ")])
        assert out == []


class TestSystemPromptLayers:
    @pytest.mark.asyncio
    async def test_past_chats_lesson_and_rag_all_present(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(main, "retrieve_chat_context", lambda _m: "RELEVANT CURRICULUM REFERENCE: slope")
        prompt = await main._chat_system_prompt(main.ChatRequest(
            message="How do I find the slope?",
            history=_history(2),
            pastChats="earlier chat about functions",
            moduleContext={"title": "Linear functions", "summary": "Step 2: slope", "keyPoints": ["ignored"]},
        ))

        layers = ["earlier chat about functions", "Step 2: slope", "RELEVANT CURRICULUM", main.MATH_TUTOR_SYSTEM_PROMPT]
        positions = [prompt.index(layer) for layer in layers]
        assert positions == sorted(positions)

    @pytest.mark.asyncio
    async def test_installed_apps_from_before_past_chats_are_still_remembered(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(main, "retrieve_chat_context", lambda _m: "")
        prompt = await main._chat_system_prompt(
            main.ChatRequest(message="hi", userId="u1", sessionId="s1", crossSessionMemory="Conversation: limits")
        )
        assert "<past_chats>\nConversation: limits\n</past_chats>" in prompt

    @pytest.mark.asyncio
    async def test_long_lesson_is_clipped_not_rejected(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(main, "retrieve_chat_context", lambda _m: "")
        prompt = await main._chat_system_prompt(
            main.ChatRequest(message="explain this", moduleContext={"title": "T", "summary": "z" * 9000})
        )
        assert "z" * 4000 in prompt and "z" * 4001 not in prompt

    @pytest.mark.asyncio
    async def test_tutor_knows_what_it_opened_the_chat_with(self, monkeypatch: pytest.MonkeyPatch) -> None:
        """Claude's turns must start with the user, so the opening is only seen through the system prompt."""
        monkeypatch.setattr(main, "retrieve_chat_context", lambda _m: "")
        history = [main.ChatMessage(role="assistant", content="Want to practice annuities?")]
        assert "Want to practice annuities?" in await main._chat_system_prompt(main.ChatRequest(message="yes", history=history))
        later = [main.ChatMessage(role="user", content="hi"), *history]
        assert "Want to practice annuities?" not in await main._chat_system_prompt(main.ChatRequest(message="yes", history=later))

    @pytest.mark.asyncio
    async def test_rag_failure_is_non_fatal(self, monkeypatch: pytest.MonkeyPatch) -> None:
        def boom(_m: str) -> str:
            raise RuntimeError("chroma down")

        monkeypatch.setattr(main, "retrieve_chat_context", boom)
        prompt = await main._chat_system_prompt(main.ChatRequest(message="What is a function?"))
        assert prompt == main.MATH_TUTOR_SYSTEM_PROMPT

    @pytest.mark.asyncio
    async def test_small_talk_never_queries_store(self, monkeypatch: pytest.MonkeyPatch) -> None:
        calls: list[str] = []
        monkeypatch.setattr(
            "rag.curriculum_rag.retrieve_curriculum_context",
            lambda **kw: calls.append(kw["query"]) or [],
        )
        await main._chat_system_prompt(main.ChatRequest(message="thanks!"))
        assert calls == []


class TestChatEndpoints:
    @pytest.mark.asyncio
    async def test_non_stream_uses_budgeted_history_and_cleans_answer(self, monkeypatch: pytest.MonkeyPatch) -> None:
        observed: list[dict[str, str]] = []

        async def llm(messages: list[dict[str, str]], **_k: Any) -> str:
            observed.extend(messages)
            return "<think>plan</think>\nThe slope is \\(m = 2\\)."

        monkeypatch.setattr(main, "CHAT_HISTORY_MAX_TURNS", 3)
        monkeypatch.setattr(main, "call_hf_chat_async", llm)
        monkeypatch.setattr(main, "retrieve_chat_context", lambda _m: "RELEVANT CURRICULUM REFERENCE: slope")

        res = await main.chat_tutor(main.ChatRequest(message="How do I find the slope of a line?", history=_history(8)))

        assert res.response == "The slope is $m = 2$."
        assert observed[0]["role"] == "system" and "RELEVANT CURRICULUM REFERENCE" in observed[0]["content"]
        # system + 3 budgeted turns + current message
        assert len(observed) == 5
        assert observed[-1]["content"] == "How do I find the slope of a line?"

    @pytest.mark.asyncio
    async def test_stream_endpoint_injects_rag_and_budgets_history(self, monkeypatch: pytest.MonkeyPatch) -> None:
        observed: list[dict[str, str]] = []

        async def llm_stream(messages: list[dict[str, str]], **_k: Any):
            observed.extend(messages)
            yield "The slope "
            yield "is 2."

        monkeypatch.setattr(main, "CHAT_HISTORY_MAX_TURNS", 2)
        monkeypatch.setattr(main, "call_hf_chat_stream_async", llm_stream)
        monkeypatch.setattr(main, "retrieve_chat_context", lambda _m: "RELEVANT CURRICULUM REFERENCE: slope")

        response = await main.chat_tutor_stream(
            main.ChatRequest(message="How do I find the slope of a line?", history=_history(6))
        )
        body = "".join([chunk.decode() if isinstance(chunk, bytes) else chunk async for chunk in response.body_iterator])

        chunks = [json.loads(line[len("data: "):])["chunk"] for line in body.splitlines() if line.startswith("data: {")]
        assert "".join(chunks) == "The slope is 2."
        assert "RELEVANT CURRICULUM REFERENCE" in observed[0]["content"]
        assert len(observed) == 4  # system + 2 turns + current


class _Doc:
    def __init__(self, fields: dict[str, Any] | None) -> None:
        self.exists = fields is not None
        self._fields = fields

    def to_dict(self) -> dict[str, Any] | None:
        return self._fields


class _Firestore:
    """Documents by path, behind the firebase_admin.firestore calls the profile lookup makes."""

    def __init__(self, documents: dict[str, dict[str, Any]], path: str = "") -> None:
        self._documents = documents
        self._path = path

    def client(self) -> "_Firestore":
        return self

    def collection(self, name: str) -> "_Firestore":
        return _Firestore(self._documents, f"{self._path}/{name}".lstrip("/"))

    document = collection

    def get(self) -> _Doc:
        return _Doc(self._documents.get(self._path))


class TestUserProfile:
    DOCUMENTS = {
        "users/ana": {"name": "Ana Reyes", "grade": "Grade 11", "latestDiagnosticTestId": "d1"},
        "diagnosticResults/ana/attempts/d1": {
            "strand": "STEM", "riskProfile": {"weak_domains": ["Annuities"], "overall_risk": "high"},
        },
        "users/ben": {"name": "Ben Cruz"},
    }

    @staticmethod
    def _signed_in(uid: str) -> Request:
        request = Request({"type": "http", "headers": [], "state": {}})
        request.state.user = main.AuthenticatedUser(uid=uid, email=None, name=None, role="student", claims={})
        return request

    @pytest.fixture(autouse=True)
    def documents(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(main, "HAS_FIREBASE_ADMIN", True)
        monkeypatch.setattr(main, "firebase_firestore", _Firestore(self.DOCUMENTS))
        monkeypatch.setattr(main, "retrieve_chat_context", lambda _m: "")

    async def _system_prompt(self, monkeypatch: pytest.MonkeyPatch, endpoint: str, request: main.ChatRequest, http_request: Request | None) -> str:
        sent: list[dict[str, str]] = []

        async def llm(messages: list[dict[str, str]], **_k: Any) -> str:
            sent.extend(messages)
            return "Hi!"

        async def llm_stream(messages: list[dict[str, str]], **_k: Any):
            sent.extend(messages)
            yield "Hi!"

        monkeypatch.setattr(main, "call_hf_chat_async", llm)
        monkeypatch.setattr(main, "call_hf_chat_stream_async", llm_stream)
        if endpoint == "stream":
            response = await main.chat_tutor_stream(request, http_request)
            async for _chunk in response.body_iterator:
                pass
        else:
            await main.chat_tutor(request, http_request)
        return sent[0]["content"]

    @pytest.mark.asyncio
    @pytest.mark.parametrize("endpoint", ["stream", "plain"])
    async def test_tutor_knows_the_signed_in_student(self, monkeypatch: pytest.MonkeyPatch, endpoint: str) -> None:
        prompt = await self._system_prompt(monkeypatch, endpoint, main.ChatRequest(message="hi"), self._signed_in("ana"))
        assert "Name: Ana Reyes\nRole: student\nGrade: Grade 11\nStrand: STEM\nWeak Domains: Annuities" in prompt

    @pytest.mark.asyncio
    @pytest.mark.parametrize("endpoint", ["stream", "plain"])
    async def test_naming_another_student_does_not_reveal_them(self, monkeypatch: pytest.MonkeyPatch, endpoint: str) -> None:
        request = main.ChatRequest(message="what are my weak topics?", userId="ana", sessionId="s1")
        prompt = await self._system_prompt(monkeypatch, endpoint, request, self._signed_in("ben"))
        assert "Name: Ben Cruz" in prompt
        assert "Ana" not in prompt and "Annuities" not in prompt

    @pytest.mark.asyncio
    async def test_unreadable_profile_does_not_stop_the_chat(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(main, "firebase_firestore", None)
        prompt = await self._system_prompt(monkeypatch, "stream", main.ChatRequest(message="hi"), self._signed_in("ana"))
        assert prompt == main.MATH_TUTOR_SYSTEM_PROMPT


class TestQuizOutputSanitized:
    def test_validate_quiz_questions_strips_markup(self) -> None:
        raw = [{
            "question": "<think>x</think>Find **the** slope of \\(y = 2x\\).",
            "correctAnswer": "B. **2**",
            "options": ["A. **1**", "B. **2**", "C) 3", "(d) 4"],
            "explanation": "```\nThe slope is the coefficient.\n```",
            "questionType": "multiple_choice",
            "difficulty": "easy",
            "bloomLevel": "understand",
        }]
        [q] = main._validate_quiz_questions(raw, [{}], topics=["Linear"])
        assert q.question == "Find **the** slope of $y = 2x$."
        assert q.options == ["1", "2", "3", "4"]
        assert q.correctAnswer == "2"
        assert q.explanation == "The slope is the coefficient."
        assert q.correctAnswer in q.options

    @pytest.mark.parametrize(("answer", "expected"), [
        ("Jordan has more", "Jordan has more"),
        ("jordan has more.", "Jordan has more"),
        ("B", "Jordan has more"),
        ("(b)", "Jordan has more"),
        ("Option C", "They are equal"),
        ("B) Jordan has more", "Jordan has more"),
    ])
    def test_answer_is_always_one_of_the_options(self, answer: str, expected: str) -> None:
        options = ["A) Alex has more", "B) Jordan has more", "C) They are equal", "D) It depends"]
        raw = [{"question": "Who?", "questionType": "multiple_choice", "options": options, "correctAnswer": answer}]
        [q] = main._validate_quiz_questions(raw, [{}])
        assert q.questionType == "multiple_choice"
        assert q.correctAnswer == expected
        assert q.options is not None and expected in q.options

    def test_answer_is_not_mistaken_for_a_similar_number(self) -> None:
        raw = [{"question": "?", "questionType": "multiple_choice", "options": ["1.5", "-15", "15", "1,5"], "correctAnswer": "15."}]
        assert main._validate_quiz_questions(raw, [{}])[0].correctAnswer == "15"

    @pytest.mark.parametrize("answer", ["Jordan has $160.49 more", "", "E"])
    def test_answer_outside_the_options_is_not_multiple_choice(self, answer: str) -> None:
        raw = [{"question": "Who?", "questionType": "multiple_choice", "options": ["Alex", "Jordan"], "correctAnswer": answer}]
        [q] = main._validate_quiz_questions(raw, [{}])
        assert (q.questionType, q.options, q.correctAnswer) == ("identification", None, answer)

    @pytest.mark.asyncio
    async def test_quiz_is_generated_again_when_an_answer_is_not_an_option(self, monkeypatch: pytest.MonkeyPatch) -> None:
        def reply(answer: str) -> str:
            return json.dumps([{"question": "Who?", "questionType": "multiple_choice", "options": ["1", "2", "3", "4"], "correctAnswer": answer}])

        replies = [reply("5"), reply("4")]

        async def fake_chat(*_args: Any, **_kwargs: Any) -> str:
            return replies.pop(0)

        monkeypatch.setattr(main, "call_hf_chat_async", fake_chat)
        request = main.QuizGenerationRequest(topics=["Linear"], gradeLevel="Grade 11", numQuestions=1, questionTypes=["multiple_choice"])
        quiz = await main.generate_quiz(MagicMock(), request)
        assert [q.correctAnswer for q in quiz.questions] == ["4"]
        assert replies == []

    def test_quizforge_parser_strips_markup(self) -> None:
        from routes.quiz_generation_routes import _parse_quiz_response

        payload = json.dumps([
            {
                "question_text": "What is \\(2^3\\)?",
                "type": "multiple_choice",
                "options": [{"key": "A", "text": "**6**"}, {"key": "B", "text": "B. 8"}, {"key": "C", "text": "9"}],
                "correct_answer": "B",
                "explanation": "2 × 2 × 2 = 8\\nSo **8**.",
                "hints": ["<think>t</think>Multiply 2 by itself three times", ""],
            }
        ] * 3)
        qs = _parse_quiz_response(payload, expected_count=3)
        q = qs[0]
        assert q["question"] == "What is $2^3$?"
        assert q["options"] == ["6", "8", "9"]
        assert q["correctAnswer"] == "8"
        assert q["explanation"] == "2 × 2 × 2 = 8\nSo **8**."
        assert q["hints"] == ["Multiply 2 by itself three times"]
