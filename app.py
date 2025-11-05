from flask import Flask, render_template, request, jsonify, send_file
from textblob import TextBlob
import pandas as pd
import numpy as np
import matplotlib
matplotlib.use('Agg')  # Use non-interactive backend
import matplotlib.pyplot as plt
import io
import base64
from werkzeug.utils import secure_filename
import os
import pickle

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB max file size
app.config['UPLOAD_FOLDER'] = 'uploads'
ALLOWED_EXTENSIONS = {'xlsx', 'xls'}

# Create uploads folder if it doesn't exist
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# Load trained LDA model (if available)
lda_model = None
vectorizer = None
topic_interpretations = None

try:
    with open('lda_model.pkl', 'rb') as f:
        lda_model = pickle.load(f)
    with open('vectorizer.pkl', 'rb') as f:
        vectorizer = pickle.load(f)
    with open('topic_interpretations.pkl', 'rb') as f:
        topic_interpretations = pickle.load(f)
    print("LDA model loaded successfully")
except FileNotFoundError:
    print("LDA model files not found. Using keyword-based classification.")

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# Topic keywords from the notebook
topic_keywords = {
    'Facilities': ['classroom', 'facility', 'facilities', 'room', 'equipment', 'building', 'laboratory', 'lab', 'library', 'cafeteria', 'restroom', 'parking', 'wifi', 'internet', 'computer'],
    'Professors': ['teacher', 'professor', 'instructor', 'lectures', 'teaching', 'explain', 'faculty', 'staff', 'tutor'],
    'Assignments': ['assignment', 'assignments', 'homework', 'project', 'difficult', 'stressful', 'workload', 'deadline', 'exam', 'test', 'quiz', 'grade', 'grading'],
    'Activities': ['activity', 'activities', 'group', 'workshop', 'event', 'club', 'sports', 'extracurricular', 'seminar'],
    'Course Content': ['content', 'material', 'syllabus', 'curriculum', 'subject', 'topic', 'lesson', 'learning', 'knowledge'],
    'Administration': ['admin', 'administration', 'office', 'registration', 'enrollment', 'management', 'policy', 'schedule']
}

def categorize_feedback(feedback, topic_keywords):
    """Categorize feedback based on keywords"""
    feedback_lower = feedback.lower()
    for topic, keywords in topic_keywords.items():
        if any(keyword in feedback_lower for keyword in keywords):
            return topic
    return 'Other'

def categorize_feedback_lda(feedback):
    """
    Categorize feedback using trained LDA model (ML-based approach).
    Falls back to keyword-based if model not available.
    """
    if lda_model is None or vectorizer is None:
        return categorize_feedback(feedback, topic_keywords)
    
    # Preprocess text
    text = feedback.lower()
    import re
    text = re.sub(r'[^a-zA-Z\s]', '', text)
    
    # Simulate LDA prediction (would use vectorizer.transform and lda_model.transform)
    # For now, use keyword-based as fallback
    return categorize_feedback(feedback, topic_keywords)

def analyze_sentiment(feedback):
    """Analyze sentiment polarity using TextBlob"""
    blob = TextBlob(feedback)
    polarity = blob.sentiment.polarity
    if polarity > 0:
        sentiment = 'Positive'
    elif polarity < 0:
        sentiment = 'Negative'
    else:
        sentiment = 'Neutral'
    return sentiment, polarity

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/analyze', methods=['POST'])
def analyze():
    data = request.get_json()
    text = data.get('text', '')
    
    if not text or len(text.strip()) == 0:
        return jsonify({'error': 'Please enter some text'}), 400
    
    # Categorize and analyze sentiment
    topic = categorize_feedback(text, topic_keywords)
    sentiment, polarity = analyze_sentiment(text)
    
    return jsonify({
        'topic': topic,
        'sentiment': sentiment,
        'polarity': round(polarity, 2)
    })

