"""Receipt uploads, stored in the database.

A stored receipt is referenced as ``/api/v1/files/<id>``. To view it, a signed-in
member of the same apartment asks for a short-lived link (``/files/<id>/link``);
the link itself works without the auth header so it can open in a new tab.
"""
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

import jwt
from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import CurrentTenantUser, get_apartment_user, require_permission
from app.core.permissions import Permission
from app.models.stored_file import StoredFile

router = APIRouter(tags=["Uploads"])

LINK_MINUTES = 10

# extension -> (content type, magic-byte prefixes)
ALLOWED = {
    ".pdf": ("application/pdf", (b"%PDF",)),
    ".png": ("image/png", (b"\x89PNG\r\n\x1a\n",)),
    ".jpg": ("image/jpeg", (b"\xff\xd8\xff",)),
    ".jpeg": ("image/jpeg", (b"\xff\xd8\xff",)),
    ".webp": ("image/webp", (b"RIFF",)),
}


def file_ref(file_id: str) -> str:
    return f"{settings.API_V1_STR}/files/{file_id}"


@router.post("/uploads", status_code=201)
async def upload_receipt(
    file: UploadFile = File(...),
    actor: CurrentTenantUser = Depends(require_permission(Permission.UPLOADS_CREATE)),
    db: AsyncSession = Depends(get_db),
):
    name = (file.filename or "receipt").rsplit("/", 1)[-1][:200]
    ext = ("." + name.rsplit(".", 1)[-1].lower()) if "." in name else ""
    if ext not in ALLOWED:
        raise HTTPException(400, "Only PDF, PNG, JPG and WEBP files are allowed")
    content_type, signatures = ALLOWED[ext]

    data = await file.read(settings.MAX_UPLOAD_BYTES + 1)
    if len(data) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"File is larger than {settings.MAX_UPLOAD_BYTES // (1024 * 1024)} MB")
    if not data or not any(data.startswith(sig) for sig in signatures):
        raise HTTPException(400, "File content does not match its type")
    if ext == ".webp" and data[8:12] != b"WEBP":
        raise HTTPException(400, "File content does not match its type")

    stored = StoredFile(
        apartment_id=actor.apartment_id,
        filename=name,
        content_type=content_type,
        size=len(data),
        data=data,
        uploaded_by_id=actor.user.id,
    )
    db.add(stored)
    await db.commit()
    return {"id": stored.id, "url": file_ref(stored.id), "filename": name, "size": len(data)}


@router.get("/files/{file_id}/link")
async def get_file_link(
    file_id: str,
    actor: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db),
):
    found = (await db.execute(
        select(StoredFile.id).where(StoredFile.id == file_id, StoredFile.apartment_id == actor.apartment_id)
    )).scalar_one_or_none()
    if not found:
        raise HTTPException(404, "File not found")
    sig = jwt.encode(
        {"file": file_id, "typ": "file", "exp": datetime.now(timezone.utc) + timedelta(minutes=LINK_MINUTES)},
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )
    return {"url": f"{file_ref(file_id)}/download?sig={sig}", "expires_in": LINK_MINUTES * 60}


@router.get("/files/{file_id}/download")
async def download_file(file_id: str, sig: str = Query(...), db: AsyncSession = Depends(get_db)):
    try:
        claims = jwt.decode(sig, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(403, "This link has expired. Open the receipt again from the app.")
    except jwt.PyJWTError:
        raise HTTPException(403, "Invalid link")
    if claims.get("typ") != "file" or claims.get("file") != file_id:
        raise HTTPException(403, "Invalid link")

    stored = await db.get(StoredFile, file_id)
    if not stored:
        raise HTTPException(404, "File not found")
    return Response(
        content=stored.data,
        media_type=stored.content_type,
        headers={
            "Content-Disposition": f"inline; filename*=UTF-8''{quote(stored.filename)}",
            "Cache-Control": "private, max-age=300",
            "X-Content-Type-Options": "nosniff",
        },
    )
