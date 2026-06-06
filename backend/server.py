from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import json
import logging
import math
import re
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone

from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")

app = FastAPI()
api_router = APIRouter(prefix="/api")


# ---------- Models ----------
class TankData(BaseModel):
    tank_id: str
    weights: List[float]
    doubtful_indices: List[int] = Field(default_factory=list)
    anomaly_indices: List[int] = Field(default_factory=list)
    mean: float = 0.0
    std: float = 0.0
    count: int = 0
    alerts: int = 0


class ProcessImageRequest(BaseModel):
    image_base64: str  # data URI or raw base64 (jpeg/png)


class ProcessImageResponse(BaseModel):
    tanks: List[TankData]
    sheet_date: Optional[str] = None  # date written on the field sheet header, ISO-like
    raw_response: Optional[str] = None


class Session(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    sheet_date: Optional[str] = None
    tanks: List[TankData]
    image_base64: Optional[str] = None
    note: Optional[str] = None


class SessionCreate(BaseModel):
    tanks: List[TankData]
    sheet_date: Optional[str] = None
    image_base64: Optional[str] = None
    note: Optional[str] = None


class SessionSummary(BaseModel):
    id: str
    created_at: datetime
    sheet_date: Optional[str] = None
    tank_ids: List[str]
    sample_count: int
    alert_count: int


# ---------- Helpers ----------
def _strip_data_uri(b64: str) -> str:
    if b64.startswith("data:"):
        # data:image/jpeg;base64,XXXX
        comma = b64.find(",")
        if comma != -1:
            return b64[comma + 1:]
    return b64


def _compute_stats(tank: TankData) -> TankData:
    weights = tank.weights
    n = len(weights)
    if n == 0:
        tank.mean = 0.0
        tank.std = 0.0
        tank.count = 0
        tank.anomaly_indices = []
        tank.alerts = 0
        return tank
    mean = sum(weights) / n
    variance = sum((w - mean) ** 2 for w in weights) / n if n > 0 else 0.0
    std = math.sqrt(variance)
    anomalies: List[int] = []
    if std > 0:
        for i, w in enumerate(weights):
            if abs(w - mean) > 2.5 * std:
                anomalies.append(i)
    tank.mean = round(mean, 2)
    tank.std = round(std, 2)
    tank.count = n
    tank.anomaly_indices = anomalies
    tank.alerts = len(anomalies) + len(tank.doubtful_indices)
    return tank


SYSTEM_PROMPT = """Eres un experto en analizar hojas de campo manuscritas de piscifactorías españolas para muestras biométricas.

ESTRUCTURA EXACTA DE LA HOJA:
- La hoja tiene 50 filas numeradas (1 a 50) y 8 columnas de datos.
- Las 4 COLUMNAS DE LA IZQUIERDA forman UN estanque (200 valores: 50 filas × 4 columnas).
- Las 4 COLUMNAS DE LA DERECHA forman OTRO estanque distinto (otros 200 valores).
- Una hoja COMPLETA = 2 estanques × 200 pesos = 400 valores.
- Una hoja MEDIO RELLENA típicamente tiene un estanque (200 valores) y la otra mitad vacía.
- En la cabecera de cada bloque de 4 columnas hay un identificador alfanumérico del estanque (ej: "E3", "F6", "D5A", "E4", "T-12").

ORDEN DE LECTURA POR ESTANQUE (CRÍTICO):
Por cada estanque (bloque de 4 columnas), lee COLUMNA POR COLUMNA, de arriba a abajo:
  - Primero la columna 1 completa: filas 1, 2, 3, ..., 50.
  - Luego la columna 2 completa: filas 1, 2, 3, ..., 50.
  - Luego columna 3 y columna 4 igual.
  - Total: 200 valores por estanque, en ese orden exacto.

EXTRACCIÓN EXHAUSTIVA (REGLA #1):
- DEBES extraer TODOS los valores manuscritos visibles del bloque. Si las 4 columnas están rellenas con 50 filas cada una, devuelve EXACTAMENTE 200 pesos. Ni 198, ni 195. 200.
- Antes de responder, CUENTA los valores de tu array y verifica: ¿son 200? Si no, vuelve a la imagen y busca los que te faltan (suelen ser los de las últimas filas, los pegados al margen, o los que tienen tachones).
- NUNCA omitas un valor porque dudes de su lectura: si dudas, INCLUYE el valor con tu mejor estimación y MARCA su índice en `doubtful_indices`.
- Si una mitad (4 columnas) está completamente vacía, NO la incluyas como estanque.

FECHA DE LA HOJA (REGLA #2):
- En la ESQUINA SUPERIOR DERECHA de la hoja hay una FECHA manuscrita, normalmente escrita con boli ROJO o AZUL, encima de la rejilla.
- Formatos típicos en España: "D-M-YY" (ej: "1-6-26" = 1 de junio de 2026), "DD-MM-YY", "DD/MM/YYYY", "DD.MM.YYYY".
- Cuando veas "YY" de dos dígitos, conviértelo asumiendo 20YY (ej: 26 -> 2026, 25 -> 2025).
- BUSCA EN TODA LA CABECERA, no solo en el centro. Mira la zona superior derecha con atención.
- Devuelve la fecha SIEMPRE en formato ISO estándar: "YYYY-MM-DD".
- Si después de mirar bien NO ves ninguna fecha, devuelve null.

VALORES:
- Los pesos son números en gramos, típicamente entre 5 y 5000.
- Marca como dudoso (en doubtful_indices) cualquier valor que NO puedas leer con certeza, pero SIEMPRE inclúyelo en weights con tu mejor estimación.

RESPONDE EXCLUSIVAMENTE con JSON válido (sin markdown, sin ```), con esta estructura exacta:
{
  "sheet_date": "2026-06-01",
  "tanks": [
    {
      "tank_id": "E3",
      "weights": [125.5, 130, 128.3, ...],
      "doubtful_indices": [4, 17]
    }
  ]
}

- "sheet_date" en ISO "YYYY-MM-DD" o null si realmente no se distingue.
- "weights" siempre números (float o int), nunca strings, longitud EXACTA del bloque rellenado.
- "doubtful_indices" son índices 0-based de pesos cuya lectura es incierta.
- Si no detectas ningún estanque, devuelve {"sheet_date": null, "tanks": []}.
- NO incluyas comentarios ni explicación. SOLO el JSON.
"""


def _parse_llm_json(text: str) -> dict:
    """Extract JSON from possibly noisy LLM output."""
    if not text:
        return {"tanks": []}
    # Strip markdown code fences if present
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        # Fallback: find first { ... last }
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end != -1 and end > start:
            try:
                return json.loads(cleaned[start:end + 1])
            except json.JSONDecodeError:
                pass
    return {"tanks": []}


async def _call_gpt4o_vision(image_base64: str) -> dict:
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="EMERGENT_LLM_KEY no configurado")

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"biometria-{uuid.uuid4()}",
        system_message=SYSTEM_PROMPT,
    ).with_model("openai", "gpt-5.4")

    image_content = ImageContent(image_base64=_strip_data_uri(image_base64))
    user_msg = UserMessage(
        text="Extrae todos los pesos manuscritos de esta hoja de campo. Devuelve únicamente el JSON.",
        file_contents=[image_content],
    )

    # Collect streamed output
    from emergentintegrations.llm.chat import TextDelta, StreamDone

    full_text = ""
    async for ev in chat.stream_message(user_msg):
        if isinstance(ev, TextDelta):
            full_text += ev.content
        elif isinstance(ev, StreamDone):
            break

    return _parse_llm_json(full_text)


