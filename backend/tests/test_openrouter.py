from types import SimpleNamespace
from unittest.mock import MagicMock, Mock

import httpx
import pytest
from openai import APIConnectionError, APIStatusError

import app.openrouter as openrouter
from app.openrouter import (
    OPENROUTER_BASE_URL,
    OPENROUTER_MODEL,
    OpenRouterClient,
    OpenRouterConfigurationError,
    OpenRouterRequestError,
)


def test_complete_sends_model_and_messages_to_openrouter(monkeypatch) -> None:
    sdk_client = MagicMock()
    sdk_client.__enter__.return_value = sdk_client
    sdk_client.chat.completions.create.return_value = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content="  4\n"))]
    )
    openai_factory = Mock(return_value=sdk_client)
    monkeypatch.setattr(openrouter, "OpenAI", openai_factory)
    messages = [{"role": "user", "content": "2 + 2?"}]

    answer = OpenRouterClient(api_key="test-key").complete(messages)

    assert answer == "4"
    openai_factory.assert_called_once_with(
        api_key="test-key",
        base_url=OPENROUTER_BASE_URL,
        max_retries=0,
        timeout=30.0,
    )
    sdk_client.chat.completions.create.assert_called_once_with(
        model=OPENROUTER_MODEL,
        messages=messages,
    )


def test_complete_requests_json_object_when_json_mode_is_enabled(
    monkeypatch,
) -> None:
    sdk_client = MagicMock()
    sdk_client.__enter__.return_value = sdk_client
    sdk_client.chat.completions.create.return_value = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content='{"reply":"4"}'))]
    )
    monkeypatch.setattr(openrouter, "OpenAI", Mock(return_value=sdk_client))

    OpenRouterClient(api_key="test-key").complete(
        [{"role": "user", "content": "2 + 2?"}],
        json_mode=True,
    )

    sdk_client.chat.completions.create.assert_called_once_with(
        model=OPENROUTER_MODEL,
        messages=[{"role": "user", "content": "2 + 2?"}],
        response_format={"type": "json_object"},
    )


def test_complete_requires_api_key(monkeypatch) -> None:
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    openai_factory = Mock()
    monkeypatch.setattr(openrouter, "OpenAI", openai_factory)

    with pytest.raises(
        OpenRouterConfigurationError,
        match="OPENROUTER_API_KEY is not configured",
    ):
        OpenRouterClient().complete([{"role": "user", "content": "2 + 2?"}])

    openai_factory.assert_not_called()


def test_complete_reports_provider_status_without_exposing_error_body(
    monkeypatch,
) -> None:
    secret = "provider response containing a private key"
    sdk_client = MagicMock()
    sdk_client.__enter__.return_value = sdk_client
    sdk_client.chat.completions.create.side_effect = APIStatusError(
        secret,
        response=httpx.Response(
            401,
            request=httpx.Request("POST", f"{OPENROUTER_BASE_URL}/chat/completions"),
        ),
        body={"message": secret},
    )
    monkeypatch.setattr(openrouter, "OpenAI", Mock(return_value=sdk_client))

    with pytest.raises(OpenRouterRequestError) as error:
        OpenRouterClient(api_key="test-key").complete(
            [{"role": "user", "content": "2 + 2?"}]
        )

    assert str(error.value) == "OpenRouter returned HTTP 401"
    assert secret not in str(error.value)


def test_complete_reports_connection_failure(monkeypatch) -> None:
    sdk_client = MagicMock()
    sdk_client.__enter__.return_value = sdk_client
    sdk_client.chat.completions.create.side_effect = APIConnectionError(
        request=httpx.Request("POST", f"{OPENROUTER_BASE_URL}/chat/completions")
    )
    monkeypatch.setattr(openrouter, "OpenAI", Mock(return_value=sdk_client))

    with pytest.raises(
        OpenRouterRequestError, match="Could not connect to OpenRouter"
    ):
        OpenRouterClient(api_key="test-key").complete(
            [{"role": "user", "content": "2 + 2?"}]
        )


def test_complete_rejects_empty_provider_response(monkeypatch) -> None:
    sdk_client = MagicMock()
    sdk_client.__enter__.return_value = sdk_client
    sdk_client.chat.completions.create.return_value = SimpleNamespace(choices=[])
    monkeypatch.setattr(openrouter, "OpenAI", Mock(return_value=sdk_client))

    with pytest.raises(
        OpenRouterRequestError, match="OpenRouter returned no message content"
    ):
        OpenRouterClient(api_key="test-key").complete(
            [{"role": "user", "content": "2 + 2?"}]
        )
