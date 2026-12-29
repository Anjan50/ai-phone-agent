"""OpenAI chat completions behind the same interface."""
import json
from collections.abc import AsyncIterator

import openai

from .base import LLMError, Msg, TextDelta, ToolCall, TurnDone, Usage


class OpenAILLM:
    def __init__(self, client, model: str, extra: dict | None = None):
        self.client, self.model, self._extra = client, model, extra or {}

    @staticmethod
    def _messages(system: str, messages: list[Msg]) -> list[dict]:
        out = [{"role": "system", "content": system}]
        for m in messages:
            if m.role == "tool":
                out += [{"role": "tool", "tool_call_id": r.id, "content": r.content}
                        for r in m.tool_results]
            elif m.role == "assistant":
                msg = {"role": "assistant", "content": m.text or None}
                if m.tool_calls:
                    msg["tool_calls"] = [
                        {"id": c.id, "type": "function",
                         "function": {"name": c.name, "arguments": json.dumps(c.input)}}
                        for c in m.tool_calls]
                out.append(msg)
            else:
                out.append({"role": "user", "content": m.text})
        return out

    async def stream(self, system: str, context: str, messages: list[Msg],
                     tools: list[dict]) -> AsyncIterator[TextDelta | TurnDone]:
        text, calls, usage, finish = "", {}, Usage(), None
        try:
            stream = await self.client.chat.completions.create(
                model=self.model, stream=True, stream_options={"include_usage": True}, **self._extra,
                messages=self._messages(f"{system}\n\n{context}", messages),
                tools=[{"type": "function", "function": {
                    "name": t["name"], "description": t["description"],
                    "parameters": t["input_schema"]}} for t in tools])
            async for chunk in stream:
                if chunk.usage:
                    usage = _usage(chunk.usage)
                if not chunk.choices:
                    continue
                choice = chunk.choices[0]
                finish = choice.finish_reason or finish
                if choice.delta.content:
                    text += choice.delta.content
                    yield TextDelta(choice.delta.content)
                for tc in choice.delta.tool_calls or []:
                    slot = calls.setdefault(tc.index, {"id": "", "name": "", "args": ""})
                    slot["id"] = tc.id or slot["id"]
                    slot["name"] += tc.function.name or ""
                    slot["args"] += tc.function.arguments or ""
            tool_calls = [ToolCall(c["id"], c["name"], json.loads(c["args"] or "{}"))
                          for _, c in sorted(calls.items())]
        except (openai.OpenAIError, ValueError) as e:
            raise LLMError(f"{type(e).__name__}: {e}") from e
        stop = {"tool_calls": "tools", "stop": "end", "content_filter": "refusal"}.get(finish, "truncated")
        yield TurnDone(Msg("assistant", text, tool_calls), usage, stop)

    async def warm(self, system: str, context: str, tools: list[dict]) -> None:
        """Have a local model read its instructions during the greeting, so the first answer isn't slow."""
        stream = OpenAILLM(self.client, self.model, {**self._extra, "max_tokens": 1}).stream(
            system, context, [Msg("user", "Hi")], tools)
        async for _ in stream:
            pass

    async def complete(self, system: str, prompt: str) -> tuple[str, Usage]:
        try:
            r = await self.client.chat.completions.create(
                model=self.model, messages=[{"role": "system", "content": system},
                                            {"role": "user", "content": prompt}], **self._extra)
        except openai.OpenAIError as e:
            raise LLMError(f"{type(e).__name__}: {e}") from e
        return (r.choices[0].message.content or "").strip(), _usage(r.usage)


def _usage(u) -> Usage:
    cached = (u.prompt_tokens_details.cached_tokens or 0) if u.prompt_tokens_details else 0
    return Usage(u.prompt_tokens - cached, u.completion_tokens, cached)
