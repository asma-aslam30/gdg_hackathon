from pydantic_settings import BaseSettings
from pydantic import Field


class Settings(BaseSettings):
    GEMINI_API_KEY: str = ""
    REVENUE_PER_MINUTE_PKR: float = Field(default=50000)
    MOCK_EMAIL: bool = Field(default=True)
    ALERT_EMAIL: str = ""
    WHATSAPP_WEBHOOK_URL: str = ""
    Z_SCORE_THRESHOLD: float = Field(default=2.0)

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()
