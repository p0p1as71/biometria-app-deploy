"""Backend API tests for Biometria app."""
import os
import base64
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "https://dev-mobile-119.preview.emergentagent.com"
API = BASE_URL.rstrip("/") + "/api"

# Minimal real 1x1 PNG (red pixel)
TINY_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="
)
TINY_PNG_B64 = base64.b64encode(TINY_PNG).decode()


@pytest.fixture(scope="module")
def session_id():
    return {}


def test_health():
    r = requests.get(f"{API}/", timeout=15)
    assert r.status_code == 200, r.text
    j = r.json()
    assert j.get("status") == "ok"


def test_create_session_and_anomaly():
    # 19 normal weights around 100, 1 huge outlier
    weights = [100, 101, 99, 102, 98, 100, 101, 99, 100, 102,
               98, 100, 101, 99, 100, 102, 98, 100, 101, 500]
    payload = {
        "tanks": [{
            "tank_id": "TEST_E1",
            "weights": weights,
            "doubtful_indices": [2],
        }]
    }
    r = requests.post(f"{API}/sessions", json=payload, timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    assert "id" in data
    assert "_id" not in data
    tank = data["tanks"][0]
    # outlier (500) should be flagged as anomaly
    assert 19 in tank["anomaly_indices"], f"outlier not detected: {tank['anomaly_indices']}"
    assert tank["count"] == 20
    assert tank["alerts"] >= 2  # 1 anomaly + 1 doubtful
    pytest.session_id_global = data["id"]


def test_list_sessions():
    r = requests.get(f"{API}/sessions", timeout=15)
    assert r.status_code == 200
    items = r.json()
    assert isinstance(items, list)
    assert len(items) >= 1
    for it in items:
        assert "_id" not in it
        assert "id" in it
        assert "tank_ids" in it
        assert "sample_count" in it
        assert "alert_count" in it


def test_get_session():
    sid = getattr(pytest, "session_id_global", None)
    assert sid, "no session id"
    r = requests.get(f"{API}/sessions/{sid}", timeout=15)
    assert r.status_code == 200
    data = r.json()
    assert data["id"] == sid
    assert "_id" not in data


def test_get_session_404():
    r = requests.get(f"{API}/sessions/nonexistent-id-12345", timeout=15)
    assert r.status_code == 404


def test_process_image_shape():
    """Validate endpoint shape; LLM may return empty tanks for tiny non-handwritten image."""
    r = requests.post(
        f"{API}/process-image",
        json={"image_base64": TINY_PNG_B64},
        timeout=120,
    )
    # Accept 200 (LLM responded) or 502 (LLM rejected) - but 200 preferred
    assert r.status_code in (200, 502), r.text
    if r.status_code == 200:
        data = r.json()
        assert "tanks" in data
        assert isinstance(data["tanks"], list)


def test_process_image_empty():
    r = requests.post(f"{API}/process-image", json={"image_base64": ""}, timeout=15)
    assert r.status_code == 400


def test_delete_session():
    sid = getattr(pytest, "session_id_global", None)
    assert sid
    r = requests.delete(f"{API}/sessions/{sid}", timeout=15)
    assert r.status_code == 200
    # verify gone
    r2 = requests.get(f"{API}/sessions/{sid}", timeout=15)
    assert r2.status_code == 404


def test_delete_session_404():
    r = requests.delete(f"{API}/sessions/does-not-exist-xyz", timeout=15)
    assert r.status_code == 404
