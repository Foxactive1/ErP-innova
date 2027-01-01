import uuid
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion

class Migration(migrations.Migration):
    initial = True
    dependencies = [migrations.swappable_dependency(settings.AUTH_USER_MODEL)]
    operations = [
        migrations.CreateModel(name="Company", fields=[
            ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
            ("name", models.CharField(max_length=180)), ("tax_id", models.CharField(blank=True, max_length=20)),
            ("created_at", models.DateTimeField(auto_now_add=True)),
        ]),
        migrations.CreateModel(name="Customer", fields=[
            ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
            ("name", models.CharField(max_length=180)), ("email", models.EmailField(blank=True, max_length=254)),
            ("phone", models.CharField(blank=True, max_length=30)), ("document", models.CharField(blank=True, max_length=20)),
            ("created_at", models.DateTimeField(auto_now_add=True)),
            ("company", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="customers", to="core.company")),
        ], options={"ordering":["name"]}),
        migrations.CreateModel(name="Membership", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("role", models.CharField(choices=[("owner","Proprietário"),("admin","Administrador"),("manager","Gerente"),("operator","Operador"),("finance","Financeiro")], default="operator", max_length=20)),
            ("active", models.BooleanField(default=True)),
            ("company", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="memberships", to="core.company")),
            ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="erp_memberships", to=settings.AUTH_USER_MODEL)),
        ]),
        migrations.CreateModel(name="Product", fields=[
            ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
            ("name", models.CharField(max_length=180)), ("sku", models.CharField(max_length=80)),
            ("category", models.CharField(blank=True, max_length=100)), ("price", models.DecimalField(decimal_places=2, max_digits=12)),
            ("cost", models.DecimalField(decimal_places=2, default=0, max_digits=12)), ("stock", models.PositiveIntegerField(default=0)),
            ("min_stock", models.PositiveIntegerField(default=0)), ("active", models.BooleanField(default=True)),
            ("created_at", models.DateTimeField(auto_now_add=True)), ("updated_at", models.DateTimeField(auto_now=True)),
            ("company", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="products", to="core.company")),
        ], options={"ordering":["name"]}),
        migrations.CreateModel(name="Sale", fields=[
            ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
            ("subtotal", models.DecimalField(decimal_places=2, max_digits=12)), ("discount", models.DecimalField(decimal_places=2, default=0, max_digits=12)),
            ("total", models.DecimalField(decimal_places=2, max_digits=12)), ("payment_method", models.CharField(max_length=30)),
            ("status", models.CharField(choices=[("completed","Concluída"),("cancelled","Cancelada")], default="completed", max_length=20)),
            ("created_at", models.DateTimeField(auto_now_add=True)),
            ("company", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="sales", to="core.company")),
            ("created_by", models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, to=settings.AUTH_USER_MODEL)),
            ("customer", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to="core.customer")),
        ]),
        migrations.CreateModel(name="SaleItem", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("product_name", models.CharField(max_length=180)), ("sku", models.CharField(max_length=80)),
            ("quantity", models.PositiveIntegerField()), ("unit_price", models.DecimalField(decimal_places=2, max_digits=12)),
            ("line_total", models.DecimalField(decimal_places=2, max_digits=12)),
            ("product", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to="core.product")),
            ("sale", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="items", to="core.sale")),
        ]),
        migrations.CreateModel(name="StockMovement", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("kind", models.CharField(max_length=30)), ("quantity_delta", models.IntegerField()),
            ("balance_after", models.PositiveIntegerField()), ("reference", models.CharField(blank=True, max_length=120)),
            ("created_at", models.DateTimeField(auto_now_add=True)),
            ("company", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to="core.company")),
            ("created_by", models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, to=settings.AUTH_USER_MODEL)),
            ("product", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to="core.product")),
        ]),
        migrations.CreateModel(name="FinancialEntry", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("description", models.CharField(max_length=200)), ("kind", models.CharField(choices=[("income","Entrada"),("expense","Saída")], max_length=10)),
            ("category", models.CharField(blank=True, max_length=80)), ("amount", models.DecimalField(decimal_places=2, max_digits=12)),
            ("occurred_on", models.DateField()), ("created_at", models.DateTimeField(auto_now_add=True)),
            ("company", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to="core.company")),
            ("sale", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, to="core.sale")),
        ]),
        migrations.AddConstraint(model_name="membership", constraint=models.UniqueConstraint(fields=("company","user"), name="uniq_company_user")),
        migrations.AddConstraint(model_name="product", constraint=models.UniqueConstraint(fields=("company","sku"), name="uniq_product_sku_company")),
        migrations.AddConstraint(model_name="financialentry", constraint=models.CheckConstraint(condition=models.Q(("amount__gt", 0)), name="financial_amount_positive")),
    ]
