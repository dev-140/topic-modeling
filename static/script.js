// Update date and time
function updateDateTime() {
  const now = new Date();
  const options = {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  };
  document.getElementById("currentDateTime").textContent =
    now.toLocaleDateString("en-US", options);
}

setInterval(updateDateTime, 1000);
updateDateTime();

// Character count
const feedbackText = document.getElementById("feedbackText");
if (feedbackText) {
  feedbackText.addEventListener("input", function () {
    document.getElementById("charCount").textContent = this.value.length;
  });
}

// Section navigation
function showSection(sectionName) {
  // Hide all sections
  document.querySelectorAll(".content-section").forEach((section) => {
    section.classList.remove("active");
  });

  // Remove active class from all nav items
  document.querySelectorAll(".nav-item").forEach((item) => {
    item.classList.remove("active");
  });

  // Show selected section
  document.getElementById(sectionName + "-section").classList.add("active");

  // Add active class to clicked nav item
  event.target.closest(".nav-item").classList.add("active");

  // Clear any alerts
  document
    .querySelectorAll(".alert")
    .forEach((alert) => alert.classList.add("hidden"));
}

// Single feedback analysis
async function analyzeFeedback() {
  const text = document.getElementById("feedbackText").value;
  const resultsDiv = document.getElementById("results");
  const errorDiv = document.getElementById("error");
  const analyzeBtn = document.getElementById("analyzeBtn");

  // Hide previous results
  resultsDiv.classList.add("hidden");
  errorDiv.classList.add("hidden");

  if (!text.trim()) {
    errorDiv.textContent = "Please enter some feedback text to analyze";
    errorDiv.classList.remove("hidden");
    return;
  }

  // Disable button during analysis
  analyzeBtn.disabled = true;
  analyzeBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Analyzing...';

  try {
    const response = await fetch("/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: text }),
    });

    const data = await response.json();

    if (response.ok) {
      // Display results
      document.getElementById("topic").textContent = data.topic;
      document.getElementById("sentiment").textContent = data.sentiment;
      document.getElementById("polarity").textContent = data.polarity;

      // Style topic badge
      const topicEl = document.getElementById("topic");
      topicEl.className = "result-badge";
      topicEl.style.background = "#2563eb";
      topicEl.style.color = "white";

      // Style sentiment badge
      const sentimentEl = document.getElementById("sentiment");
      sentimentEl.className = "result-badge";
      if (data.sentiment === "Positive") {
        sentimentEl.style.background = "#10b981";
        sentimentEl.style.color = "white";
      } else if (data.sentiment === "Negative") {
        sentimentEl.style.background = "#ef4444";
        sentimentEl.style.color = "white";
      } else {
        sentimentEl.style.background = "#6b7280";
        sentimentEl.style.color = "white";
      }

      // Update polarity bar
      const polarityFill = document.getElementById("polarityFill");
      const percentage = ((data.polarity + 1) / 2) * 100; // Convert -1 to 1 range to 0-100%
      polarityFill.style.width = percentage + "%";

      if (data.polarity < -0.3) {
        polarityFill.style.background = "#ef4444";
      } else if (data.polarity > 0.3) {
        polarityFill.style.background = "#10b981";
      } else {
        polarityFill.style.background = "#6b7280";
      }

      resultsDiv.classList.remove("hidden");
    } else {
      errorDiv.textContent = data.error || "An error occurred during analysis";
      errorDiv.classList.remove("hidden");
    }
  } catch (error) {
    errorDiv.textContent =
      "Failed to analyze feedback. Please check your connection and try again.";
    errorDiv.classList.remove("hidden");
  } finally {
    // Re-enable button
    analyzeBtn.disabled = false;
    analyzeBtn.innerHTML = '<i class="fas fa-search"></i> Analyze Feedback';
  }
}

// Allow Enter key to submit (Ctrl+Enter for single analysis)
if (feedbackText) {
  feedbackText.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.ctrlKey) {
      e.preventDefault();
      analyzeFeedback();
    }
  });
}

