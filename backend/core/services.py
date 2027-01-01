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
        pid = line.get("product")
        qty = int(line.get("quantity", 0))
        if qty <= 0:
            raise ValidationError({"items": "Quantidade deve ser maior que zero."})
        requested[pid] = requested.get(pid, 0) + qty
    products = {str(p.id): p for p in Product.objects.select_for_update().filter(company=company, id__in=requested)}
    if len(products) != len(requested):
        raise ValidationError({"items": "Produto inexistente ou fora da empresa."})
    subtotal = Decimal("0.00")
    for pid, qty in requested.items():
        if products[str(pid)].stock < qty:
            raise ValidationError({"stock": f"Estoque insuficiente para {products[str(pid)].name}."})
        subtotal += products[str(pid)].price * qty
    subtotal = subtotal.quantize(CENT)
    if discount > subtotal:
        raise ValidationError({"discount": "Desconto não pode superar o subtotal."})
    total = (subtotal - discount).quantize(CENT)
    sale = Sale.objects.create(company=company, customer=customer, created_by=user, subtotal=subtotal,
        discount=discount, total=total, payment_method=payment_method)
    for pid, qty in requested.items():
        product = products[str(pid)]
        product.stock -= qty
        product.save(update_fields=["stock","updated_at"])
        line_total = (product.price * qty).quantize(CENT)
        SaleItem.objects.create(sale=sale, product=product, product_name=product.name, sku=product.sku,
            quantity=qty, unit_price=product.price, line_total=line_total)
        StockMovement.objects.create(company=company, product=product, kind="sale", quantity_delta=-qty,
            balance_after=product.stock, reference=str(sale.id), created_by=user)
    FinancialEntry.objects.create(company=company, sale=sale, description=f"Venda {sale.id}", kind="income",
        category="Vendas", amount=total, occurred_on=timezone.localdate())
    return sale
