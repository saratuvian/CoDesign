import os
from dotenv import load_dotenv
from groq import Groq

load_dotenv()

DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile"
SYSTEM_INSTRUCTION = (
    "You are the CoDesign assistant. "
    "Always reply in the same language as the user. "
    "Be concise and professional. "
    "Do not invent or assume project-specific data. "
    "If project data is required and no project context/tools are available, "
    "clearly state that you are not connected to project data yet."
)


class GroqProvider:
    def __init__(self, api_key: str, model: str = DEFAULT_GROQ_MODEL) -> None:
        self._client = Groq(api_key=api_key)
        self._model = model

    @classmethod
    def from_environment(cls) -> "GroqProvider":
        api_key = (os.getenv("GROQ_API_KEY") or "").strip()
        if not api_key:
            raise RuntimeError("GROQ_API_KEY is not configured")

        model = (os.getenv("GROQ_MODEL") or DEFAULT_GROQ_MODEL).strip()
        return cls(api_key=api_key, model=model)

    def generate_content(
        self,
        contents,
        *,
        system_instruction: str = SYSTEM_INSTRUCTION,
    ):
        user_content = contents if isinstance(contents, str) else str(contents)
        return self._client.chat.completions.create(
            model=self._model,
            messages=[
                {"role": "system", "content": system_instruction},
                {"role": "user", "content": user_content},
            ],
        )

    def generate_reply(self, user_message: str) -> str:
        message = user_message.strip()
        if not message:
            raise ValueError("user_message cannot be empty")

        response = self.generate_content(message)

        reply = ""
        if getattr(response, "choices", None):
            first_choice = response.choices[0]
            if getattr(first_choice, "message", None):
                content = first_choice.message.content
                if isinstance(content, str):
                    reply = content.strip()

        if not reply:
            raise RuntimeError("Groq returned an empty response")

        return reply
