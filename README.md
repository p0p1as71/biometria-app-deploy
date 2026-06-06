# Biometría App

Demo funcional validada con datos reales · Junio 2026

Automatización del muestreo biométrico en instalaciones acuícolas mediante Vision AI.
El operario fotografía la hoja de campo manuscrita. La IA extrae los datos, detecta
anomalías estadísticas y genera el Excel listo para el sistema corporativo.

---

## Flujo

Foto hoja manuscrita → GPT-4o extrae datos → Validación ±2.5σ → Revisión humana → Excel + Share

**El sistema no decide. Detecta. La validación final es siempre del operario.**

---

## Stack

| Capa | Tecnología |
|------|-----------|
| Frontend | React Native (Expo) — iOS y Android |
| Backend | Python FastAPI |
| Base de datos | MongoDB |
| Vision IA | GPT-4o via Emergent LLM Key (incluida, sin coste) |
| Generación Excel | SheetJS — con columna Estado coloreada |
| Compartir | Web Share API nativa (Android e iOS) |

---

## Estructura

biometria-app-deploy/
├── backend/
│   ├── server.py          # API FastAPI — procesado imagen, sesiones, estadísticas
│   └── requirements.txt
└── frontend/
├── app/
│   ├── index.tsx      # Dashboard principal
│   ├── review.tsx     # Vista de revisión con cuadrícula 4 columnas
│   ├── history.tsx    # Historial de sesiones
│   └── session/[id].tsx  # Detalle de sesión con foto original
└── src/
├── store/         # Estado global (Zustand)
├── utils/
│   ├── excel.ts   # Generación Excel con anomalías coloreadas
│   └── storage/   # Persistencia local
└── theme.ts


---

## Estructura de la hoja de muestreo

┌────┬──────────────────────┬──────────────────────┐
│ #  │   ESTANQUE 1 (E3)    │   ESTANQUE 2 (E4)    │
│    │  c1   c2   c3   c4   │  c1   c2   c3   c4   │
├────┼──────────────────────┼──────────────────────┤
│ 1  │ 120  110   90  116   │ 115  125  120  135   │
│ .. │  ...                 │  ...                 │
│ 50 │  ...                 │  ...                 │
└────┴──────────────────────┴──────────────────────┘

- 50 filas × 4 columnas = **200 muestras por estanque**
- Las 4 columnas izquierda = estanque 1
- Las 4 columnas derecha = estanque 2 (si hay datos)
- Fecha en esquina superior derecha
- ID de estanque en cabecera de cada bloque

---

## Detección de anomalías

Calculada en el backend sobre el lote completo:

ANOMALIA  →  |peso - media| > 2.5 × desviación típica
DUDOSO    →  el modelo no leyó el valor con certeza
OK        →  resto de valores

Las celdas ANOMALIA salen en **rojo** en el Excel y en la revisión.
Las celdas DUDOSO salen en **naranja**.

---

## Excel generado

Por cada estanque, una hoja con:

| Peso (g) | Estado   |
|----------|----------|
| 120      | OK       |
| 70       | ANOMALIA |
| 100      | DUDOSO   |

---

## Variables de entorno (backend)

MONGO_URL=
DB_NAME=
EMERGENT_LLM_KEY=    # incluida en la plataforma Emergent

---

## ROI (1 planta)

| Concepto | Valor |
|----------|-------|
| Muestreos / semana | 8 (4 días × 2 sesiones) |
| Tiempo transcripción manual | 30 min / sesión |
| Horas ahorradas / año | 208 h |
| Ahorro a €15/h | **€3.120 / año** |
| Coste IA / año | ~€0 (Emergent LLM Key incluida) |

---

## Validación

Demo funcional probada con datos reales de la planta el 22 de mayo de 2026.
Validación cruzada GPT-4o + Claude Sonnet 4.6 (ambos detectaron la misma anomalía de 70g en un lote de media 145g).

Paper publicado: [Zenodo DOI 10.5281/zenodo.xxxxxxx](https://zenodo.org)

---

*Autor: Ricardo Rubio Albacete · Vozmediano, Soria · Junio 2026*
