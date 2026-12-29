FROM python:3.13-slim
WORKDIR /srv
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app app
COPY config config
COPY migrations migrations
COPY alembic.ini .
RUN useradd --system app && mkdir -p data businesses && chown app data
USER app
EXPOSE 8000
HEALTHCHECK CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/healthz', timeout=3)"]
# Proxy headers are safe here: only Caddy can reach this port.
# One worker on purpose: live calls are tracked in memory. Use a bigger machine before more copies.
CMD ["uvicorn", "--factory", "app.main:create_app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--timeout-keep-alive", "75", "--proxy-headers", "--forwarded-allow-ips", "*"]
