import os
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.core.config import settings
from app.core.deps import CurrentTenantUser, require_permission
from app.core.permissions import Permission

router = APIRouter(prefix="/uploads", tags=["Uploads"])

# extension -> magic-byte prefixes
ALLOWED = {
    ".pdf": (b"%PDF",),
    ".png": (b"\x89PNG\r\n\x1a\n",),
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
    ".webp": (b"RIFF",),
}


@router.post("", status_code=201)
async def upload_receipt(
    file: UploadFile = File(...),
    actor: CurrentTenantUser = Depends(require_permission(Permission.UPLOADS_CREATE)),
):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED:
        raise HTTPException(400, "Only PDF, PNG, JPG and WEBP files are allowed")

    data = await file.read(settings.MAX_UPLOAD_BYTES + 1)
    if len(data) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"File is larger than {settings.MAX_UPLOAD_BYTES // (1024 * 1024)} MB")
    if not data or not any(data.startswith(sig) for sig in ALLOWED[ext]):
        raise HTTPException(400, "File content does not match its type")
    if ext == ".webp" and data[8:12] != b"WEBP":
        raise HTTPException(400, "File content does not match its type")

    folder = os.path.join(settings.UPLOAD_DIR, f"apt{actor.apartment_id}")
    os.makedirs(folder, exist_ok=True)
    name = f"{uuid.uuid4().hex}{ext}"
    with open(os.path.join(folder, name), "wb") as fh:
        fh.write(data)

    return {"url": f"/uploads/apt{actor.apartment_id}/{name}", "filename": file.filename, "size": len(data)}
