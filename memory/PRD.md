# Biometria App — PRD

## Resumen
App móvil nativa (Expo / React Native) que automatiza la captura biométrica en piscifactorías. El operador fotografía una hoja de campo manuscrita, GPT-4o extrae los pesos por estanque, el backend calcula anomalías estadísticas (±2.5σ) y dudosos, y la app genera un Excel coloreado para compartir.

## Stack
- Frontend: Expo SDK 54 + Expo Router (file-based), React Native 0.81, TypeScript
- Backend: FastAPI + Motor (Mongo)
- IA: OpenAI GPT-4o via `emergentintegrations` + EMERGENT_LLM_KEY
- Excel: `xlsx` (SheetJS) + expo-sharing

## Pantallas
- `/` (index): Brand BIOMETRÍA + Nueva captura (cámara) + Subir desde galería + Actividad reciente
- `/review`: Datos extraídos por estanque, stats N/Media/Desv/Alertas, grid de pesos con celdas rojas (anomalía) y naranjas (dudoso), botones Guardar + Excel+Compartir
- `/history`: Listado cronológico de sesiones, pull-to-refresh
- `/session/[id]`: Detalle de sesión guardada con re-export Excel

## Endpoints (todos bajo `/api`)
- `GET /` salud
- `POST /process-image` `{image_base64}` → GPT-4o vision → `{tanks:[{tank_id, weights, anomaly_indices, doubtful_indices, mean, std, count, alerts}]}`
- `POST /sessions` crear sesión
- `GET /sessions` lista resumida
- `GET /sessions/{id}` detalle
- `DELETE /sessions/{id}` borrar

## Diseño
Swiss & High-Contrast (negro/blanco) según `/app/design_guidelines.json`. Cero gradientes ni morados/teal. Pensado para uso a plena luz, con guantes, en planta.

## Estado
- MVP funcional 100%: backend 9/9 tests pasados, frontend e2e validado (home→history→session→review→Excel descargado).
- GPT-4o integrado vía Emergent LLM Key.

## Mejora de negocio sugerida
**Plan multi-planta + dashboard analítico**: dado que el ROI por planta es 62x según presentación del usuario, el siguiente paso natural es un panel agregador (varias plantas) con tendencias de crecimiento por estanque y exportación a SCADA — convirtiendo la app de herramienta de operador a producto SaaS B2B con suscripción por planta.
