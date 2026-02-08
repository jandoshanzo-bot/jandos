import json
import math
import re
from datetime import datetime
from typing import Dict, List, Tuple

from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.csrf import csrf_exempt

EMOTIONS = [
    "joy",
    "sadness",
    "anger",
    "fear",
    "surprise",
    "neutral",
]

EMOTION_DISPLAY = {
    "joy": {"ru": "Радость", "kz": "Қуаныш", "emoji": "😊"},
    "sadness": {"ru": "Грусть", "kz": "Мұң", "emoji": "😢"},
    "anger": {"ru": "Ашу", "kz": "Ашу", "emoji": "😠"},
    "fear": {"ru": "Қорқыныш", "kz": "Қорқыныш", "emoji": "😨"},
    "surprise": {"ru": "Таңдану", "kz": "Таңырқай", "emoji": "😲"},
    "neutral": {"ru": "Бейтарап", "kz": "Бейтарап", "emoji": "😐"},
}

KEYWORDS = {
    "ru": {
        "joy": ["рад", "счаст", "қуаныш", "керемет", "ұнайды", "восторг", "супер", "улыб"],
        "sadness": ["грусть", "печаль", "қайғы", "жыла", "өкініш", "слез"],
        "anger": ["злой", "бесит", "ашу", "ненавиж", "ярость", "раздраж"],
        "fear": ["страх", "боюсь", "қорқ", "ужас", "тревог"],
        "surprise": ["удив", "неожидан", "таңғалды", "шок", "ого"],
    },
    "kz": {
        "joy": ["қуаныш", "шат", "керемет", "жақсы", "көңілді", "супер"],
        "sadness": ["мұң", "қайғы", "жыла", "өкініш", "көңілсіз"],
        "anger": ["ашу", "ыз", "ренжі", "жек көру", "ашул"],
        "fear": ["қорқы", "үрей", "қобал", "қорқам"],
        "surprise": ["таң", "шош", "кенет", "уау"],
    },
}

KZ_CHARS = set("әғқңөұүі")
SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?…])\s+")


def detect_language(text: str, selected: str) -> str:
    if selected in {"ru", "kz"}:
        return selected
    lower = text.lower()
    if any(char in KZ_CHARS for char in lower):
        return "kz"
    cyrillic = sum(1 for char in lower if "а" <= char <= "я" or char == "ё")
    return "ru" if cyrillic > 0 else "ru"


def normalize_scores(scores: Dict[str, float]) -> Dict[str, float]:
    total = sum(scores.values())
    if total <= 0:
        return {emotion: 1 / len(EMOTIONS) for emotion in EMOTIONS}
    return {emotion: value / total for emotion, value in scores.items()}


def score_text(text: str, lang: str) -> Dict[str, float]:
    lower = text.lower()
    scores = {emotion: 0.0 for emotion in EMOTIONS}
    scores["neutral"] = 0.6
    for emotion, words in KEYWORDS.get(lang, {}).items():
        for word in words:
            if word in lower:
                scores[emotion] += lower.count(word)
    return normalize_scores(scores)


def chunk_tokens(tokens: List[str], size: int = 512) -> List[List[str]]:
    return [tokens[i : i + size] for i in range(0, len(tokens), size)]


def aggregate_probabilities(text: str, lang: str) -> Dict[str, float]:
    tokens = text.split()
    if len(tokens) <= 512:
        return score_text(text, lang)
    chunks = chunk_tokens(tokens, 512)
    combined = {emotion: 0.0 for emotion in EMOTIONS}
    for chunk in chunks:
        chunk_text = " ".join(chunk)
        chunk_scores = score_text(chunk_text, lang)
        for emotion in EMOTIONS:
            combined[emotion] += chunk_scores[emotion]
    for emotion in combined:
        combined[emotion] /= len(chunks)
    return combined


def top_label(probabilities: Dict[str, float]) -> str:
    return max(probabilities, key=probabilities.get)


def sentence_analysis(text: str, lang: str) -> List[Dict[str, object]]:
    sentences = [sentence.strip() for sentence in SENTENCE_SPLIT_RE.split(text) if sentence.strip()]
    results = []
    for sentence in sentences:
        probs = score_text(sentence, lang)
        label = top_label(probs)
        results.append(
            {
                "sentence": sentence,
                "label": label,
                "confidence": probs[label],
                "probabilities": probs,
            }
        )
    return results


def home(request):
    return render(request, "home.html")


def history(request):
    return render(request, "history.html")


def about(request):
    return render(request, "about.html")


@csrf_exempt
def predict(request):
    if request.method != "POST":
        return JsonResponse({"error": "POST сұрауы қажет."}, status=405)
    try:
        payload = json.loads(request.body.decode("utf-8")) if request.body else request.POST
    except json.JSONDecodeError:
        return JsonResponse({"error": "JSON дұрыс емес."}, status=400)
    text = (payload.get("text") or "").strip()
    lang_choice = (payload.get("lang") or "auto").lower()
    if not text:
        return JsonResponse({"error": "Мәтін бос болмауы керек."}, status=400)
    if len(text.split()) < 3:
        return JsonResponse({"error": "Мәтін тым қысқа. Толығырақ жазыңыз."}, status=400)
    lang = detect_language(text, lang_choice)
    probabilities = aggregate_probabilities(text, lang)
    label = top_label(probabilities)
    sentence_results = sentence_analysis(text, lang)
    response = {
        "label": label,
        "label_display": EMOTION_DISPLAY[label][lang],
        "emoji": EMOTION_DISPLAY[label]["emoji"],
        "lang": lang,
        "confidence": probabilities[label],
        "probabilities": [
            {
                "label": emotion,
                "label_display": EMOTION_DISPLAY[emotion][lang],
                "emoji": EMOTION_DISPLAY[emotion]["emoji"],
                "value": probabilities[emotion],
            }
            for emotion in EMOTIONS
        ],
        "sentence_results": [
            {
                "sentence": item["sentence"],
                "label": item["label"],
                "label_display": EMOTION_DISPLAY[item["label"]][lang],
                "emoji": EMOTION_DISPLAY[item["label"]]["emoji"],
                "confidence": item["confidence"],
                "probabilities": item["probabilities"],
            }
            for item in sentence_results
        ],
        "explanation": "Бұл нәтиже мәтіндегі контекст пен сөздер негізінде есептелді.",
        "timestamp": datetime.utcnow().isoformat() + "Z",
    }
    return JsonResponse(response)
