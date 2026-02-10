import json
import re

from django.http import JsonResponse
from django.shortcuts import render
from django.utils.timezone import localtime
from django.views.decorators.csrf import csrf_exempt

from .models import AnalysisHistory

EMOTIONS = [
    "joy",
    "sadness",
    "anger",
    "fear",
    "surprise",
    "disgust",
    "neutral",
]

EMOTION_META = {
    "joy": {"label": "Қуаныш / Радость", "emoji": "😊"},
    "sadness": {"label": "Мұң / Грусть", "emoji": "😢"},
    "anger": {"label": "Ашу / Гнев", "emoji": "😠"},
    "fear": {"label": "Қорқыныш / Страх", "emoji": "😨"},
    "surprise": {"label": "Таңданыс / Удивление", "emoji": "😲"},
    "disgust": {"label": "Жеккөру / Отвращение", "emoji": "🤢"},
    "neutral": {"label": "Бейтарап / Нейтрально", "emoji": "😐"},
}

KEYWORDS = {
    "joy": [
        "қуаныш",
        "қуанышты",
        "бақыт",
        "шат",
        "қуантады",
        "счаст",
        "рад",
        "радость",
        "супер",
        "керемет",
        "тамаша",
        "класс",
    ],
    "sadness": [
        "қайғы",
        "мұң",
        "өкініш",
        "жыла",
        "жылау",
        "печаль",
        "грусть",
        "плох",
        "жаман",
        "қатты",
    ],
    "anger": [
        "ашу",
        "ашулы",
        "ыза",
        "ренжідім",
        "гнев",
        "злюсь",
        "бесит",
        "қатты ашулы",
    ],
    "fear": [
        "қорқу",
        "қорқыныш",
        "үрей",
        "страх",
        "опасаюсь",
        "қатты қорқам",
        "қауіп",
    ],
    "surprise": [
        "таң",
        "таңқалдым",
        "шок",
        "удив",
        "неож",
        "оу",
        "уау",
    ],
    "disgust": [
        "жеккөрем",
        "жиіркен",
        "ықылассыз",
        "отвращ",
        "мерз",
        "фу",
    ],
    "neutral": [
        "ақпарат",
        "факт",
        "мәлімет",
        "сообщаю",
        "просто",
        "нейтрал",
    ],
}

SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?…])\s+|\n+", re.MULTILINE)
WORD_RE = re.compile(r"[\w\-]+", re.UNICODE)


def normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


def split_into_chunks(words, chunk_size=512):
    for i in range(0, len(words), chunk_size):
        yield words[i : i + chunk_size]


def score_emotions(text: str):
    scores = {emotion: 0.2 for emotion in EMOTIONS}
    for emotion, keywords in KEYWORDS.items():
        for keyword in keywords:
            if keyword in text:
                scores[emotion] += 1.2
    length_bonus = min(len(text) / 800, 1.0)
    scores["neutral"] += 0.5 * length_bonus
    return scores


def aggregate_scores(scores_list):
    aggregated = {emotion: 0.0 for emotion in EMOTIONS}
    if not scores_list:
        return aggregated
    for scores in scores_list:
        for emotion in EMOTIONS:
            aggregated[emotion] += scores.get(emotion, 0.0)
    for emotion in EMOTIONS:
        aggregated[emotion] /= len(scores_list)
    return aggregated


def to_probabilities(scores):
    total = sum(scores.values())
    if total <= 0:
        return {emotion: 0 for emotion in EMOTIONS}
    return {emotion: (score / total) for emotion, score in scores.items()}


def analyze_text(text: str):
    normalized = normalize_text(text)
    words = WORD_RE.findall(normalized)
    chunk_scores = []
    for chunk in split_into_chunks(words):
        chunk_text = " ".join(chunk)
        if not chunk_text:
            continue
        chunk_scores.append(score_emotions(chunk_text))
    if not chunk_scores:
        chunk_scores = [score_emotions(normalized)]
    aggregated = aggregate_scores(chunk_scores)
    probabilities = to_probabilities(aggregated)
    label = max(probabilities, key=probabilities.get)
    confidence = probabilities[label]
    return probabilities, label, confidence


def analyze_sentences(text: str):
    sentences = [s.strip() for s in SENTENCE_SPLIT_RE.split(text) if s.strip()]
    results = []
    for sentence in sentences:
        probs, label, confidence = analyze_text(sentence)
        results.append(
            {
                "sentence": sentence,
                "label": label,
                "confidence": confidence,
                "probabilities": probs,
            }
        )
    return results


def home(request):
    return render(request, "analyzer/home.html", {"emotion_meta": EMOTION_META})


def history(request):
    entries = AnalysisHistory.objects.all()[:20]
    return render(
        request,
        "analyzer/history.html",
        {"entries": entries, "emotion_meta": EMOTION_META},
    )


def about(request):
    return render(request, "analyzer/about.html", {"emotion_meta": EMOTION_META})


@csrf_exempt
def predict(request):
    if request.method != "POST":
        return JsonResponse({"error": "Тек POST сұранысы қолдау табады."}, status=405)

    try:
        payload = json.loads(request.body.decode("utf-8")) if request.body else request.POST
    except json.JSONDecodeError:
        payload = request.POST

    text = (payload.get("text") or "").strip()
    lang = (payload.get("lang") or "AUTO").strip().upper()

    if not text:
        return JsonResponse({"error": "Мәтін енгізіңіз."}, status=400)
    if len(text) < 10:
        return JsonResponse({"error": "Мәтін тым қысқа. Кемінде 10 символ енгізіңіз."}, status=400)

    probabilities, label, confidence = analyze_text(text)
    sentence_results = analyze_sentences(text)

    sorted_probs = sorted(
        probabilities.items(), key=lambda item: item[1], reverse=True
    )

    AnalysisHistory.objects.create(
        text_excerpt=text[:280],
        primary_emotion=label,
        probabilities=probabilities,
        confidence=confidence,
        language=lang,
    )

    response = {
        "label": label,
        "label_meta": EMOTION_META[label],
        "probabilities": probabilities,
        "top5": sorted_probs[:5],
        "confidence": confidence,
        "sentence_results": sentence_results,
        "language": lang,
        "timestamp": localtime().strftime("%Y-%m-%d %H:%M"),
    }
    return JsonResponse(response)
