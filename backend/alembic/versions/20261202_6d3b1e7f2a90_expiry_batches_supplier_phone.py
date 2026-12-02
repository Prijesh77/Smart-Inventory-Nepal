"""expiry dates and supplier phone

Adds products.tracks_expiry (which products have expiry dates), stock_batches (units that arrived together
and expire on the same day, used up first-expiry-first-out), and suppliers.phone (for sending orders on WhatsApp).

Revision ID: 6d3b1e7f2a90
Revises: 4f8a2c6e9b11
Create Date: 2026-12-02 09:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '6d3b1e7f2a90'
down_revision: Union[str, None] = '4f8a2c6e9b11'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('products', sa.Column('tracks_expiry', sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column('suppliers', sa.Column('phone', sa.String(length=30), nullable=True))
    op.create_table('stock_batches',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('product_id', sa.Integer(), nullable=False),
    sa.Column('expiry_date', sa.Date(), nullable=False),
    sa.Column('quantity_received', sa.Integer(), nullable=False),
    sa.Column('quantity_remaining', sa.Integer(), nullable=False),
    sa.Column('purchase_order_id', sa.Integer(), nullable=True),
    sa.Column('received_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('shop_id', sa.Integer(), nullable=False),
    sa.CheckConstraint('quantity_received > 0', name=op.f('ck_stock_batches_received_positive')),
    sa.CheckConstraint('quantity_remaining >= 0 AND quantity_remaining <= quantity_received',
                       name=op.f('ck_stock_batches_remaining_in_range')),
    sa.ForeignKeyConstraint(['product_id'], ['products.id'], name=op.f('fk_stock_batches_product_id_products'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['purchase_order_id'], ['purchase_orders.id'], name=op.f('fk_stock_batches_purchase_order_id_purchase_orders')),
    sa.ForeignKeyConstraint(['shop_id'], ['shops.id'], name='fk_stock_batches_shop_id_shops', ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_stock_batches'))
    )
    op.create_index('ix_stock_batches_shop_id', 'stock_batches', ['shop_id'], unique=False)
    op.create_index('ix_stock_batches_expiry_date', 'stock_batches', ['expiry_date'], unique=False)
    op.create_index('ix_stock_batches_product_expiry', 'stock_batches', ['product_id', 'expiry_date'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_stock_batches_product_expiry', table_name='stock_batches')
    op.drop_index('ix_stock_batches_expiry_date', table_name='stock_batches')
    op.drop_index('ix_stock_batches_shop_id', table_name='stock_batches')
    op.drop_table('stock_batches')
    op.drop_column('suppliers', 'phone')
    op.drop_column('products', 'tracks_expiry')
