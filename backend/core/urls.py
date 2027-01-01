from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import HealthView, ProductViewSet, CustomerViewSet, SaleViewSet, FinancialEntryViewSet

router = DefaultRouter()
router.register("products", ProductViewSet, basename="product")
router.register("customers", CustomerViewSet, basename="customer")
router.register("sales", SaleViewSet, basename="sale")
router.register("finance", FinancialEntryViewSet, basename="finance")

urlpatterns = [
    path("health/", HealthView.as_view(), name="health"),
    path("", include(router.urls)),
]
