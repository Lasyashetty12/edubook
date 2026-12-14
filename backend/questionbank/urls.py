from django.urls import path

from . import auth_views, enquiry_views, portal_views
from .views import QuestionListView, QuestionMetaView

urlpatterns = [
    path("auth/csrf/", auth_views.csrf_token),
    path("auth/login/", auth_views.login_view),
    path("auth/logout/", auth_views.logout_view),
    path("auth/me/", auth_views.me_view),
    path("auth/password/", portal_views.change_password),
    path("enquiries/", enquiry_views.create_enquiry),
    path("admin/users/", portal_views.users),
    path("admin/users/<int:pk>/", portal_views.user_detail),
    path("admin/users/<int:pk>/reset-password/", portal_views.reset_password),
    path("admin/enquiries/", portal_views.enquiries),
    path("admin/enquiries/<int:pk>/", portal_views.enquiry_detail),
    path("admin/enquiries/<int:pk>/demo/", portal_views.enquiry_demo),
    path("admin/audit/", portal_views.audit_log),
    path("questions/meta/", QuestionMetaView.as_view()),
    path("questions/", QuestionListView.as_view()),
]
