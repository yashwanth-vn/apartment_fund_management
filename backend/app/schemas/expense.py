from pydantic import BaseModel
from typing import Optional
from datetime import date, datetime
from enum import Enum

class ExpenseStatus(str, Enum):
    UNSETTLED = "unsettled"
    PENDING = "pending"
    SETTLED = "settled"

class ExpenseCategoryBase(BaseModel):
    name: str
    description: Optional[str] = None

class ExpenseCategoryCreate(ExpenseCategoryBase):
    pass

class ExpenseCategoryResponse(ExpenseCategoryBase):
    id: int
    apartment_id: int
    is_default: bool
    created_at: datetime

    class Config:
        from_attributes = True

# Aliases for backwards compatibility
CategoryCreate = ExpenseCategoryCreate
CategoryResponse = ExpenseCategoryResponse

class ExpenseBase(BaseModel):
    category_id: int
    description: str
    amount: float
    paid_to: str
    expense_date: date
    receipt_url: Optional[str] = None
    remarks: Optional[str] = None

class ExpenseCreate(ExpenseBase):
    pass

class ExpenseUpdate(BaseModel):
    category_id: Optional[int] = None
    description: Optional[str] = None
    amount: Optional[float] = None
    paid_to: Optional[str] = None
    expense_date: Optional[date] = None
    receipt_url: Optional[str] = None
    remarks: Optional[str] = None
    status: Optional[ExpenseStatus] = None

class ExpenseResponse(ExpenseBase):
    id: int
    apartment_id: int
    category_name: str
    status: str
    settlement_id: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True
