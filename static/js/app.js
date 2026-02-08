const inputText = document.getElementById("inputText");
const charCount = document.getElementById("charCount");
const wordCount = document.getElementById("wordCount");
const analyzeBtn = document.getElementById("analyzeBtn");
const clearBtn = document.getElementById("clearBtn");
const demoBtn = document.getElementById("demoBtn");
const langSelect = document.getElementById("langSelect");
const loadingState = document.getElementById("loadingState");
const progressBar = document.getElementById("progressBar");
const errorBox = document.getElementById("errorBox");
const themeToggle = document.getElementById("themeToggle");

const mainEmoji = document.getElementById("mainEmoji");
const mainLabel = document.getElementById("mainLabel");
const mainPercent = document.getElementById("mainPercent");
const confidenceFill = document.getElementById("confidenceFill");
const confidenceValue = document.getElementById("confidenceValue");
const topList = document.getElementById("topList");
const explanationText = document.getElementById("explanationText");
const sentenceList = document.getElementById("sentenceList");
const historyList = document.getElementById("historyList");
const historyPageList = document.getElementById("historyPageList");
const copyBtn = document.getElementById("copyBtn");
const exportPngBtn = document.getElementById("exportPngBtn");

let barChart = null;
let pieChart = null;

const demoText = `Бүгінгі күн ерекше әсер қалдырды! Көптен күткен жаңалық келді, сондықтан көңіл-күйім керемет. Бірақ кейбір тұстарда алаңдаушылық та бар, себебі жоспарлар өзгеруі мүмкін.`;

function updateCounters() {
    if (!inputText) return;
    const text = inputText.value;
    charCount.textContent = `${text.length} символ`;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    wordCount.textContent = `${words} сөз`;
}

function setLoading(isLoading) {
    if (!loadingState) return;
    loadingState.classList.toggle("active", isLoading);
    progressBar.style.width = isLoading ? "80%" : "0%";
}

function showError(message) {
    if (!errorBox) return;
    if (message) {
        errorBox.textContent = message;
        errorBox.classList.add("active");
    } else {
        errorBox.textContent = "";
        errorBox.classList.remove("active");
    }
}

function createChart(ctx, type, labels, data, palette) {
    return new Chart(ctx, {
        type,
        data: {
            labels,
            datasets: [
                {
                    data,
                    backgroundColor: palette,
                    borderRadius: 8,
                },
            ],
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    display: type !== "bar",
                    labels: {
                        color: getComputedStyle(document.body).color,
                    },
                },
            },
            scales: type === "bar" ? {
                x: { ticks: { color: getComputedStyle(document.body).color } },
                y: { ticks: { color: getComputedStyle(document.body).color }, beginAtZero: true, max: 1 },
            } : {},
        },
    });
}

function updateCharts(labels, values) {
    const palette = ["#6366f1", "#22c55e", "#f97316", "#ef4444", "#eab308", "#94a3b8"];
    const barCtx = document.getElementById("barChart");
    const pieCtx = document.getElementById("pieChart");
    if (!barCtx || !pieCtx) return;
    if (barChart) barChart.destroy();
    if (pieChart) pieChart.destroy();
    barChart = createChart(barCtx, "bar", labels, values, palette);
    pieChart = createChart(pieCtx, "doughnut", labels, values, palette);
}

function renderTopList(probabilities) {
    if (!topList) return;
    topList.innerHTML = "";
    probabilities.slice(0, 5).forEach((item) => {
        const li = document.createElement("li");
        li.innerHTML = `<span>${item.emoji} ${item.label_display}</span><strong>${Math.round(item.value * 100)}%</strong>`;
        topList.appendChild(li);
    });
}

function renderSentences(sentences, mainLabelKey) {
    if (!sentenceList) return;
    sentenceList.innerHTML = "";
    sentences.forEach((item) => {
        const div = document.createElement("div");
        div.className = "sentence-item";
        if (item.label === mainLabelKey) {
            div.classList.add("highlight");
        }
        div.innerHTML = `<strong>${item.emoji} ${item.label_display}</strong><p>${item.sentence}</p>`;
        sentenceList.appendChild(div);
    });
}

