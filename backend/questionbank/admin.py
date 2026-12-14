from django.contrib import admin

from .models import Enquiry


@admin.register(Enquiry)
class EnquiryAdmin(admin.ModelAdmin):
    list_display = ("created_at", "institution", "name", "phone", "handled")
    list_filter = ("handled",)
    list_editable = ("handled",)
    search_fields = ("institution", "name", "phone")
    readonly_fields = ("created_at",)
