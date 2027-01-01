from django.db import connection
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import Product, Customer, Sale, FinancialEntry, StockMovement
from .permissions import HasCompanyMembership
from .serializers import (
    ProductSerializer, CustomerSerializer, SaleSerializer,
    FinancialEntrySerializer, StockAdjustmentSerializer,
)
from .services import create_sale, adjust_stock, cancel_sale


class HealthView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return Response({"status": "ok", "database": "ok"})


class CompanyViewSetMixin:
    permission_classes = [HasCompanyMembership]

    def get_queryset(self):
        return super().get_queryset().filter(company=self.request.company)


class ProductViewSet(CompanyViewSetMixin, viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    search_fields = ["name", "sku", "category"]
    ordering_fields = ["name", "price", "stock", "created_at"]

    def get_queryset(self):
        return super().get_queryset().filter(active=True)

    def perform_create(self, serializer):
        serializer.save(company=self.request.company)

    @action(detail=True, methods=["post"], url_path="stock-adjustment")
    def stock_adjustment(self, request, pk=None):
        serializer = StockAdjustmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        movement = adjust_stock(
            company=request.company, user=request.user, product_id=pk,
            quantity_delta=serializer.validated_data["quantity_delta"],
            reason=serializer.validated_data["reason"],
        )
        return Response({
            "id": movement.id,
            "product": str(movement.product_id),
            "quantity_delta": movement.quantity_delta,
            "balance_after": movement.balance_after,
            "reason": movement.reference,
            "created_at": movement.created_at,
        }, status=status.HTTP_201_CREATED)


class CustomerViewSet(CompanyViewSetMixin, viewsets.ModelViewSet):
    serializer_class = CustomerSerializer
    search_fields = ["name", "email", "document"]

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
                return Response({"customer": "Cliente inválido."}, status=status.HTTP_400_BAD_REQUEST)
        sale = create_sale(
            company=request.company, user=request.user, items=request.data.get("items", []),
            discount=request.data.get("discount", 0),
            payment_method=request.data.get("payment_method", "cash"), customer=customer,
        )
        return Response(SaleSerializer(sale).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        sale = cancel_sale(
            company=request.company, user=request.user, sale_id=pk,
            reason=str(request.data.get("reason", ""))[:80],
        )
        return Response(SaleSerializer(sale).data, status=status.HTTP_200_OK)


class FinancialEntryViewSet(
    CompanyViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = FinancialEntrySerializer
    queryset = FinancialEntry.objects.all().order_by("-occurred_on", "-created_at")

    def perform_create(self, serializer):
        serializer.save(company=self.request.company, kind=FinancialEntry.Kind.EXPENSE)