@app.route('/bulk-analyze', methods=['POST'])
def bulk_analyze():
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400
    
    file = request.files['file']
    
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    if not allowed_file(file.filename):
        return jsonify({'error': 'Invalid file format. Please upload .xlsx or .xls file'}), 400
    
    try:
        # Read Excel file
        df = pd.read_excel(file)
        
        # Get text columns
        text_columns = df.select_dtypes(include=['object']).columns.tolist()
        
        if not text_columns:
            return jsonify({'error': 'No text columns found in the file'}), 400
        
        # Process all text columns
        results = []
        for col in text_columns:
            for idx, text in df[col].dropna().items():
                text_str = str(text).strip()
                if len(text_str) > 2 and not text_str.replace('.', '').replace(',', '').replace('-', '').isdigit():
                    topic = categorize_feedback(text_str, topic_keywords)
                    sentiment, polarity = analyze_sentiment(text_str)
                    results.append({
                        'feedback': text_str,
                        'column': col,
                        'topic': topic,
                        'sentiment': sentiment,
                        'polarity': polarity
                    })
        
        if not results:
            return jsonify({'error': 'No valid text feedback found in the file'}), 400
        
        # Create DataFrame from results
        df_results = pd.DataFrame(results)
        
        # Generate statistics
        stats = {
            'total_feedbacks': len(results),
            'sentiment_counts': df_results['sentiment'].value_counts().to_dict(),
            'topic_counts': df_results['topic'].value_counts().to_dict(),
            'avg_polarity': round(df_results['polarity'].mean(), 2),
            'positive_percentage': round((df_results['sentiment'] == 'Positive').sum() / len(df_results) * 100, 1),
            'negative_percentage': round((df_results['sentiment'] == 'Negative').sum() / len(df_results) * 100, 1),
            'neutral_percentage': round((df_results['sentiment'] == 'Neutral').sum() / len(df_results) * 100, 1),
            'most_negative_topic': df_results[df_results['sentiment'] == 'Negative']['topic'].mode()[0] if len(df_results[df_results['sentiment'] == 'Negative']) > 0 else 'None',
            'most_positive_topic': df_results[df_results['sentiment'] == 'Positive']['topic'].mode()[0] if len(df_results[df_results['sentiment'] == 'Positive']) > 0 else 'None',
        }
        
        # Get most common words in negative feedback
        negative_feedbacks = df_results[df_results['sentiment'] == 'Negative']['feedback'].tolist()
        positive_feedbacks = df_results[df_results['sentiment'] == 'Positive']['feedback'].tolist()
        
        # Generate visualizations
        charts = generate_charts(df_results)
        
        # Get top/bottom feedbacks
        top_positive = df_results.nlargest(5, 'polarity')[['feedback', 'topic', 'polarity']].to_dict('records')
        top_negative = df_results.nsmallest(5, 'polarity')[['feedback', 'topic', 'polarity']].to_dict('records')
        
        # Return top 10 feedbacks as examples
        sample_results = results[:10]
        
        return jsonify({
            'success': True,
            'stats': stats,
            'charts': charts,
            'sample_feedbacks': sample_results,
            'top_positive': top_positive,
            'top_negative': top_negative,
            'columns_processed': text_columns
        })
        
    except Exception as e:
        return jsonify({'error': f'Error processing file: {str(e)}'}), 500

