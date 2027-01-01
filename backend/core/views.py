from django.db import connection
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import Product, Customer, Sale, FinancialEntry
from .permissions import HasCompanyMembership
from .serializers import ProductSerializer, CustomerSerializer, SaleSerializer, FinancialEntrySerializer
from .services import create_sale

class HealthView(APIView):
    authentication_classes = []
    permission_classes = []
    def get(self, request):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return Response({"status":"ok","database":"ok"})

class CompanyViewSetMixin:
    permission_classes = [HasCompanyMembership]
    def get_queryset(self):
        return super().get_queryset().filter(company=self.request.company)

class ProductViewSet(CompanyViewSetMixin, viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    search_fields = ["name","sku","category"]
    ordering_fields = ["name","price","stock","created_at"]
    def get_queryset(self):
        return super().get_queryset().filter(active=True)
    def perform_create(self, serializer):
        serializer.save(company=self.request.company)

class CustomerViewSet(CompanyViewSetMixin, viewsets.ModelViewSet):
    serializer_class = CustomerSerializer
    search_fields = ["name","email","document"]
    def perform_create(self, serializer):
        serializer.save(company=self.request.company)

class SaleViewSet(CompanyViewSetMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = SaleSerializer
    queryset = Sale.objects.prefetch_related("items").all()
    @action(detail=False, methods=["post"], url_path="checkout")
    def checkout(self, request):
        customer = None
        customer_id = request.data.get("customer")
        if customer_id:
            customer = Customer.objects.filter(company=request.company, id=customer_id).first()
            if customer is None:
                return Response({"customer":"Cliente inválido."}, status=status.HTTP_400_BAD_REQUEST)
        sale = create_sale(company=request.company, user=request.user, items=request.data.get("items", []),
            discount=request.data.get("discount", 0), payment_method=request.data.get("payment_method", "cash"), customer=customer)
        return Response(SaleSerializer(sale).data, status=status.HTTP_201_CREATED)

class FinancialEntryViewSet(CompanyViewSetMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = FinancialEntrySerializer
    queryset = FinancialEntry.objects.all().order_by("-occurred_on","-created_at")
