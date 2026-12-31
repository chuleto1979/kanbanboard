import os
from collections.abc import Sequence

from openai import APIConnectionError, APIStatusError, OpenAI, OpenAIError
from openai.types.chat import ChatCompletionMessageParam

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
OPENROUTER_MODEL = "openai/gpt-oss-120b"


class OpenRouterConfigurationError(Exception):
    pass


class OpenRouterRequestError(Exception):
    pass


class OpenRouterClient:
    def __init__(self, api_key: str | None = None) -> None:
        self.api_key = api_key

    def complete(
        self,
        messages: Sequence[ChatCompletionMessageParam],
        *,
        json_mode: bool = False,
    ) -> str:
        api_key = (
            self.api_key
            if self.api_key is not None
            else os.environ.get("OPENROUTER_API_KEY")
        )
        if not api_key:
            raise OpenRouterConfigurationError(
                "OPENROUTER_API_KEY is not configured"
            )

        try:
            with OpenAI(
                api_key=api_key,
                base_url=OPENROUTER_BASE_URL,
                max_retries=0,
                timeout=30.0,
            ) as client:
                if json_mode:
                    response = client.chat.completions.create(
                        model=OPENROUTER_MODEL,
                        messages=list(messages),
                        response_format={"type": "json_object"},
                    )
                else:
                    response = client.chat.completions.create(
                        model=OPENROUTER_MODEL,
                        messages=list(messages),
                    )
        except APIStatusError as error:
            raise OpenRouterRequestError(
                f"OpenRouter returned HTTP {error.status_code}"
            ) from error
        except APIConnectionError as error:
            raise OpenRouterRequestError("Could not connect to OpenRouter") from error
        except OpenAIError as error:
            raise OpenRouterRequestError("OpenRouter request failed") from error

        if not response.choices or not response.choices[0].message.content:
            raise OpenRouterRequestError("OpenRouter returned no message content")

        return response.choices[0].message.content.strip()
