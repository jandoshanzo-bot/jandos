from django.urls import path
from analyzer import views

urlpatterns = [
    path("", views.home, name="home"),
    path("history/", views.history, name="history"),
    path("about/", views.about, name="about"),
    path("api/predict/", views.predict, name="predict"),
]
