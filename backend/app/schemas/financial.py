from pydantic import BaseModel
from typing import Optional, List
from datetime import date, datetime
from app.models.contribution import PaymentMode
from app.models.settlement import SettlementStatus
from app.models.ledger import LedgerEntryType

class ContributionCreate(BaseModel):
    house_id: int
    amount: float
    payment_mode: PaymentMode
    reference_number: Optional[str] = None
    receipt_url: Optional[str] = None
    payment_date: date
    remarks: Optional[str] = None

class ContributionResponse(BaseModel):
    id: int
    apartment_id: int
    house_id: int
    house_number: str
    owner_id: Optional[int] = None
    owner_name: Optional[str] = None
    amount: float
    payment_mode: PaymentMode
    reference_number: Optional[str] = None
    receipt_url: Optional[str] = None
    payment_date: date
    remarks: Optional[str] = None
    ledger_entry_id: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True

class SettlementPreview(BaseModel):
    pending_expenses_count: int
    total_amount: float
    active_houses_count: int
    per_house_share: float
    expense_ids: List[int]

class SettlementResponse(BaseModel):
    id: int
    apartment_id: int
    settlement_number: str
    settlement_date: datetime
    total_amount: float
    active_houses_count: int
    per_house_share: float
    status: SettlementStatus
    created_at: datetime
    reversed_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class LedgerEntryResponse(BaseModel):
    id: int
    apartment_id: int
    house_id: int
    house_number: str
    entry_type: LedgerEntryType
    debit_amount: float
    credit_amount: float
    running_balance: float
    description: str
    reference_id: Optional[int] = None
    reference_type: Optional[str] = None
    transaction_date: datetime
    created_at: datetime

    class Config:
        from_attributes = True

class NoticeCreate(BaseModel):
    title: str
    content: str
    is_pinned: bool = False

class NoticeUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    is_pinned: Optional[bool] = None

class NoticeResponse(BaseModel):
    id: int
    apartment_id: int
    title: str
    content: str
    is_pinned: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
