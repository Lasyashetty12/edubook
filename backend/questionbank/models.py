from django.conf import settings
from django.db import models


class Enquiry(models.Model):
    """A demo or contact request sent from the landing page."""
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    institution = models.CharField(max_length=200)
    message = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    handled = models.BooleanField(default=False)
    # The demo login made for this enquiry, if any.
    demo_user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "enquiries"

    def __str__(self):
        return f"{self.institution} — {self.name}"


class UserProfile(models.Model):
    """Account settings that Django's user table doesn't hold."""
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    # Devices that may be signed in at once; 0 means no limit.
    login_limit = models.PositiveSmallIntegerField(default=1)
    # Set for demo accounts only: limited access that stops at this time.
    demo_expires = models.DateTimeField(null=True, blank=True)


class ActiveSession(models.Model):
    """One signed-in device, so the login limit can be applied."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    session_key = models.CharField(max_length=40, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)


class AuditLog(models.Model):
    """Who did what, and when. Rows are only ever added."""
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    actor_name = models.CharField(max_length=150, blank=True)  # kept if the account is deleted
    action = models.CharField(max_length=40)
    target = models.CharField(max_length=150, blank=True)
    detail = models.CharField(max_length=300, blank=True)
    ip = models.GenericIPAddressField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
