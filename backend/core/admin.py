from django.contrib import admin
from .models import Company, Membership, Product, Customer, Sale, SaleItem, StockMovement, FinancialEntry
admin.site.register([Company, Membership, Product, Customer, Sale, SaleItem, StockMovement, FinancialEntry])
