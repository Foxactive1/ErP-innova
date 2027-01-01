import pytest
from decimal import Decimal
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from .models import Company, Membership, Product, Sale, FinancialEntry, StockMovement
from .services import create_sale
from rest_framework.exceptions import ValidationError

@pytest.mark.django_db
def test_checkout_decrements_stock_and_creates_financial_entry():
    user = get_user_model().objects.create_user(username="owner", password="safe-test-password")
    company = Company.objects.create(name="Empresa A")
    Membership.objects.create(company=company, user=user, role=Membership.Role.OWNER)
    product = Product.objects.create(company=company, name="Café", sku="CAF-1", price=Decimal("12.50"), stock=8)
    sale = create_sale(company=company, user=user, items=[{"product":str(product.id),"quantity":2}])
    product.refresh_from_db()
    assert sale.total == Decimal("25.00")
    assert product.stock == 6
    assert FinancialEntry.objects.filter(sale=sale, amount=Decimal("25.00")).exists()
    assert StockMovement.objects.filter(company=company, product=product, quantity_delta=-2).exists()

@pytest.mark.django_db
def test_checkout_is_atomic_when_stock_is_insufficient():
    user = get_user_model().objects.create_user(username="owner2", password="safe-test-password")
    company = Company.objects.create(name="Empresa B")
    product = Product.objects.create(company=company, name="Caneta", sku="CAN-1", price=Decimal("2.00"), stock=1)
    with pytest.raises(ValidationError):
        create_sale(company=company, user=user, items=[{"product":str(product.id),"quantity":2}])
    assert Sale.objects.filter(company=company).count() == 0
    assert FinancialEntry.objects.filter(company=company).count() == 0

@pytest.mark.django_db
def test_company_membership_blocks_cross_tenant_access():
    user = get_user_model().objects.create_user(username="member", password="safe-test-password")
    company_a = Company.objects.create(name="A")
    company_b = Company.objects.create(name="B")
    Membership.objects.create(company=company_a, user=user)
    product = Product.objects.create(company=company_b, name="Privado", sku="P-1", price=Decimal("1.00"))
    client = APIClient()
    client.force_authenticate(user=user)
    response = client.get("/api/v1/products/", HTTP_X_COMPANY_ID=str(company_b.id))
    assert response.status_code == 403
    assert Product.objects.filter(id=product.id).exists()
