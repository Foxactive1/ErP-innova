from rest_framework import serializers
from .models import Product, Customer, Sale, SaleItem, StockMovement, FinancialEntry

class ProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = ["id","name","sku","category","price","cost","stock","min_stock","active","created_at","updated_at"]
        read_only_fields = ["id","created_at","updated_at","stock"]

class CustomerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ["id","name","email","phone","document","created_at"]
        read_only_fields = ["id","created_at"]

class SaleItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = SaleItem
        fields = ["id","product","product_name","sku","quantity","unit_price","line_total"]
        read_only_fields = fields

class SaleSerializer(serializers.ModelSerializer):
    items = SaleItemSerializer(many=True, read_only=True)
    class Meta:
        model = Sale
        fields = ["id","customer","subtotal","discount","total","payment_method","status","created_at","items"]
        read_only_fields = fields

class FinancialEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = FinancialEntry
        fields = ["id","sale","description","kind","category","amount","occurred_on","created_at"]
        read_only_fields = ["id","created_at"]
