from rest_framework.permissions import BasePermission
from .models import Membership

def active_membership(user, company_id):
    if not user or not user.is_authenticated:
        return None
    return Membership.objects.filter(user=user, company_id=company_id, active=True).select_related("company").first()

class HasCompanyMembership(BasePermission):
    def has_permission(self, request, view):
        company_id = request.headers.get("X-Company-ID") or request.query_params.get("company")
        membership = active_membership(request.user, company_id) if company_id else None
        if membership:
            request.company_membership = membership
            request.company = membership.company
            return True
        return False