// File upload handling
const uploadArea = document.getElementById("uploadArea");
const fileInput = document.getElementById("fileInput");
const fileName = document.getElementById("fileName");
const uploadBtn = document.getElementById("uploadBtn");

if (uploadArea && fileInput) {
  uploadArea.addEventListener("dragover", (e) => {
    e.preventDefault();
    uploadArea.classList.add("dragover");
  });

  uploadArea.addEventListener("dragleave", () => {
    uploadArea.classList.remove("dragover");
  });

  uploadArea.addEventListener("drop", (e) => {
    e.preventDefault();
    uploadArea.classList.remove("dragover");
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      fileInput.files = files;
      handleFileSelect();
    }
  });

  fileInput.addEventListener("change", handleFileSelect);
}

function handleFileSelect() {
  const file = fileInput.files[0];
  if (file) {
    document.getElementById("fileNameText").textContent = file.name;
    fileName.classList.remove("hidden");
    uploadBtn.classList.remove("hidden");
  }
}

function clearFile() {
  fileInput.value = "";
  fileName.classList.add("hidden");
  uploadBtn.classList.add("hidden");
}

async function uploadFile() {
  const file = fileInput.files[0];
  const bulkError = document.getElementById("bulkError");
  const bulkResults = document.getElementById("bulkResults");
  const uploadBtn = document.getElementById("uploadBtn");

  if (!file) {
    bulkError.textContent = "Please select a file to analyze";
    bulkError.classList.remove("hidden");
    return;
  }

  bulkError.classList.add("hidden");
  bulkResults.classList.add("hidden");

  uploadBtn.disabled = true;
  uploadBtn.innerHTML =
    '<i class="fas fa-spinner fa-spin"></i> Processing... This may take a moment';

  const formData = new FormData();
  formData.append("file", file);

  try {
    const response = await fetch("/bulk-analyze", {
      method: "POST",
      body: formData,
    });

    const data = await response.json();

    if (response.ok && data.success) {
      displayBulkResults(data);
      updateDashboard(data.stats);
      generateInsights(data);
    } else {
      bulkError.textContent = data.error || "An error occurred during analysis";
      bulkError.classList.remove("hidden");
    }
  } catch (error) {
    bulkError.textContent =
      "Failed to process file. Please check your connection and try again.";
    bulkError.classList.remove("hidden");
  } finally {
    uploadBtn.disabled = false;
    uploadBtn.innerHTML = '<i class="fas fa-upload"></i> Analyze File';
  }
}

