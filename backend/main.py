from fastapi import FastAPI


def create_app() -> FastAPI:
    app = FastAPI(
        title="SentinelAI",
        description="AI-Powered Incident Intelligence & Response System",
        version="1.0.0",
    )

    @app.get("/")
    async def health_stub() -> dict:
        """Minimal health stub — full health endpoint registered at /api/v1/health."""
        return {"status": "ok", "version": "1.0.0"}

    return app


app = create_app()
