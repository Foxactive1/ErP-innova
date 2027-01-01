import pytest
from decimal import Decimal
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework.exceptions import ValidationError
from .models import Company, Membership, Product, Sale, FinancialEntry, StockMovement
from .services import create_sale, adjust_stock, cancel_sale


@pytest.fixture
def erp_setup(db):
    user = get_user_model().objects.create_user(username="erp-owner", password="safe-test-password")
    company = Company.objects.create(name="Empresa de teste")
    Membership.objects.create(company=company, user=user, role=Membership.Role.OWNER)
    product = Product.objects.create(
        company=company, name="Café", sku="CAF-1",
        price=Decimal("12.50"), stock=8,
    )
    return user, company, product


@pytest.mark.django_db
def test_checkout_decrements_stock_and_creates_financial_entry(erp_setup):
    user, company, product = erp_setup
    sale = create_sale(company=company, user=user, items=[{"product": str(product.id), "quantity": 2}])
    product.refresh_from_db()
    assert sale.total == Decimal("25.00")
    assert product.stock == 6
    assert FinancialEntry.objects.filter(sale=sale, kind="income", amount=Decimal("25.00")).exists()
    assert StockMovement.objects.filter(company=company, product=product, quantity_delta=-2).exists()


@pytest.mark.django_db
def test_checkout_is_atomic_when_stock_is_insufficient(erp_setup):
    user, company, product = erp_setup
    with pytest.raises(ValidationError):
        create_sale(company=company, user=user, items=[{"product": str(product.id), "quantity": 99}])
    assert Sale.objects.filter(company=company).count() == 0
    assert FinancialEntry.objects.filter(company=company).count() == 0
    product.refresh_from_db()
    assert product.stock == 8


@pytest.mark.django_db
def test_stock_adjustment_records_signed_movement(erp_setup):
    user, company, product = erp_setup
    movement = adjust_stock(company=company, user=user, product_id=product.id, quantity_delta=5, reason="Inventário")
    product.refresh_from_db()
    assert product.stock == 13
    assert movement.balance_after == 13
    assert movement.kind == "adjustment"


@pytest.mark.django_db
def test_stock_adjustment_rejects_negative_balance(erp_setup):
    user, company, product = erp_setup
    with pytest.raises(ValidationError):
        adjust_stock(company=company, user=user, product_id=product.id, quantity_delta=-9, reason="Correção")
    product.refresh_from_db()
    assert product.stock == 8


@pytest.mark.django_db
def test_sale_cancellation_restores_stock_and_reverses_finance(erp_setup):
    user, company, product = erp_setup
    sale = create_sale(company=company, user=user, items=[{"product": str(product.id), "quantity": 2}])
    cancelled = cancel_sale(company=company, user=user, sale_id=sale.id, reason="Pedido cancelado")
    product.refresh_from_db()
    assert cancelled.status == Sale.Status.CANCELLED
    assert product.stock == 8
    assert FinancialEntry.objects.filter(sale=sale, kind="income").count() == 1
    assert FinancialEntry.objects.filter(sale=sale, kind="expense", amount=sale.total).count() == 1
    assert StockMovement.objects.filter(
        company=company, product=product, kind="sale_cancellation", quantity_delta=2
    ).exists()


@pytest.mark.django_db
def test_sale_cannot_be_cancelled_twice(erp_setup):
    user, company, product = erp_setup
    sale = create_sale(company=company, user=user, items=[{"product": str(product.id), "quantity": 1}])
    cancel_sale(company=company, user=user, sale_id=sale.id)
    with pytest.raises(ValidationError):
        cancel_sale(company=company, user=user, sale_id=sale.id)
    assert FinancialEntry.objects.filter(sale=sale, kind="expense").count() == 1


@pytest.mark.django_db
def test_company_membership_blocks_cross_tenant_access(erp_setup):
    user, company_a, product_a = erp_setup
    company_b = Company.objects.create(name="Empresa B")
    product_b = Product.objects.create(company=company_b, name="Privado", sku="P-1", price=Decimal("1.00"))
    client = APIClient()
    client.force_authenticate(user=user)
    response = client.get("/api/v1/products/", HTTP_X_COMPANY_ID=str(company_b.id))
    assert response.status_code == 403
    assert Product.objects.filter(id=product_b.id).exists()



@pytest.mark.django_db
def test_full_discount_sale_does_not_create_zero_value_financial_entry(erp_setup):
    user, company, product = erp_setup
    sale = create_sale(
        company=company, user=user,
        items=[{"product": str(product.id), "quantity": 1}],
        discount=Decimal("12.50"),
    )
    assert sale.total == Decimal("0.00")
    assert not FinancialEntry.objects.filter(sale=sale).exists()


@pytest.mark.django_db
def test_api_can_create_expense_and_adjust_stock(erp_setup):
    user, company, product = erp_setup
    client = APIClient()
    client.force_authenticate(user=user)
    headers = {"HTTP_X_COMPANY_ID": str(company.id)}
    stock_response = client.post(
        f"/api/v1/products/{product.id}/stock-adjustment/",
        {"quantity_delta": 3, "reason": "Contagem física"},
        format="json", **headers,
    )
    assert stock_response.status_code == 201
    assert stock_response.data["balance_after"] == 11

    expense_response = client.post(
        "/api/v1/finance/",
        {"description": "Internet", "category": "Infraestrutura", "amount": "89.90"},
        format="json", **headers,
    )
    assert expense_response.status_code == 201
    assert expense_response.data["kind"] == "expense"
    assert expense_response.data["amount"] == "89.90"


@pytest.mark.django_db
def test_api_rejects_manual_income_creation(erp_setup):
    user, company, _ = erp_setup
    client = APIClient()
    client.force_authenticate(user=user)
    response = client.post(
        "/api/v1/finance/",
        {"description": "Receita manual", "kind": "income", "amount": "10.00"},
        format="json", HTTP_X_COMPANY_ID=str(company.id),
    )
    assert response.status_code == 400
