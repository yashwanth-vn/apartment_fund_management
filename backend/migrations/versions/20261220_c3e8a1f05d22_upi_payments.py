"""UPI payments: apartment UPI ID and owner-submitted payment requests

Revision ID: c3e8a1f05d22
Revises: b7d41c2e9a10
Create Date: 2026-12-20
"""
from alembic import op
import sqlalchemy as sa

revision = "c3e8a1f05d22"
down_revision = "b7d41c2e9a10"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("apartments") as batch:
        batch.add_column(sa.Column("upi_id", sa.String(length=100), nullable=True))
        batch.add_column(sa.Column("upi_payee_name", sa.String(length=100), nullable=True))

    op.create_table(
        "payment_requests",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("apartment_id", sa.Integer(), nullable=False),
        sa.Column("house_id", sa.Integer(), nullable=False),
        sa.Column("submitted_by_id", sa.Integer(), nullable=True),
        sa.Column("amount", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("utr", sa.String(length=40), nullable=False),
        sa.Column("payment_date", sa.Date(), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("status", sa.Enum("PENDING", "APPROVED", "REJECTED", name="paymentrequeststatus"), nullable=False),
        sa.Column("contribution_id", sa.Integer(), nullable=True),
        sa.Column("reviewed_by_id", sa.Integer(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("rejection_reason", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["apartment_id"], ["apartments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["house_id"], ["houses.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["submitted_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["contribution_id"], ["contributions.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["reviewed_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("apartment_id", "utr", name="uq_payment_requests_apartment_utr"),
    )
    op.create_index(op.f("ix_payment_requests_id"), "payment_requests", ["id"], unique=False)
    op.create_index(op.f("ix_payment_requests_apartment_id"), "payment_requests", ["apartment_id"], unique=False)
    op.create_index(op.f("ix_payment_requests_house_id"), "payment_requests", ["house_id"], unique=False)
    op.create_index(op.f("ix_payment_requests_status"), "payment_requests", ["status"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_payment_requests_status"), table_name="payment_requests")
    op.drop_index(op.f("ix_payment_requests_house_id"), table_name="payment_requests")
    op.drop_index(op.f("ix_payment_requests_apartment_id"), table_name="payment_requests")
    op.drop_index(op.f("ix_payment_requests_id"), table_name="payment_requests")
    op.drop_table("payment_requests")
    sa.Enum(name="paymentrequeststatus").drop(op.get_bind(), checkfirst=True)
    with op.batch_alter_table("apartments") as batch:
        batch.drop_column("upi_payee_name")
        batch.drop_column("upi_id")