function displayBulkResults(data) {
  const bulkResults = document.getElementById("bulkResults");

  // Update statistics
  document.getElementById("totalFeedbacks").textContent =
    data.stats.total_feedbacks;
  document.getElementById("positiveCount").textContent =
    data.stats.sentiment_counts.Positive || 0;
  document.getElementById("negativeCount").textContent =
    data.stats.sentiment_counts.Negative || 0;
  document.getElementById("neutralCount").textContent =
    data.stats.sentiment_counts.Neutral || 0;

  document.getElementById("positivePct").textContent =
    data.stats.positive_percentage + "%";
  document.getElementById("negativePct").textContent =
    data.stats.negative_percentage + "%";
  document.getElementById("neutralPct").textContent =
    data.stats.neutral_percentage + "%";

  document.getElementById("avgPolarity").textContent = data.stats.avg_polarity;
  document.getElementById("mostPositiveTopic").textContent =
    data.stats.most_positive_topic;
  document.getElementById("mostNegativeTopic").textContent =
    data.stats.most_negative_topic;

  // Display charts and make them clickable
  const charts = {
    sentimentPie: {
      src: data.charts.sentiment_pie,
      title: "Sentiment Distribution",
    },
    topicBar: { src: data.charts.topic_bar, title: "Feedback by Topic" },
    negativePercentage: {
      src: data.charts.negative_percentage,
      title: "Negative Feedback Rate",
    },
    sentimentByTopic: {
      src: data.charts.sentiment_by_topic,
      title: "Sentiment Across Topics",
    },
    polarityHistogram: {
      src: data.charts.polarity_histogram,
      title: "Polarity Distribution",
    },
    avgPolarityChart: {
      src: data.charts.avg_polarity,
      title: "Average Polarity by Topic",
    },
  };

  Object.entries(charts).forEach(([id, data]) => {
    const img = document.getElementById(id);
    img.src = "data:image/png;base64," + data.src;
    img.style.cursor = "pointer";
    img.onclick = () => openChartModal(img.src, data.title);
  });

  // Display top positive feedbacks
  const topPositiveDiv = document.getElementById("topPositive");
  topPositiveDiv.innerHTML = "";
  data.top_positive.forEach((item, index) => {
    const feedbackEl = document.createElement("div");
    feedbackEl.className = "feedback-item positive";
    feedbackEl.innerHTML = `
      <p class="feedback-text">${item.feedback}</p>
      <div class="feedback-meta">
        <span class="topic-badge">${item.topic}</span>
        <span class="polarity-score">Polarity: +${item.polarity.toFixed(
          2
        )}</span>
      </div>
    `;
    topPositiveDiv.appendChild(feedbackEl);
  });

  // Display top negative feedbacks
  const topNegativeDiv = document.getElementById("topNegative");
  topNegativeDiv.innerHTML = "";
  data.top_negative.forEach((item, index) => {
    const feedbackEl = document.createElement("div");
    feedbackEl.className = "feedback-item negative";
    feedbackEl.innerHTML = `
      <p class="feedback-text">${item.feedback}</p>
      <div class="feedback-meta">
        <span class="topic-badge">${item.topic}</span>
        <span class="polarity-score">Polarity: ${item.polarity.toFixed(
          2
        )}</span>
      </div>
    `;
    topNegativeDiv.appendChild(feedbackEl);
  });

  // Display sample feedbacks
  const sampleList = document.getElementById("sampleFeedbacks");
  sampleList.innerHTML = "";

  data.sample_feedbacks.forEach((feedback, index) => {
    const item = document.createElement("div");
    item.className = "sample-item";
    item.innerHTML = `
      <div class="sample-number">${index + 1}</div>
      <div class="sample-content">
        <p class="sample-text">${feedback.feedback}</p>
        <div class="sample-meta">
          <span class="topic-badge">${feedback.topic}</span>
          <span class="sentiment-badge ${feedback.sentiment.toLowerCase()}">${
            feedback.sentiment
          }</span>
          <span class="polarity-score">Polarity: ${feedback.polarity}</span>
        </div>
      </div>
    `;
    sampleList.appendChild(item);
  });

  bulkResults.classList.remove("hidden");

  // Scroll to results
  bulkResults.scrollIntoView({ behavior: "smooth", block: "start" });
}

function updateDashboard(stats) {
  const quickStats = document.getElementById("quickStats");
  quickStats.style.display = "grid";

  document.getElementById("dashTotal").textContent = stats.total_feedbacks;
  document.getElementById("dashPositive").textContent =
    stats.sentiment_counts.Positive || 0;
  document.getElementById("dashNegative").textContent =
    stats.sentiment_counts.Negative || 0;
  document.getElementById("dashNeutral").textContent =
    stats.sentiment_counts.Neutral || 0;

  document.getElementById("dashPositivePct").textContent =
    stats.positive_percentage + "%";
  document.getElementById("dashNegativePct").textContent =
    stats.negative_percentage + "%";
  document.getElementById("dashNeutralPct").textContent =
    stats.neutral_percentage + "%";
}

// Chart Modal Functions
function openChartModal(imageSrc, title) {
  const modal = document.getElementById("chartModal");
  const modalImg = document.getElementById("modalChartImage");
  const modalTitle = document.getElementById("modalChartTitle");

  modalImg.src = imageSrc;
  modalTitle.textContent = title;
  modal.style.display = "flex";
  document.body.style.overflow = "hidden";
}

