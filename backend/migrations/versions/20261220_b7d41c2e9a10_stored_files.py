"""store uploaded receipts in the database

Revision ID: b7d41c2e9a10
Revises: 88f53ca83561
Create Date: 2026-12-20
"""
from alembic import op
import sqlalchemy as sa

revision = "b7d41c2e9a10"
down_revision = "88f53ca83561"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "stored_files",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("apartment_id", sa.Integer(), nullable=False),
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("content_type", sa.String(length=100), nullable=False),
        sa.Column("size", sa.Integer(), nullable=False),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column("uploaded_by_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["apartment_id"], ["apartments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["uploaded_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_stored_files_apartment_id"), "stored_files", ["apartment_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_stored_files_apartment_id"), table_name="stored_files")
    op.drop_table("stored_files")
