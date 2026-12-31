import json
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from pipeline import research_steps

app = FastAPI()


class ResearchRequest(BaseModel):
    topic: str


@app.post("/api/research")
def research(req: ResearchRequest):
    def events():
        try:
            for step, status, output in research_steps(req.topic):
                yield json.dumps({"step": step, "status": status, "output": output}) + "\n"
        except Exception as e:
            print("Pipeline error:", repr(e))
            yield json.dumps({"error": str(e)}) + "\n"

    return StreamingResponse(events(), media_type="application/x-ndjson")


# Keep this last. Only the static folder is public, so .env stays private.
app.mount("/", StaticFiles(directory=Path(__file__).parent / "static", html=True))