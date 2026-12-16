"""Endpoint aditivo para mailservice: POST /production-usage

Busca en la bandeja de entrada el ultimo 'Production Report'
de ERP, abre el .xlsx adjunto EN EL SERVIDOR y devuelve solo las filas de consumo
de materia prima a granel (tankers) como JSON. n8n nunca toca el binario: un Code
node que maneja binarios cuelga el proceso principal de n8n y tumba toda la instancia.

No marca nada como leido ni mueve el correo. Requiere `openpyxl` en requirements.txt.

Uso en main.py (2 lineas AL FINAL, sin tocar nada existente):
    from consumos import router as _consumos_router
    app.include_router(_consumos_router(_account, security))
"""
import io
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBasicCredentials
from pydantic import BaseModel


class UsageRequest(BaseModel):
    fromAddress: str = "erp-reports@example.com"
    subjectContains: str = "Production Report"
    sinceHours: int = 72
    sheet: str = "Usage Detail"
    # Filtra por descripcion del item (las filas de tanker dicen "...21000 Kg Tankers")
    descContains: str = "Tanker"
    items: Optional[List[str]] = None


def _parse(xlsx_bytes: bytes, req: UsageRequest):
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(xlsx_bytes), read_only=True, data_only=True)
    if req.sheet not in wb.sheetnames:
        raise HTTPException(422, f"hoja '{req.sheet}' no existe: {wb.sheetnames}")
    it = wb[req.sheet].iter_rows(values_only=True)
    head = [str(h or "").strip() for h in next(it)]
    col = {h: i for i, h in enumerate(head)}
    need = ["Dump Date", "ERP Item", "ERP Item Description", "Lot #", "Pallet Id", "Work Order #", "Weight", "Weight UOM"]
    falta = [h for h in need if h not in col]
    if falta:
        raise HTTPException(422, f"columnas faltantes en '{req.sheet}': {falta}")
    items = {s.upper() for s in req.items} if req.items else None
    out = []
    for r in it:
        item = str(r[col["ERP Item"]] or "").strip()
        desc = str(r[col["ERP Item Description"]] or "")
        if items is not None:
            if item.upper() not in items:
                continue
        elif req.descContains.lower() not in desc.lower():
            continue
        uom = str(r[col["Weight UOM"]] or "").strip().upper()
        w = r[col["Weight"]]
        try:
            kg = float(w)
        except (TypeError, ValueError):
            continue
        if uom == "LB":
            kg = kg * 0.45359237
        d = r[col["Dump Date"]]
        if isinstance(d, datetime):
            d = d.strftime("%m/%d/%Y")
        out.append({
            "dump_date": str(d or ""), "item": item, "item_desc": desc.strip(),
            "lot": str(r[col["Lot #"]] or "").strip(), "pallet": str(r[col["Pallet Id"]] or "").strip(),
            "work_order": str(r[col["Work Order #"]] or "").strip(), "kg": round(kg, 2),
            "product": str(r[col["Product"]] or "") if "Product" in col else "",
            "line": str(r[col["Line"]] or "") if "Line" in col else "",
        })
    return out


def router(account_factory, security):
    """account_factory = el _account(creds) de main.py: las credenciales de Basic Auth
    son las del buzon, igual que en /read-mail."""
    r = APIRouter()

    @r.post("/production-usage")
    def production_usage(req: UsageRequest, creds: HTTPBasicCredentials = Depends(security)):
        from exchangelib import EWSDateTime, UTC, FileAttachment
        from exchangelib.errors import UnauthorizedError
        try:
            acc = account_factory(creds)
            since = EWSDateTime.now(tz=UTC) - timedelta(hours=req.sinceHours)
            # Exchange 2010: filtro de remitente/asunto en Python (igual que /read-mail).
            qs = acc.inbox.filter(datetime_received__gt=since).only(
                "message_id", "subject", "sender", "datetime_received", "attachments"
            ).order_by("-datetime_received")
            want_from = req.fromAddress.strip().lower()
            want_subj = req.subjectContains.strip().lower()
            for m in qs:
                sender = (m.sender.email_address or "").lower() if m.sender else ""
                if want_from not in sender or want_subj not in (m.subject or "").lower():
                    continue
                for a in m.attachments or []:
                    if isinstance(a, FileAttachment) and (a.name or "").lower().endswith(".xlsx"):
                        rows = _parse(a.content, req)
                        return {"ok": True, "message": {
                            "messageId": m.message_id, "subject": m.subject,
                            "received": m.datetime_received.isoformat() if m.datetime_received else None,
                            "attachment": a.name},
                            "rows": rows, "count": len(rows)}
        except HTTPException:
            raise
        except UnauthorizedError:
            raise HTTPException(status_code=401, detail="Credenciales EWS rechazadas")
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"{type(e).__name__}: {e}")
        return {"ok": False, "error": f"No hay correo de {req.fromAddress} con '{req.subjectContains}' y .xlsx en las ultimas {req.sinceHours} h"}

    return r
