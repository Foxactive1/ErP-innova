from rest_framework import serializers
from django.utils import timezone
from .models import Product, Customer, Sale, SaleItem, FinancialEntry


class ProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = ["id", "name", "sku", "category", "price", "cost", "stock", "min_stock", "active", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at", "stock"]


class StockAdjustmentSerializer(serializers.Serializer):
    quantity_delta = serializers.IntegerField()
    reason = serializers.CharField(max_length=120, allow_blank=False, trim_whitespace=True)


class CustomerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ["id", "name", "email", "phone", "document", "created_at"]
        read_only_fields = ["id", "created_at"]


class SaleItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = SaleItem
        fields = ["id", "product", "product_name", "sku", "quantity", "unit_price", "line_total"]
        read_only_fields = fields


class SaleSerializer(serializers.ModelSerializer):
    items = SaleItemSerializer(many=True, read_only=True)

    class Meta:
        model = Sale
        fields = ["id", "customer", "subtotal", "discount", "total", "payment_method", "status", "created_at", "items"]
        read_only_fields = fields


class FinancialEntrySerializer(serializers.ModelSerializer):
    kind = serializers.ChoiceField(choices=FinancialEntry.Kind.choices, required=False, default=FinancialEntry.Kind.EXPENSE)
    occurred_on = serializers.DateField(required=False, default=timezone.localdate)

    class Meta:
        model = FinancialEntry
        fields = ["id", "sale", "description", "kind", "category", "amount", "occurred_on", "created_at"]
        read_only_fields = ["id", "sale", "created_at"]

    def validate_kind(self, value):
        if value != FinancialEntry.Kind.EXPENSE:
            raise serializers.ValidationError("A API permite criar lançamentos de despesa; entradas são geradas pelo checkout.")
        return value

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("O valor deve ser maior que zero.")
        return value
