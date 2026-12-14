from django.contrib.auth import logout

from .accounts import demo_ended
from .models import ActiveSession


class DemoExpiryMiddleware:
    """Signs a demo account out as soon as its time is up."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.user.is_authenticated and demo_ended(request.user):
            ActiveSession.objects.filter(session_key=request.session.session_key).delete()
            logout(request)
        return self.get_response(request)
