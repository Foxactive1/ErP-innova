from decimal import Decimal, ROUND_HALF_UP
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from .models import Product, Sale, SaleItem, StockMovement, FinancialEntry

CENT = Decimal("0.01")


@transaction.atomic
def create_sale(*, company, user, items, discount=Decimal("0"), payment_method="cash", customer=None):
    if not items:
        raise ValidationError({"items": "Informe ao menos um item."})
    discount = Decimal(str(discount)).quantize(CENT, rounding=ROUND_HALF_UP)
    if discount < 0:
        raise ValidationError({"discount": "Desconto não pode ser negativo."})
    requested = {}
    for line in items:
        pid = str(line.get("product"))
        qty = int(line.get("quantity", 0))
        if qty <= 0:
            raise ValidationError({"items": "Quantidade deve ser maior que zero."})
        requested[pid] = requested.get(pid, 0) + qty
    products = {
        str(p.id): p
        for p in Product.objects.select_for_update().filter(company=company, id__in=requested).order_by("id")
    }
    if len(products) != len(requested):
        raise ValidationError({"items": "Produto inexistente ou fora da empresa."})
    subtotal = Decimal("0.00")
    for pid, qty in requested.items():
        product = products[pid]
        if product.stock < qty:
            raise ValidationError({"stock": f"Estoque insuficiente para {product.name}."})
        subtotal += product.price * qty
    subtotal = subtotal.quantize(CENT)
    if discount > subtotal:
        raise ValidationError({"discount": "Desconto não pode superar o subtotal."})
    total = (subtotal - discount).quantize(CENT)
    sale = Sale.objects.create(
        company=company, customer=customer, created_by=user, subtotal=subtotal,
        discount=discount, total=total, payment_method=payment_method,
    )
    for pid, qty in requested.items():
        product = products[pid]
        product.stock -= qty
        product.save(update_fields=["stock", "updated_at"])
        line_total = (product.price * qty).quantize(CENT)
        SaleItem.objects.create(
            sale=sale, product=product, product_name=product.name, sku=product.sku,
            quantity=qty, unit_price=product.price, line_total=line_total,
        )
        StockMovement.objects.create(
            company=company, product=product, kind="sale", quantity_delta=-qty,
            balance_after=product.stock, reference=str(sale.id), created_by=user,
        )
    if total > 0:
        FinancialEntry.objects.create(
            company=company, sale=sale, description=f"Venda {sale.id}", kind=FinancialEntry.Kind.INCOME,
            category="Vendas", amount=total, occurred_on=timezone.localdate(),
        )
    return sale


@transaction.atomic
def adjust_stock(*, company, user, product_id, quantity_delta, reason):
    if not quantity_delta:
        raise ValidationError({"quantity_delta": "A alteração deve ser diferente de zero."})
    product = Product.objects.select_for_update().filter(company=company, id=product_id).first()
    if product is None:
        raise ValidationError({"product": "Produto não encontrado nesta empresa."})
    new_balance = product.stock + quantity_delta
    if new_balance < 0:
        raise ValidationError({"stock": "A movimentação deixaria o estoque negativo."})
    product.stock = new_balance
    product.save(update_fields=["stock", "updated_at"])
    movement = StockMovement.objects.create(
        company=company, product=product, kind="adjustment",
        quantity_delta=quantity_delta, balance_after=new_balance,
        reference=reason.strip(), created_by=user,
    )
    return movement


@transaction.atomic
def cancel_sale(*, company, user, sale_id, reason=""):
    sale = Sale.objects.select_for_update().filter(company=company, id=sale_id).first()
    if sale is None:
        raise ValidationError({"sale": "Venda não encontrada nesta empresa."})
    if sale.status != Sale.Status.COMPLETED:
        raise ValidationError({"status": "Somente vendas concluídas podem ser canceladas."})
    items = list(sale.items.select_related("product").order_by("product_id"))
    products = {
        str(p.id): p
        for p in Product.objects.select_for_update().filter(
            company=company, id__in=[item.product_id for item in items]
        ).order_by("id")
    }
    for item in items:
        product = products[str(item.product_id)]
        product.stock += item.quantity
        product.save(update_fields=["stock", "updated_at"])
        StockMovement.objects.create(
            company=company, product=product, kind="sale_cancellation",
            quantity_delta=item.quantity, balance_after=product.stock,
            reference=f"{sale.id}:{reason.strip()}"[:120], created_by=user,
        )
    sale.status = Sale.Status.CANCELLED
    sale.save(update_fields=["status"])
    if sale.total > 0:
        FinancialEntry.objects.create(
            company=company, sale=sale, description=f"Estorno da venda {sale.id}",
            kind=FinancialEntry.Kind.EXPENSE, category="Estorno de venda",
            amount=sale.total, occurred_on=timezone.localdate(),
        )
    return sale
