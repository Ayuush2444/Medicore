FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN python -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir -r requirements.txt \
    && useradd --create-home --uid 10001 analytics
ENV PATH="/opt/venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1
COPY analytics ./analytics
USER analytics
CMD ["uvicorn","analytics.app:app","--host","0.0.0.0","--port","8000"]