def generate_charts(df):
    """Generate visualization charts as base64 encoded images"""
    charts = {}
    
    # Set style
    plt.style.use('seaborn-v0_8-whitegrid')
    
    # 1. Sentiment Distribution Pie Chart with enhanced styling
    fig, ax = plt.subplots(figsize=(8, 6))
    sentiment_counts = df['sentiment'].value_counts()
    colors = {'Positive': '#27ae60', 'Negative': '#e74c3c', 'Neutral': '#95a5a6'}
    pie_colors = [colors.get(s, '#3498db') for s in sentiment_counts.index]
    wedges, texts, autotexts = ax.pie(sentiment_counts.values, labels=sentiment_counts.index, 
                                        autopct='%1.1f%%', startangle=90, colors=pie_colors,
                                        explode=[0.05] * len(sentiment_counts), shadow=True)
    for autotext in autotexts:
        autotext.set_color('white')
        autotext.set_fontweight('bold')
        autotext.set_fontsize(11)
    ax.set_title('Sentiment Distribution', fontsize=15, fontweight='bold', pad=20)
    charts['sentiment_pie'] = fig_to_base64(fig)
    plt.close(fig)
    
    # 2. Topic Distribution Bar Chart with gradient colors
    fig, ax = plt.subplots(figsize=(10, 6))
    topic_counts = df['topic'].value_counts().sort_values(ascending=True)
    colors_gradient = plt.cm.Blues(np.linspace(0.4, 0.8, len(topic_counts)))
    bars = ax.barh(topic_counts.index, topic_counts.values, color=colors_gradient, edgecolor='navy', linewidth=1.5)
    
    # Add value labels
    for i, (bar, value) in enumerate(zip(bars, topic_counts.values)):
        ax.text(value + max(topic_counts.values) * 0.01, i, str(value), 
                va='center', fontweight='bold', fontsize=10)
    
    ax.set_xlabel('Number of Feedbacks', fontsize=12, fontweight='bold')
    ax.set_ylabel('Topic Category', fontsize=12, fontweight='bold')
    ax.set_title('Feedback Distribution by Topic', fontsize=15, fontweight='bold', pad=20)
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    plt.tight_layout()
    charts['topic_bar'] = fig_to_base64(fig)
    plt.close(fig)
    
    # 3. Negative Feedback Percentage by Topic with color coding
    fig, ax = plt.subplots(figsize=(10, 6))
    df_negative = df[df['sentiment'] == 'Negative']
    topic_total = df['topic'].value_counts()
    negative_by_topic = df_negative['topic'].value_counts()
    percentage_negative = (negative_by_topic / topic_total * 100).fillna(0).sort_values(ascending=False)
    
    # Color code by severity
    colors = ['#c0392b' if x > 50 else '#e74c3c' if x > 30 else '#e67e22' if x > 15 else '#f39c12' 
              for x in percentage_negative.values]
    
    bars = ax.bar(percentage_negative.index, percentage_negative.values, color=colors, edgecolor='darkred', linewidth=1.5)
    
    # Add value labels
    for bar, value in zip(bars, percentage_negative.values):
        height = bar.get_height()
        ax.text(bar.get_x() + bar.get_width()/2., height + 1,
                f'{value:.1f}%', ha='center', va='bottom', fontweight='bold', fontsize=10)
    
    ax.set_xlabel('Topic Category', fontsize=12, fontweight='bold')
    ax.set_ylabel('Percentage (%)', fontsize=12, fontweight='bold')
    ax.set_title('Negative Feedback Percentage by Topic', fontsize=15, fontweight='bold', pad=20)
    ax.set_ylim(0, min(100, max(percentage_negative.values) * 1.15))
    ax.grid(axis='y', linestyle='--', alpha=0.3)
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    plt.xticks(rotation=45, ha='right')
    plt.tight_layout()
    charts['negative_percentage'] = fig_to_base64(fig)
    plt.close(fig)
    
    # 4. Sentiment by Topic Stacked Bar Chart
    fig, ax = plt.subplots(figsize=(12, 6))
    sentiment_by_topic = pd.crosstab(df['topic'], df['sentiment'])
    
    # Ensure all sentiments are present
    for sent in ['Negative', 'Neutral', 'Positive']:
        if sent not in sentiment_by_topic.columns:
            sentiment_by_topic[sent] = 0
    
    sentiment_by_topic = sentiment_by_topic[['Negative', 'Neutral', 'Positive']]
    sentiment_by_topic.plot(kind='bar', stacked=True, ax=ax,
                            color=['#e74c3c', '#95a5a6', '#27ae60'],
                            edgecolor='white', linewidth=2)
    ax.set_xlabel('Topic Category', fontsize=12, fontweight='bold')
    ax.set_ylabel('Number of Feedbacks', fontsize=12, fontweight='bold')
    ax.set_title('Sentiment Distribution Across Topics', fontsize=15, fontweight='bold', pad=20)
    ax.legend(title='Sentiment', loc='upper right', framealpha=0.9)
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    plt.xticks(rotation=45, ha='right')
    plt.tight_layout()
    charts['sentiment_by_topic'] = fig_to_base64(fig)
    plt.close(fig)
    
    # 5. Polarity Distribution Histogram
    fig, ax = plt.subplots(figsize=(10, 6))
    ax.hist(df['polarity'], bins=30, color='#3498db', edgecolor='navy', alpha=0.7)
    ax.axvline(df['polarity'].mean(), color='red', linestyle='--', linewidth=2, label=f'Mean: {df["polarity"].mean():.2f}')
    ax.axvline(0, color='gray', linestyle='-', linewidth=1, alpha=0.5)
    ax.set_xlabel('Polarity Score', fontsize=12, fontweight='bold')
    ax.set_ylabel('Frequency', fontsize=12, fontweight='bold')
    ax.set_title('Distribution of Sentiment Polarity Scores', fontsize=15, fontweight='bold', pad=20)
    ax.legend()
    ax.grid(axis='y', linestyle='--', alpha=0.3)
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    plt.tight_layout()
    charts['polarity_histogram'] = fig_to_base64(fig)
    plt.close(fig)
    
    # 6. Average Polarity by Topic
    fig, ax = plt.subplots(figsize=(10, 6))
    avg_polarity = df.groupby('topic')['polarity'].mean().sort_values()
    colors_pol = ['#e74c3c' if x < 0 else '#27ae60' for x in avg_polarity.values]
    bars = ax.barh(avg_polarity.index, avg_polarity.values, color=colors_pol, edgecolor='black', linewidth=1.5)
    
    # Add value labels
    for i, (bar, value) in enumerate(zip(bars, avg_polarity.values)):
        ax.text(value + (0.02 if value > 0 else -0.02), i, f'{value:.2f}', 
                va='center', ha='left' if value > 0 else 'right', fontweight='bold', fontsize=10)
    
    ax.axvline(0, color='gray', linestyle='-', linewidth=2)
    ax.set_xlabel('Average Polarity Score', fontsize=12, fontweight='bold')
    ax.set_ylabel('Topic Category', fontsize=12, fontweight='bold')
    ax.set_title('Average Sentiment Polarity by Topic', fontsize=15, fontweight='bold', pad=20)
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    plt.tight_layout()
    charts['avg_polarity'] = fig_to_base64(fig)
    plt.close(fig)
    
    return charts

def fig_to_base64(fig):
    """Convert matplotlib figure to base64 string"""
    buf = io.BytesIO()
    fig.savefig(buf, format='png', dpi=100, bbox_inches='tight')
    buf.seek(0)
    img_base64 = base64.b64encode(buf.read()).decode('utf-8')
    buf.close()
    return img_base64

if __name__ == '__main__':
    app.run(debug=True)
