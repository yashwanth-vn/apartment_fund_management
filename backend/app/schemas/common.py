import re
from typing import Annotated, Optional

from pydantic import AfterValidator, StringConstraints

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]


def _check_receipt_url(v):
    if v is None:
        return None
    v = str(v).strip()
    if not v:
        return None
    if len(v) > 255:
        raise ValueError("Receipt link is too long")
    if re.fullmatch(r"/api/v1/files/[0-9a-f]{32}", v) or re.match(r"https?://[^\s]+$", v, re.I):
        return v
    raise ValueError("Receipt must be an uploaded file or an http(s) link")


ReceiptUrl = Annotated[Optional[str], AfterValidator(_check_receipt_url)]
