from datetime import date, datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict

from app.core.money import Money, PositiveMoney
from app.models.contribution import PaymentMode
from app.models.ledger import LedgerEntryType
from app.models.settlement import SettlementStatus
from app.schemas.common import ReceiptUrl, Text


class ContributionCreate(BaseModel):
    house_id: int
    amount: PositiveMoney
    payment_mode: PaymentMode
    reference_number: Optional[str] = None
    receipt_url: ReceiptUrl = None
    payment_date: date
    remarks: Optional[str] = None


class ContributionReverse(BaseModel):
    reason: Text


class ContributionResponse(BaseModel):
    id: int
    apartment_id: int
    house_id: int
    house_number: str
    owner_id: Optional[int] = None
    owner_name: Optional[str] = None
    amount: Money
    payment_mode: PaymentMode
    reference_number: Optional[str] = None
    receipt_url: Optional[str] = None
    payment_date: date
    remarks: Optional[str] = None
    ledger_entry_id: Optional[int] = None
    reversed_at: Optional[datetime] = None
    reversal_reason: Optional[str] = None
    created_at: datetime


class SettlementPreview(BaseModel):
    pending_expenses_count: int
    total_amount: Money
    active_houses_count: int
    per_house_share: Money
    # Houses that pay one extra cent so the split adds up exactly
    houses_with_extra_cent: int = 0
    expense_ids: List[int]


class SettlementResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    apartment_id: int
    settlement_number: str
    settlement_date: datetime
    total_amount: Money
    active_houses_count: int
    per_house_share: Money
    status: SettlementStatus
    created_at: datetime
    reversed_at: Optional[datetime] = None


class LedgerEntryResponse(BaseModel):
    id: int
    apartment_id: int
    house_id: int
    house_number: str
    entry_type: LedgerEntryType
    debit_amount: Money
    credit_amount: Money
    running_balance: Money
    description: str
    reference_id: Optional[int] = None
    reference_type: Optional[str] = None
    transaction_date: datetime
    created_at: datetime


class NoticeCreate(BaseModel):
    title: Text
    content: Text
    is_pinned: bool = False


class NoticeUpdate(BaseModel):
    title: Optional[Text] = None
    content: Optional[Text] = None
    is_pinned: Optional[bool] = None


class NoticeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    apartment_id: int
    title: str
    content: str
    is_pinned: bool
    created_at: datetime
    updated_at: datetime
