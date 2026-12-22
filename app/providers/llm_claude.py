"""Claude, through Amazon Bedrock or the Claude API."""
from collections.abc import AsyncIterator

import anthropic

from .base import LLMError, Msg, TextDelta, ToolCall, TurnDone, Usage

# Replies are a sentence or two, but thinking counts here too, so leave headroom.
MAX_TOKENS = 4000
_CACHE = {"type": "ephemeral"}


class ClaudeLLM:
    def __init__(self, client, model: str, effort: str = "low"):
        self.client, self.model = client, model
        self._extra = {"output_config": {"effort": effort}} if effort else {}

    @staticmethod
    def _messages(messages: list[Msg]) -> list[dict]:
        out = []
        for m in messages:
            if m.role == "assistant":
                content = m.raw or [{"type": "text", "text": m.text}]
            elif m.role == "tool":
                content = [{"type": "tool_result", "tool_use_id": r.id, "content": r.content,
                            "is_error": r.is_error} for r in m.tool_results]
            else:
                content = [{"type": "text", "text": m.text}]
            out.append({"role": "assistant" if m.role == "assistant" else "user", "content": content})
        # Explicit breakpoint: bedrock-runtime has no automatic caching. History is append-only,
        # so each turn reads back what the previous one wrote.
        if out and out[-1]["role"] == "user":
            last = out[-1]["content"]
            out[-1] = {"role": "user", "content": [*last[:-1], {**last[-1], "cache_control": _CACHE}]}
        return out

    async def stream(self, system: str, context: str, messages: list[Msg],
                     tools: list[dict]) -> AsyncIterator[TextDelta | TurnDone]:
        try:
            async with self.client.messages.stream(
                model=self.model, max_tokens=MAX_TOKENS,
                system=[{"type": "text", "text": system, "cache_control": _CACHE},
                        {"type": "text", "text": context}],
                messages=self._messages(messages),
                # Inputs are validated by our own schemas before any tool runs.
                tools=[{**t, "eager_input_streaming": True} for t in tools],
                **self._extra,
            ) as stream:
                async for text in stream.text_stream:
                    yield TextDelta(text)
                final = await stream.get_final_message()
        except (anthropic.APIError, ValueError) as e:  # ValueError: unparseable tool JSON
            raise LLMError(f"{type(e).__name__}: {e}") from e

        calls = [ToolCall(b.id, b.name, b.input) for b in final.content if b.type == "tool_use"]
        stop = {"tool_use": "tools", "end_turn": "end", "stop_sequence": "end",
                "refusal": "refusal"}.get(final.stop_reason, "truncated")
        text = "".join(b.text for b in final.content if b.type == "text")
        yield TurnDone(Msg("assistant", text, calls, raw=final.content), _usage(final.usage), stop)

    async def complete(self, system: str, prompt: str) -> tuple[str, Usage]:
        try:
            r = await self.client.messages.create(
                model=self.model, max_tokens=MAX_TOKENS, system=system,
                messages=[{"role": "user", "content": prompt}], **self._extra)
        except anthropic.APIError as e:
            raise LLMError(f"{type(e).__name__}: {e}") from e
        if r.stop_reason != "end_turn":
            raise LLMError(f"stopped early: {r.stop_reason}")
        return "".join(b.text for b in r.content if b.type == "text").strip(), _usage(r.usage)


def _usage(u) -> Usage:
    return Usage(u.input_tokens, u.output_tokens, u.cache_read_input_tokens or 0,
                 u.cache_creation_input_tokens or 0)


def bedrock_client(region: str):
    # Credentials come from the normal AWS chain (profile, env, or the task's IAM role).
    return anthropic.AsyncAnthropicBedrock(aws_region=region, max_retries=1, timeout=30)


def direct_client(api_key: str):
    return anthropic.AsyncAnthropic(api_key=api_key or None, max_retries=1, timeout=30)
