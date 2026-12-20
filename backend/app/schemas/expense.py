from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict

from app.core.money import Money, PositiveMoney
from app.schemas.common import Name, ReceiptUrl, Text


class CategoryCreate(BaseModel):
    name: Name
    description: Optional[str] = None


class CategoryUpdate(BaseModel):
    name: Optional[Name] = None
    description: Optional[str] = None


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    apartment_id: int
    name: str
    description: Optional[str] = None
    is_default: bool
    created_at: datetime


class ExpenseCreate(BaseModel):
    category_id: int
    description: Text
    amount: PositiveMoney
    paid_to: Name
    expense_date: date
    receipt_url: ReceiptUrl = None
    remarks: Optional[str] = None


class ExpenseUpdate(BaseModel):
    category_id: Optional[int] = None
    description: Optional[Text] = None
    amount: Optional[PositiveMoney] = None
    paid_to: Optional[Name] = None
    expense_date: Optional[date] = None
    receipt_url: ReceiptUrl = None
    remarks: Optional[str] = None


class ExpenseResponse(BaseModel):
    id: int
    apartment_id: int
    category_id: int
    category_name: str
    description: str
    amount: Money
    paid_to: str
    expense_date: date
    receipt_url: Optional[str] = None
    remarks: Optional[str] = None
    status: str
    settlement_id: Optional[int] = None
    created_at: datetime
