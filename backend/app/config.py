from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    app_env: str = "development"
    database_url: str = "sqlite:///./supplymate.db"
    jwt_secret: str = "dev-only-change-me"
    jwt_expire_minutes: int = 720
    cors_origins: str = "http://localhost:3000"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    rate_limit_enabled: bool = True

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def validate_production_secrets(self) -> None:
        if self.app_env.lower() == "production":
            weak = {"dev-only-change-me", "ganti-dengan-secret-acak", ""}
            if self.jwt_secret.strip() in weak or len(self.jwt_secret.strip()) < 32:
                raise RuntimeError(
                    "JWT_SECRET tidak aman untuk produksi. Isi dengan string acak minimal 32 karakter."
                )


settings = Settings()
