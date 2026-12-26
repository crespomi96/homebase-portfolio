from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    # Values can be overridden by environment variables or backend/.env.
    app_name: str = "Homebase Portfolio API"
    app_version: str = "0.1.0"
    app_env: str = "development"
    api_v1_prefix: str = "/api/v1"
    cors_origins: list[str] = [
        "http://localhost:4200",
        "http://127.0.0.1:4200",
    ]
    data_dir: Path = BACKEND_ROOT / "data"
    roadmap_writes_enabled: bool | None = None
    ticket_writes_enabled: bool | None = None

    @property
    def is_roadmap_writable(self) -> bool:
        if self.roadmap_writes_enabled is not None:
            return self.roadmap_writes_enabled
        return self.app_env.strip().lower() != "production"

    @property
    def is_ticket_writable(self) -> bool:
        if self.ticket_writes_enabled is not None:
            return self.ticket_writes_enabled
        return self.app_env.strip().lower() != "production"

    model_config = SettingsConfigDict(
        env_file=BACKEND_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