function saveHistory(entry) {
    const stored = JSON.parse(localStorage.getItem("emotionHistory") || "[]");
    stored.unshift(entry);
    const trimmed = stored.slice(0, 20);
    localStorage.setItem("emotionHistory", JSON.stringify(trimmed));
}

function renderHistory(target) {
    if (!target) return;
    const stored = JSON.parse(localStorage.getItem("emotionHistory") || "[]");
    target.innerHTML = "";
    stored.forEach((item) => {
        const div = document.createElement("div");
        div.className = "history-item";
        div.innerHTML = `
            <strong>${item.emoji} ${item.label_display} · ${item.confidence}%</strong>
            <span>${item.date}</span>
            <p>${item.preview}</p>
        `;
        target.appendChild(div);
    });
}

function formatDate(isoString) {
    const date = new Date(isoString);
    return date.toLocaleString("ru-RU", { dateStyle: "medium", timeStyle: "short" });
}

async function analyzeText() {
    if (!inputText) return;
    showError("");
    setLoading(true);
    const payload = {
        text: inputText.value,
        lang: langSelect ? langSelect.value : "auto",
    };
    try {
        const response = await fetch("/api/predict/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || "Қате орын алды");
        }
        mainEmoji.textContent = data.emoji;
        mainLabel.textContent = data.label_display;
        mainPercent.textContent = `${Math.round(data.confidence * 100)}%`;
        confidenceFill.style.width = `${Math.round(data.confidence * 100)}%`;
        confidenceValue.textContent = `${Math.round(data.confidence * 100)}%`;
        const sorted = [...data.probabilities].sort((a, b) => b.value - a.value);
        renderTopList(sorted);
        updateCharts(sorted.map((item) => item.label_display), sorted.map((item) => item.value));
        explanationText.textContent = data.explanation;
        renderSentences(data.sentence_results, data.label);
        saveHistory({
            emoji: data.emoji,
            label_display: data.label_display,
            confidence: Math.round(data.confidence * 100),
            date: formatDate(data.timestamp),
            preview: inputText.value.slice(0, 120) + (inputText.value.length > 120 ? "..." : ""),
        });
        renderHistory(historyList);
    } catch (error) {
        showError(error.message);
    } finally {
        setLoading(false);
        progressBar.style.width = "100%";
        setTimeout(() => {
            progressBar.style.width = "0%";
        }, 600);
    }
}

function setupTheme() {
    if (!themeToggle) return;
    const stored = localStorage.getItem("theme") || "light";
    document.documentElement.setAttribute("data-theme", stored);
    themeToggle.textContent = stored === "dark" ? "☀️" : "🌙";
    themeToggle.addEventListener("click", () => {
        const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", next);
        localStorage.setItem("theme", next);
        themeToggle.textContent = next === "dark" ? "☀️" : "🌙";
    });
}

if (inputText) {
    inputText.addEventListener("input", updateCounters);
    updateCounters();
}

if (analyzeBtn) {
    analyzeBtn.addEventListener("click", analyzeText);
}

if (clearBtn) {
    clearBtn.addEventListener("click", () => {
        inputText.value = "";
        updateCounters();
        showError("");
    });
}

if (demoBtn) {
    demoBtn.addEventListener("click", () => {
        inputText.value = demoText;
        updateCounters();
    });
}

if (copyBtn) {
    copyBtn.addEventListener("click", () => {
        const text = `${mainLabel.textContent} (${mainPercent.textContent})`;
        navigator.clipboard.writeText(text).then(() => {
            copyBtn.textContent = "Көшірілді";
            setTimeout(() => {
                copyBtn.textContent = "Көшіру";
            }, 1500);
        });
    });
}

if (exportPngBtn) {
    exportPngBtn.addEventListener("click", () => {
        if (!barChart) return;
        const link = document.createElement("a");
        link.href = barChart.toBase64Image();
        link.download = "emotion-chart.png";
        link.click();
    });
}

document.querySelectorAll("[data-feedback]").forEach((button) => {
    button.addEventListener("click", () => {
        const feedbackNote = document.getElementById("feedbackNote");
        if (feedbackNote) {
            feedbackNote.textContent = "Рақмет! Кері байланыс қабылданды.";
        }
    });
});

renderHistory(historyList);
renderHistory(historyPageList);
setupTheme();
