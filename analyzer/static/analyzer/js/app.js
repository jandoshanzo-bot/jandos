const textInput = document.getElementById("textInput");
const charCount = document.getElementById("charCount");
const wordCount = document.getElementById("wordCount");
const analyzeBtn = document.getElementById("analyzeBtn");
const clearBtn = document.getElementById("clearBtn");
const demoBtn = document.getElementById("demoBtn");
const langSelect = document.getElementById("lang");
const loading = document.getElementById("loading");
const progressBar = document.getElementById("progressBar");
const errorBox = document.getElementById("errorBox");
const primaryEmoji = document.getElementById("primaryEmoji");
const primaryLabel = document.getElementById("primaryLabel");
const primaryPercent = document.getElementById("primaryPercent");
const confidenceFill = document.getElementById("confidenceFill");
const top5 = document.getElementById("top5");
const timestamp = document.getElementById("timestamp");
const sentenceList = document.getElementById("sentenceList");
const copyBtn = document.getElementById("copyBtn");
const exportBtn = document.getElementById("exportBtn");
const feedbackYes = document.getElementById("feedbackYes");
const feedbackNo = document.getElementById("feedbackNo");
const feedbackNote = document.getElementById("feedbackNote");
const themeToggle = document.getElementById("themeToggle");

let barChart;
let pieChart;

const demoText = `Бүгін көңіл-күйім ерекше көтеріңкі. Соңғы жобамыз сәтті аяқталып, команда қуанышты.
Бірақ кейбір сәттерде жауапкершілік деңгейі жоғары болғандықтан, аздап қобалжу сезілді.
Дегенмен жалпы әсерім өте жақсы, болашаққа сенім мол.`;

const updateCounts = () => {
    if (!textInput) return;
    const text = textInput.value.trim();
    charCount.textContent = text.length;
    const words = text ? text.split(/\s+/).filter(Boolean) : [];
    wordCount.textContent = words.length;
};

const setLoading = (state) => {
    if (!loading) return;
    loading.hidden = !state;
    progressBar.style.width = state ? "70%" : "0%";
    if (!state) {
        setTimeout(() => {
            progressBar.style.width = "0%";
        }, 300);
    }
};

const setError = (message) => {
    if (!errorBox) return;
    if (message) {
        errorBox.textContent = message;
        errorBox.hidden = false;
    } else {
        errorBox.hidden = true;
    }
};

const renderTop5 = (top5Data) => {
    if (!top5) return;
    top5.innerHTML = "";
    top5Data.forEach(([emotion, value]) => {
        const item = document.createElement("div");
        item.className = "top5-item";
        const label = window.EMOTION_META?.[emotion]?.label || emotion;
        item.innerHTML = `<span>${label}</span><strong>${Math.round(value * 100)}%</strong>`;
        top5.appendChild(item);
    });
};

const renderCharts = (probabilities) => {
    const labels = Object.keys(probabilities).map((key) => window.EMOTION_META?.[key]?.label || key);
    const values = Object.values(probabilities).map((val) => Math.round(val * 100));

    if (barChart) barChart.destroy();
    if (pieChart) pieChart.destroy();

    const barCtx = document.getElementById("barChart");
    const pieCtx = document.getElementById("pieChart");

    barChart = new Chart(barCtx, {
        type: "bar",
        data: {
            labels,
            datasets: [{
                label: "%",
                data: values,
                backgroundColor: "rgba(91, 107, 255, 0.6)",
                borderRadius: 12,
            }],
        },
        options: {
            responsive: true,
            plugins: {
                legend: { display: false },
            },
            scales: {
                y: { beginAtZero: true, max: 100 },
            },
        },
    });

    pieChart = new Chart(pieCtx, {
        type: "doughnut",
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: [
                    "#5b6bff",
                    "#ff8f6b",
                    "#ff5c5c",
                    "#ffd166",
                    "#8ecae6",
                    "#cdb4db",
                    "#9aa0a6",
                ],
            }],
        },
        options: {
            plugins: {
                legend: { position: "bottom" },
            },
        },
    });
};

const renderSentences = (sentenceResults, primaryLabel) => {
    if (!sentenceList) return;
    sentenceList.innerHTML = "";
    if (!sentenceResults.length) {
        sentenceList.innerHTML = `<p class="muted">Сөйлемдер табылмады.</p>`;
        return;
    }
    sentenceResults.forEach((item) => {
        const wrapper = document.createElement("div");
        wrapper.className = "sentence-item";
        if (item.label === primaryLabel) {
            wrapper.classList.add("highlight");
        }
        const label = window.EMOTION_META?.[item.label]?.label || item.label;
        wrapper.innerHTML = `<strong>${label}</strong> · ${Math.round(item.confidence * 100)}%<p>${item.sentence}</p>`;
        sentenceList.appendChild(wrapper);
    });
};

const handleAnalyze = async () => {
    setError("");
    const text = textInput.value.trim();
    if (!text) {
        setError("Мәтін енгізіңіз.");
        return;
    }
    setLoading(true);
    try {
        const response = await fetch("/api/predict/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                text,
                lang: langSelect.value,
            }),
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || "Сервер қатесі.");
        }
        const meta = data.label_meta || {};
        primaryEmoji.textContent = meta.emoji || "✨";
        primaryLabel.textContent = meta.label || data.label;
        primaryPercent.textContent = `${Math.round(data.confidence * 100)}%`;
        confidenceFill.style.width = `${Math.round(data.confidence * 100)}%`;
        timestamp.textContent = data.timestamp || "Жаңа талдау";
        renderTop5(data.top5);
        renderCharts(data.probabilities);
        renderSentences(data.sentence_results, data.label);
    } catch (error) {
        setError(error.message);
    } finally {
        setLoading(false);
    }
};

const handleClear = () => {
    textInput.value = "";
    updateCounts();
    setError("");
};

const handleCopy = async () => {
    const summary = `${primaryLabel.textContent} — ${primaryPercent.textContent}`;
    try {
        await navigator.clipboard.writeText(summary);
        feedbackNote.textContent = "Көшірілді!";
    } catch (error) {
        feedbackNote.textContent = "Көшіру мүмкін емес.";
    }
};

const handleExport = async () => {
    const resultCard = document.getElementById("resultCard");
    if (!resultCard) return;
    const canvas = await html2canvas(resultCard, { backgroundColor: null, scale: 2 });
    const link = document.createElement("a");
    link.download = "emotion-result.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
};

const handleFeedback = (isPositive) => {
    feedbackNote.textContent = isPositive ? "Рақмет!" : "Фидбек қабылданды.";
};

const initTheme = () => {
    const saved = localStorage.getItem("theme") || "light";
    document.documentElement.dataset.theme = saved;
};

const toggleTheme = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
};

if (textInput) {
    textInput.addEventListener("input", updateCounts);
}

if (analyzeBtn) analyzeBtn.addEventListener("click", handleAnalyze);
if (clearBtn) clearBtn.addEventListener("click", handleClear);
if (demoBtn) demoBtn.addEventListener("click", () => {
    textInput.value = demoText;
    updateCounts();
});
if (copyBtn) copyBtn.addEventListener("click", handleCopy);
if (exportBtn) exportBtn.addEventListener("click", handleExport);
if (feedbackYes) feedbackYes.addEventListener("click", () => handleFeedback(true));
if (feedbackNo) feedbackNo.addEventListener("click", () => handleFeedback(false));
if (themeToggle) themeToggle.addEventListener("click", toggleTheme);

updateCounts();
initTheme();
