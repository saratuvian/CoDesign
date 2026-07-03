import os
from google import genai

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
SYSTEM_INSTRUCTION = (
    "You are the CoDesign assistant. "
    "Always reply in the same language as the user. "
    "Be concise and professional. "
    "Do not invent or assume project-specific data. "
    "If project data is required and no project context/tools are available, "
    "clearly state that you are not connected to project data yet."
)

class GeminiProvider:
    def __init__(self, api_key: str, model: str = DEFAULT_GEMINI_MODEL) -> None:
        self._client = genai.Client(api_key=api_key)
        self._model = model

    @classmethod
    def from_environment(cls) -> "GeminiProvider":
        api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
        if not api_key:
            raise RuntimeError("GEMINI_API_KEY is not configured")

        model = (os.getenv("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip()
        return cls(api_key=api_key, model=model)

    def generate_content(
        self,
        contents,
        *,
        system_instruction: str = SYSTEM_INSTRUCTION,
    ):
        return self._client.models.generate_content(
            model=self._model,
            contents=contents,
            config={"system_instruction": system_instruction},
        )

    def generate_reply(self, user_message: str) -> str:
        message = user_message.strip()
        if not message:
            raise ValueError("user_message cannot be empty")

        response = self.generate_content(message)

        reply = (response.text or "").strip()
        if not reply:
            raise RuntimeError("Gemini returned an empty response")

        return reply
