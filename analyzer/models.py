from django.db import models


class AnalysisHistory(models.Model):
    text_excerpt = models.CharField(max_length=280)
    primary_emotion = models.CharField(max_length=64)
    probabilities = models.JSONField()
    confidence = models.FloatField()
    language = models.CharField(max_length=16)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.primary_emotion} ({self.created_at:%Y-%m-%d %H:%M})"