function closeChartModal() {
  const modal = document.getElementById("chartModal");
  modal.style.display = "none";
  document.body.style.overflow = "auto";
}

// Close modal when clicking outside the image
window.onclick = function (event) {
  const modal = document.getElementById("chartModal");
  if (event.target === modal) {
    closeChartModal();
  }
};

// Close modal with Escape key
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape") {
    closeChartModal();
  }
});

// Download chart function
function downloadChart() {
  const modalImg = document.getElementById("modalChartImage");
  const modalTitle = document.getElementById("modalChartTitle");

  // Create a temporary link element
  const link = document.createElement("a");
  link.href = modalImg.src;
  link.download = modalTitle.textContent.replace(/\s+/g, "_") + ".png";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function generateInsights(data) {
  const insightsContent = document.getElementById("insightsContent");
  const stats = data.stats;

  let insights = [];

  // Generate insights based on data
  if (stats.negative_percentage > 30) {
    insights.push({
      type: "warning",
      icon: "fa-exclamation-triangle",
      title: "High Negative Feedback Rate",
      description: `${stats.negative_percentage}% of feedback is negative. Immediate attention required to address student concerns.`,
      action: `Review negative feedback in the ${stats.most_negative_topic} category.`,
    });
  } else if (stats.positive_percentage > 70) {
    insights.push({
      type: "success",
      icon: "fa-check-circle",
      title: "Excellent Overall Satisfaction",
      description: `${stats.positive_percentage}% of feedback is positive. Students are highly satisfied with the current system.`,
      action: `Continue maintaining high standards in ${stats.most_positive_topic}.`,
    });
  }

  if (stats.avg_polarity < 0) {
    insights.push({
      type: "warning",
      icon: "fa-chart-line",
      title: "Negative Sentiment Trend",
      description: `Average polarity is ${stats.avg_polarity}, indicating overall negative sentiment.`,
      action: `Focus improvement efforts on ${stats.most_negative_topic}.`,
    });
  }

  // Topic-specific insights
  Object.entries(stats.topic_counts).forEach(([topic, count]) => {
    const percentage = ((count / stats.total_feedbacks) * 100).toFixed(1);
    if (percentage > 25) {
      insights.push({
        type: "info",
        icon: "fa-info-circle",
        title: `High Volume: ${topic}`,
        description: `${percentage}% of feedback is about ${topic}. This is a major focus area for students.`,
        action: "Prioritize improvements in this category.",
      });
    }
  });

  // Display insights
  if (insights.length > 0) {
    insightsContent.innerHTML = '<div class="insights-grid"></div>';
    const grid = insightsContent.querySelector(".insights-grid");
    grid.style.display = "grid";
    grid.style.gap = "25px";

    insights.forEach((insight) => {
      const card = document.createElement("div");
      card.className = `insight-card ${insight.type}`;
      card.style.cssText = `
        background: var(--card-bg);
        border-radius: 12px;
        padding: 25px;
        box-shadow: var(--shadow-md);
      `;

      if (insight.type === "warning") card.style.borderLeftColor = "#f59e0b";
      if (insight.type === "success") card.style.borderLeftColor = "#10b981";
      if (insight.type === "info") card.style.borderLeftColor = "#2563eb";

      card.innerHTML = `
        <div style="display: flex; align-items: flex-start; gap: 20px;">
          <div style="width: 50px; height: 50px; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; background: rgba(0,0,0,0.05);">
            <i class="fas ${insight.icon}"></i>
          </div>
          <div style="flex: 1;">
            <h4 style="font-size: 1.2rem; font-weight: 700; margin-bottom: 10px; color: var(--text-primary);">${insight.title}</h4>
            <p style="color: var(--text-secondary); margin-bottom: 15px; line-height: 1.6;">${insight.description}</p>
            <p style="font-weight: 600; color: var(--primary-color); font-size: 0.95rem;">
              <i class="fas fa-lightbulb"></i> ${insight.action}
            </p>
          </div>
        </div>
      `;
      grid.appendChild(card);
    });
  }
}