# ---------- Routes ----------
@api_router.get("/")
async def root():
    return {"status": "ok", "service": "biometria-api"}


@api_router.post("/process-image", response_model=ProcessImageResponse)
async def process_image(req: ProcessImageRequest):
    if not req.image_base64:
        raise HTTPException(status_code=400, detail="image_base64 vacío")

    try:
        parsed = await _call_gpt4o_vision(req.image_base64)
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Error llamando GPT-4o")
        raise HTTPException(status_code=502, detail=f"Error procesando imagen: {e}")

    tanks_in = parsed.get("tanks", []) or []
    tanks: List[TankData] = []
    for t in tanks_in:
        try:
            raw_weights = t.get("weights", []) or []
            weights: List[float] = []
            for w in raw_weights:
                try:
                    weights.append(float(w))
                except (TypeError, ValueError):
                    continue
            doubtful = [int(i) for i in (t.get("doubtful_indices") or []) if isinstance(i, (int, float))]
            doubtful = [i for i in doubtful if 0 <= i < len(weights)]
            td = TankData(
                tank_id=str(t.get("tank_id", "")).strip() or "—",
                weights=weights,
                doubtful_indices=doubtful,
            )
            tanks.append(_compute_stats(td))
        except Exception:
            logger.exception("Error parseando un tank")
            continue

    sheet_date_raw = parsed.get("sheet_date")
    sheet_date = str(sheet_date_raw).strip() if sheet_date_raw else None
    if sheet_date in ("", "null", "None"):
        sheet_date = None

    return ProcessImageResponse(tanks=tanks, sheet_date=sheet_date)


@api_router.post("/sessions", response_model=Session)
async def create_session(payload: SessionCreate):
    # Re-compute stats on save for safety
    tanks = [_compute_stats(TankData(**t.model_dump())) for t in payload.tanks]
    session = Session(
        tanks=tanks,
        sheet_date=payload.sheet_date,
        image_base64=payload.image_base64,
        note=payload.note,
    )
    doc = session.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.sessions.insert_one(doc)
    return session


@api_router.get("/sessions", response_model=List[SessionSummary])
async def list_sessions():
    cursor = db.sessions.find({}, {"_id": 0}).sort("created_at", -1).limit(200)
    items: List[SessionSummary] = []
    async for d in cursor:
        try:
            tanks = d.get("tanks", [])
            tank_ids = [t.get("tank_id", "—") for t in tanks]
            sample_count = sum(len(t.get("weights", [])) for t in tanks)
            alert_count = sum(int(t.get("alerts", 0)) for t in tanks)
            created_at = d.get("created_at")
            if isinstance(created_at, str):
                try:
                    created_at = datetime.fromisoformat(created_at)
                except ValueError:
                    created_at = datetime.now(timezone.utc)
            items.append(SessionSummary(
                id=d["id"],
                created_at=created_at,
                sheet_date=d.get("sheet_date"),
                tank_ids=tank_ids,
                sample_count=sample_count,
                alert_count=alert_count,
            ))
        except Exception:
            continue
    return items


@api_router.get("/sessions/{session_id}", response_model=Session)
async def get_session(session_id: str):
    doc = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    created_at = doc.get("created_at")
    if isinstance(created_at, str):
        try:
            doc["created_at"] = datetime.fromisoformat(created_at)
        except ValueError:
            doc["created_at"] = datetime.now(timezone.utc)
    return Session(**doc)


class SessionUpdate(BaseModel):
    sheet_date: Optional[str] = None


@api_router.patch("/sessions/{session_id}", response_model=Session)
async def update_session(session_id: str, payload: SessionUpdate):
    updates = {}
    if payload.sheet_date is not None:
        updates["sheet_date"] = payload.sheet_date or None
    if not updates:
        raise HTTPException(status_code=400, detail="Nada que actualizar")
    res = await db.sessions.update_one({"id": session_id}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    doc = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    created_at = doc.get("created_at")
    if isinstance(created_at, str):
        try:
            doc["created_at"] = datetime.fromisoformat(created_at)
        except ValueError:
            doc["created_at"] = datetime.now(timezone.utc)
    return Session(**doc)


@api_router.delete("/sessions/{session_id}")
async def delete_session(session_id: str):
    res = await db.sessions.delete_one({"id": session_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    return {"ok": True}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
